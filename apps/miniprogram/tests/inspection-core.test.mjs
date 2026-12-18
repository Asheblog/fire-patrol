import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ApiError,
  buildQueuedInspection,
  extractNfcUid,
  newUuidV4,
  parseApiError,
  queueStorageKey,
  resolveAssetUrl,
  safeDecodeParam,
  stripQueuedInspection,
  syncQueuedInspections,
  validateInspection,
} from '../src/services/inspection-core.ts';

const equipment = {
  code: 'FP-A-0012',
  name: '手提式干粉灭火器',
  equipmentType: {
    checklistTemplates: [
      { id: 1, itemName: '外观', inputType: 'PASS_FAIL' },
      { id: 2, itemName: '实测压力值', inputType: 'NUMBER', unit: 'MPa' },
    ],
  },
};

test('生成 RFC4122 v4 提交编号并按当前账号隔离离线队列', () => {
  const id = newUuidV4();
  assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.notEqual(newUuidV4(), id);
  assert.notEqual(queueStorageKey(7), queueStorageKey(8));
  assert.throws(() => queueStorageKey(0), /登录账号/);
});

test('按真实 templateId 提交 numericValue，合法 0 不被当成空值', () => {
  const payload = buildQueuedInspection({
    equipment,
    results: {
      1: { result: 'NORMAL', note: '' },
      2: { result: 'NORMAL', note: '', numericValue: '0' },
    },
    description: '',
    clientSubmissionId: '11111111-1111-4111-8111-111111111111',
    photoUrl: '/uploads/real.jpg',
    capturedAt: '2026-12-19T00:00:00.000Z',
  });
  assert.equal(payload.checklistResults[0].templateId, 1);
  assert.equal(payload.checklistResults[1].templateId, 2);
  assert.equal(payload.checklistResults[1].numericValue, 0);
  assert.equal('numericValue' in payload.checklistResults[0], false);
  assert.deepEqual(payload.inspectionImageUrls, ['/uploads/real.jpg']);
  assert.equal(payload.overallResult, 'NORMAL');
});

test('NUMBER 缺少数值、异常无说明或照片时拒绝提交', () => {
  assert.throws(() => validateInspection(equipment, {
    1: { result: 'NORMAL', note: '' }, 2: { result: 'NORMAL', note: '' },
  }, ''), /实测数值/);
  assert.throws(() => validateInspection(equipment, {
    1: { result: 'ABNORMAL', note: '' }, 2: { result: 'NORMAL', note: '', numericValue: '1.2' },
  }, '异常'), /异常说明/);
  assert.throws(() => validateInspection(equipment, {
    1: { result: 'ABNORMAL', note: '破损' }, 2: { result: 'NORMAL', note: '', numericValue: '1.2' },
  }, '  '), /现场描述/);
  assert.throws(() => buildQueuedInspection({
    equipment,
    results: { 1: { result: 'NORMAL', note: '' }, 2: { result: 'NORMAL', note: '', numericValue: '1.2' } },
    description: '', clientSubmissionId: '11111111-1111-4111-8111-111111111111', photoUrl: '',
    capturedAt: '2026-12-19T00:00:00.000Z',
  }), /现场点检照片/);
});

test('离线条目仅以已上传服务端地址提交，剥离本地字段', () => {
  const queued = buildQueuedInspection({
    equipment,
    results: { 1: { result: 'NORMAL', note: '' }, 2: { result: 'NORMAL', note: '', numericValue: '1.2' } },
    description: '', clientSubmissionId: '11111111-1111-4111-8111-111111111111',
    localPhotoPath: 'wxfile://saved/photo.jpg', capturedAt: '2026-12-19T00:00:00.000Z',
  });
  assert.deepEqual(queued.inspectionImageUrls, []);
  assert.equal(queued.localPhotoPath, 'wxfile://saved/photo.jpg');
  assert.throws(() => stripQueuedInspection(queued), /照片/);
});

test('同步逐条上传与提交，成功移除、业务失败保留、断网停止且不丢后续', async () => {
  const make = (id, code) => buildQueuedInspection({
    equipment: { ...equipment, code },
    results: { 1: { result: 'NORMAL', note: '' }, 2: { result: 'NORMAL', note: '', numericValue: '1.2' } },
    description: '', clientSubmissionId: id, localPhotoPath: `wxfile://${id}.jpg`, capturedAt: '2026-12-19T00:00:00.000Z',
  });
  let items = [
    make('11111111-1111-4111-8111-111111111111', 'EQ-1'),
    make('22222222-2222-4222-8222-222222222222', 'EQ-2'),
    make('33333333-3333-4333-8333-333333333333', 'EQ-3'),
  ];
  const submitted = [];
  const result = await syncQueuedInspections({
    read: () => items,
    write: (next) => { items = next; },
    upload: async (path) => `/uploads/${path.split('/').pop()}`,
    submit: async (payload) => {
      submitted.push(payload);
      if (payload.equipmentCode === 'EQ-2') throw new ApiError('不属于当前器材模板', 400);
      return { overallResult: 'NORMAL' };
    },
  });
  assert.deepEqual(result.failures.map((f) => f.equipmentCode), ['EQ-2']);
  assert.equal(result.synced, 2);
  assert.equal(items.length, 1);
  assert.equal(items[0].equipmentCode, 'EQ-2');
  assert.match(items[0].lastError.message, /不属于/);
  assert.equal(items[0].inspectionImageUrls[0], '/uploads/22222222-2222-4222-8222-222222222222.jpg');
  assert.equal(submitted.every((p) => !('localPhotoPath' in p) && !('queuedAt' in p)), true);
  assert.equal(submitted[1].inspectionImageUrls[0], '/uploads/22222222-2222-4222-8222-222222222222.jpg');
});

test('网络错误停止同步并保留所有剩余条目', async () => {
  const queued = buildQueuedInspection({
    equipment,
    results: { 1: { result: 'NORMAL', note: '' }, 2: { result: 'NORMAL', note: '', numericValue: '1.2' } },
    description: '', clientSubmissionId: '11111111-1111-4111-8111-111111111111', photoUrl: '/uploads/a.jpg', capturedAt: '2026-12-19T00:00:00.000Z',
  });
  let items = [queued];
  const result = await syncQueuedInspections({
    read: () => items,
    write: (next) => { items = next; },
    submit: async () => { throw new ApiError('网络连接失败', 0); },
  });
  assert.equal(result.stopped, true);
  assert.equal(result.synced, 0);
  assert.equal(items.length, 1);
});

test('解析接口错误消息，NFC 原始 UID 从 ArrayBuffer 转为十六进制', () => {
  assert.equal(parseApiError(400, { message: ['甲', '乙'] }).message, '甲；乙');
  assert.equal(parseApiError(0, undefined).status, 0);
  assert.equal(parseApiError(500, { message: '服务器错误' }).message, '服务器错误');
  assert.equal(extractNfcUid({ id: new Uint8Array([0x04, 0xab, 0x12]).buffer }), '04AB12');
  assert.equal(extractNfcUid({ messages: [{ id: new Uint8Array([0xde, 0xad]).buffer }] }), 'DEAD');
  assert.equal(extractNfcUid({}), '');
  assert.equal(safeDecodeParam('https%3A%2F%2Fx%2Fq%2FA1'), 'https://x/q/A1');
  assert.equal(safeDecodeParam('%E0%A4%A'), '%E0%A4%A');
  assert.equal(resolveAssetUrl('/uploads/a.jpg', 'https://api.example/'), 'https://api.example/uploads/a.jpg');
  assert.equal(resolveAssetUrl('https://cdn.example/a.jpg', 'https://api.example'), 'https://cdn.example/a.jpg');
  assert.equal(resolveAssetUrl('', 'https://api.example'), '');
});
