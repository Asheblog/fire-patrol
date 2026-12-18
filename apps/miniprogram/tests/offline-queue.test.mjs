import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

register(new URL('./taro-loader.mjs', import.meta.url));

const storage = new Map();
let uploadCalls = 0;
let submitCalls = [];
let nextUploadStatus = 200;
let nextSubmitStatus = 200;
let nextSubmitBody = { synced: 1, failed: 0, results: [{ ok: true }] };

function tokenFor(userId) {
  const payload = Buffer.from(JSON.stringify({ sub: userId })).toString('base64url');
  return { accessToken: `h.${payload}.s`, refreshToken: 'r' };
}

globalThis.__mpMocks = {
  getStorageSync(key) { return storage.has(key) ? JSON.parse(storage.get(key)) : ''; },
  setStorageSync(key, value) { storage.set(key, JSON.stringify(value)); },
  removeStorageSync(key) { storage.delete(key); },
  request(options) {
    if (options.url.endsWith('/api/inspections/batch-sync')) {
      submitCalls.push(options);
      return Promise.resolve({ statusCode: nextSubmitStatus, data: nextSubmitBody });
    }
    return Promise.resolve({ statusCode: 500, data: {} });
  },
  uploadFile(options) {
    uploadCalls += 1;
    const statusCode = nextUploadStatus;
    nextUploadStatus = 200;
    return Promise.resolve({ statusCode, data: JSON.stringify({ url: `/uploads/${uploadCalls}.jpg` }) });
  },
  reLaunch() { return Promise.resolve(); },
};

const api = await import('../src/services/api.ts');
const queue = await import('../src/services/offline-queue.ts');

api.setTokens({ ...tokenFor(101), user: { sub: 101, username: 'u', fullName: 'U', role: 'INSPECTOR' } });
const queued = {
  clientSubmissionId: '11111111-1111-4111-8111-111111111111',
  equipmentCode: 'FP-A-001',
  overallResult: 'NORMAL',
  description: '',
  inspectionImageUrls: [],
  issueImageUrls: [],
  checklistResults: [{ templateId: 1, itemName: '外观', result: 'NORMAL', note: '' }],
  source: 'MINIPROGRAM',
  geoMeta: { channel: 'WECHAT_MP', capturedAt: '2026-12-19T00:00:00.000Z' },
  localPhotoPath: 'wxfile://saved/1.jpg',
  queuedAt: '2026-12-19T00:00:00.000Z',
};

test('离线队列按账号隔离，同步只用当前账号存储', async () => {
  queue.enqueueOffline(queued, 101);
  assert.equal(queue.getOfflineQueue(101).length, 1);
  assert.equal(queue.getOfflineQueue(202).length, 0);
  assert.equal(storage.has('fp_mp_offline_queue'), false);

  const outcome = await queue.syncOfflineQueue(101);
  assert.equal(outcome.synced, 1);
  assert.equal(outcome.remaining, 0);
  assert.equal(queue.getOfflineQueue(101).length, 0);
  assert.equal(uploadCalls, 1);
  assert.equal(submitCalls.length, 1);
  const body = JSON.parse(JSON.stringify(submitCalls[0].data));
  assert.equal(submitCalls[0].data.items[0].localPhotoPath, undefined);
  assert.equal(submitCalls[0].data.items[0].inspectionImageUrls[0], '/uploads/1.jpg');
  assert.equal(body.items[0].equipmentCode, 'FP-A-001');
  assert.match(submitCalls[0].header.Authorization, /^Bearer h\./);
});

test('batch-sync 返回 ok:false 的业务失败保留条目且记录错误，不被当作成功清除', async () => {
  queue.enqueueOffline({ ...queued, localPhotoPath: undefined, inspectionImageUrls: ['/uploads/pre.jpg'], clientSubmissionId: '22222222-2222-4222-8222-222222222222' }, 101);
  nextSubmitBody = { synced: 0, failed: 1, results: [{ ok: false, error: '模板不匹配' }] };
  const outcome = await queue.syncOfflineQueue(101);
  assert.equal(outcome.synced, 0);
  assert.equal(outcome.failed, 1);
  assert.equal(outcome.remaining, 1);
  const left = queue.getOfflineQueue(101);
  assert.equal(left[0].lastError.message, '模板不匹配');
});

test('网络/5xx 停止同步并保留剩余条目，上传 401 触发刷新重试', async () => {
  queue.clearOfflineQueue(101);
  queue.enqueueOffline({ ...queued, clientSubmissionId: '33333333-3333-4333-8333-333333333333' }, 101);
  nextSubmitBody = { synced: 1, failed: 0, results: [{ ok: true }] };
  nextSubmitStatus = 503;
  const stopped = await queue.syncOfflineQueue(101);
  assert.equal(stopped.stopped, true);
  assert.equal(queue.getOfflineQueue(101).length, 1);

  nextSubmitStatus = 200;
  nextUploadStatus = 401;
  queue.clearOfflineQueue(101);
  queue.enqueueOffline({ ...queued, clientSubmissionId: '44444444-4444-4444-8444-444444444444' }, 101);
  let refreshCalled = 0;
  globalThis.__mpMocks.request = (options) => {
    if (options.url.endsWith('/api/auth/refresh')) {
      refreshCalled += 1;
      return { statusCode: 200, data: { accessToken: tokenFor(101).accessToken, refreshToken: 'r2' } };
    }
    submitCalls.push(options);
    return { statusCode: 200, data: nextSubmitBody };
  };
  const recovered = await queue.syncOfflineQueue(101);
  assert.equal(recovered.synced, 1);
  assert.equal(refreshCalled, 1);
  assert.equal(queue.getOfflineQueue(101).length, 0);
});

test('登录响应保存 userId，重新读取后按新账号队列隔离', () => {
  api.clearTokens();
  api.setTokens({ accessToken: 'a', refreshToken: 'b', user: { sub: 303, username: 'u', fullName: 'U', role: 'INSPECTOR' } });
  assert.equal(api.getOwnerId(), 303);
  queue.enqueueOffline(queued, 303);
  assert.equal(queue.getOfflineQueue(303).length, 1);
  assert.equal(queue.getOfflineQueue(101).length, 0);
});

test('前置条件：shared ESM 构建产物存在（避免加载旧产物）', () => {
  const sharedDist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../packages/shared/dist/esm/index.js');
  assert.equal(existsSync(sharedDist), true, '请先执行 pnpm --filter @fire-patrol/shared build');
});
