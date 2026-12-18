import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildInspectionPayload,
  enqueueInspection,
  flushOfflineInspections,
  readInspectionQueue,
  removeInspectionFromQueue,
  syncInspectionQueue,
} from '../src/lib/inspection.ts';

const equipment = {
  code: 'FP-A-0012',
  equipmentType: {
    checklistTemplates: [
      { id: 1, itemName: '外观', inputType: 'PASS_FAIL' },
      { id: 2, itemName: '压力表读数', inputType: 'NUMBER', unit: 'MPa' },
    ],
  },
};

const validResults = {
  1: { result: 'NORMAL', note: '' },
  2: { result: 'NORMAL', note: '', numericValue: '1.2' },
};

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, v),
  };
}

test('提交载荷包含检查项数值并复用传入幂等 ID', () => {
  const payload = buildInspectionPayload({
    equipment,
    results: validResults,
    description: '',
    photoUrl: '/uploads/real.jpg',
    clientSubmissionId: '11111111-1111-4111-8111-111111111111',
  });
  assert.equal(payload.overallResult, 'NORMAL');
  assert.equal(payload.clientSubmissionId, '11111111-1111-4111-8111-111111111111');
  assert.deepEqual(payload.inspectionImageUrls, ['/uploads/real.jpg']);
  assert.equal(payload.checklistResults[1].numericValue, 1.2);
  assert.equal(payload.issueImageUrls.length, 0);
});

test('缺少真实照片、空模板、异常说明或数值时拒绝提交', () => {
  const base = { equipment, results: validResults, description: '', photoUrl: '/uploads/real.jpg', clientSubmissionId: 'id-1' };
  assert.throws(() => buildInspectionPayload({ ...base, photoUrl: '' }), /现场点检照片/);
  assert.throws(() => buildInspectionPayload({ ...base, equipment: { code: 'X', equipmentType: { checklistTemplates: [] } } }), /检查项/);
  assert.throws(() => buildInspectionPayload({ ...base, results: { ...validResults, 2: { ...validResults[2], numericValue: '' } } }), /实测数值/);
  assert.throws(() => buildInspectionPayload({ ...base, results: { ...validResults, 1: { result: 'ABNORMAL', note: '' } }, description: '有问题' }), /异常说明/);
  assert.throws(() => buildInspectionPayload({ ...base, results: { ...validResults, 1: { result: 'ABNORMAL', note: '破损' } }, description: '' }), /现场描述/);
});

test('异常点检携带同张真实照片与描述', () => {
  const payload = buildInspectionPayload({
    equipment,
    results: { ...validResults, 1: { result: 'ABNORMAL', note: '瓶体破损' } },
    description: '需要更换',
    photoUrl: '/uploads/real.jpg',
    clientSubmissionId: 'id-2',
  });
  assert.equal(payload.overallResult, 'ABNORMAL');
  assert.deepEqual(payload.issueImageUrls, ['/uploads/real.jpg']);
  assert.equal(payload.checklistResults[0].note, '瓶体破损');
});

test('离线队列按用户隔离且按 ID 去重，联网同步后移除成功项', async () => {
  const storage = memoryStorage();
  const first = { ...buildInspectionPayload({ equipment, results: validResults, description: '', photoUrl: '/a.jpg', clientSubmissionId: 'a' }) };
  const second = { ...first, clientSubmissionId: 'b' };
  enqueueInspection(1, first, storage);
  enqueueInspection(1, first, storage);
  enqueueInspection(1, second, storage);
  enqueueInspection(2, { ...first, clientSubmissionId: 'other-user' }, storage);
  assert.equal(readInspectionQueue(1, storage).length, 2);
  assert.equal(readInspectionQueue(2, storage).length, 1);
  assert.equal(readInspectionQueue(2, storage)[0].clientSubmissionId, 'other-user');

  const sent = [];
  const summary = await syncInspectionQueue(1, async (p) => { sent.push(p.clientSubmissionId); }, storage);
  assert.deepEqual(summary, { synced: 2, failed: 0, pending: 0, failures: [], stopped: false });
  assert.deepEqual(sent, ['a', 'b']);
  assert.equal(readInspectionQueue(1, storage).length, 0);
  assert.deepEqual(readInspectionQueue(2, storage).map((p) => p.clientSubmissionId), ['other-user']);
});

test('同步遇到 400/422 保留失败条目并继续同步后续条目，再次重试可成功移除', async () => {
  const storage = memoryStorage();
  const first = { ...buildInspectionPayload({ equipment, results: validResults, description: '', photoUrl: '/a.jpg', clientSubmissionId: 'bad' }) };
  const second = { ...first, clientSubmissionId: 'bad2' };
  const third = { ...first, clientSubmissionId: 'next' };
  enqueueInspection(7, first, storage);
  enqueueInspection(7, second, storage);
  enqueueInspection(7, third, storage);
  const attempted = [];
  let acceptAll = false;
  const submit = async (p) => {
    attempted.push(p.clientSubmissionId);
    if (acceptAll) return {};
    if (p.clientSubmissionId === 'bad') throw { response: { status: 400, data: { message: '器材编号不存在' } } };
    if (p.clientSubmissionId === 'bad2') throw { response: { status: 422, data: { message: ['检查项缺失', '请重试'] } } };
  };
  const summary = await syncInspectionQueue(7, submit, storage);
  assert.deepEqual(attempted, ['bad', 'bad2', 'next']);
  assert.equal(summary.synced, 1);
  assert.equal(summary.failed, 2);
  assert.equal(summary.pending, 2);
  assert.equal(summary.stopped, false);
  assert.deepEqual(summary.failures, [
    { clientSubmissionId: 'bad', equipmentCode: 'FP-A-0012', status: 400, message: '器材编号不存在' },
    { clientSubmissionId: 'bad2', equipmentCode: 'FP-A-0012', status: 422, message: '检查项缺失；请重试' },
  ]);
  const remaining = readInspectionQueue(7, storage);
  assert.deepEqual(remaining.map((p) => p.clientSubmissionId), ['bad', 'bad2']);
  assert.equal(remaining[0].lastError?.message, '器材编号不存在');
  assert.equal(remaining[0].lastError?.status, 400);

  acceptAll = true;
  const retry = await syncInspectionQueue(7, submit, storage);
  assert.deepEqual(retry, { synced: 2, failed: 0, pending: 0, failures: [], stopped: false });
  assert.equal(readInspectionQueue(7, storage).length, 0);
});

test('同步遇到网络失败停止并保留当前及剩余条目', async () => {
  const storage = memoryStorage();
  const first = { ...buildInspectionPayload({ equipment, results: validResults, description: '', photoUrl: '/a.jpg', clientSubmissionId: 'offline' }) };
  enqueueInspection(3, first, storage);
  enqueueInspection(3, { ...first, clientSubmissionId: 'next' }, storage);
  let calls = 0;
  const summary = await syncInspectionQueue(3, async () => {
    calls += 1;
    throw new Error('network');
  }, storage);
  assert.equal(calls, 1);
  assert.deepEqual(summary, { synced: 0, failed: 0, pending: 2, failures: [], stopped: true });
  assert.deepEqual(readInspectionQueue(3, storage).map((p) => p.clientSubmissionId), ['offline', 'next']);
});

test('并发触发只启动一次离线同步', async () => {
  const storage = memoryStorage();
  const payload = buildInspectionPayload({ equipment, results: validResults, description: '', photoUrl: '/a.jpg', clientSubmissionId: 'same' });
  enqueueInspection(9, payload, storage);
  let resolve;
  let calls = 0;
  const submit = () => { calls += 1; return new Promise((r) => { resolve = r; }); };
  const p1 = flushOfflineInspections(9, submit, storage);
  const p2 = flushOfflineInspections(9, submit, storage);
  assert.equal(p1, p2);
  resolve();
  await p1;
  assert.equal(calls, 1);
});

test('同步等待期间新入队记录不会被快照写回覆盖，并按 ID 从实时队列删除成功项', async () => {
  const storage = memoryStorage();
  const make = (id) => buildInspectionPayload({ equipment, results: validResults, description: '', photoUrl: '/a.jpg', clientSubmissionId: id });
  enqueueInspection(4, make('first'), storage);
  enqueueInspection(4, make('second'), storage);
  let releaseFirst;
  const seen = [];
  const run = flushOfflineInspections(4, async (p) => {
    seen.push(p.clientSubmissionId);
    assert.equal('lastError' in p, false);
    if (p.clientSubmissionId === 'first') await new Promise((r) => { releaseFirst = r; });
  }, storage);
  await Promise.resolve();
  enqueueInspection(4, make('arrived-during-await'), storage);
  releaseFirst();
  const result = await run;
  assert.equal(result.synced, 2);
  assert.deepEqual(seen, ['first', 'second']);
  assert.deepEqual(readInspectionQueue(4, storage).map((p) => p.clientSubmissionId), ['arrived-during-await']);
});

test('账号切换中止旧同步，不提交后续条目也不误删未确认记录', async () => {
  const storage = memoryStorage();
  const make = (id) => buildInspectionPayload({ equipment, results: validResults, description: '', photoUrl: '/a.jpg', clientSubmissionId: id });
  enqueueInspection(5, make('a'), storage);
  enqueueInspection(5, make('b'), storage);
  const controller = new AbortController();
  let release;
  let calls = 0;
  const run = flushOfflineInspections(5, async () => {
    calls += 1;
    await new Promise((r) => { release = r; });
  }, storage, { signal: controller.signal });
  await Promise.resolve();
  controller.abort();
  release();
  const result = await run;
  assert.equal(calls, 1);
  assert.equal(result.synced, 0);
  assert.equal(result.stopped, true);
  assert.deepEqual(readInspectionQueue(5, storage).map((p) => p.clientSubmissionId), ['a', 'b']);

  removeInspectionFromQueue(5, 'a', storage);
  removeInspectionFromQueue(5, 'b', storage);
  assert.equal(readInspectionQueue(5, storage).length, 0);
});

test('不同账号同步互不阻塞', async () => {
  const storage = memoryStorage();
  const make = (id) => buildInspectionPayload({ equipment, results: validResults, description: '', photoUrl: '/a.jpg', clientSubmissionId: id });
  enqueueInspection(10, make('u10'), storage);
  enqueueInspection(11, make('u11'), storage);
  let release;
  const slow = flushOfflineInspections(10, () => new Promise((r) => { release = r; }), storage);
  const quick = await flushOfflineInspections(11, async () => ({}), storage);
  assert.equal(quick.synced, 1);
  release();
  await slow;
});

test('旧全局无主队列不进入任一账号、不发送、不删除', async () => {
  const storage = memoryStorage();
  const make = (id) => buildInspectionPayload({ equipment, results: validResults, description: '', photoUrl: '/a.jpg', clientSubmissionId: id });
  const legacy = [make('legacy-no-owner')];
  const legacyRaw = JSON.stringify(legacy);
  storage.setItem('fp_offline_queue', legacyRaw);

  assert.deepEqual(readInspectionQueue(1, storage), []);
  assert.deepEqual(readInspectionQueue(2, storage), []);
  const sent = [];
  const first = await syncInspectionQueue(1, async (p) => { sent.push(p.clientSubmissionId); }, storage);
  const second = await syncInspectionQueue(2, async (p) => { sent.push(p.clientSubmissionId); }, storage);
  assert.deepEqual(sent, []);
  assert.equal(first.synced, 0);
  assert.equal(second.synced, 0);
  assert.equal(storage.getItem('fp_offline_queue'), legacyRaw);
  assert.equal(storage.getItem('fp_offline_queue:user:1'), null);
  assert.equal(storage.getItem('fp_offline_queue:user:2'), null);
});
