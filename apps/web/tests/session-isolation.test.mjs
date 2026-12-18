import test from 'node:test';
import assert from 'node:assert/strict';
import {
  api,
  assertExpectedSession,
  decodeJwtSubject,
  expectedUserIdForRequest,
  isSessionChangedError,
  sessionFingerprint,
  SessionChangedError,
  storeTokensIfSameSession,
  withExpectedUserId,
} from '../src/lib/api.ts';

function jwt(sub) {
  const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  return `${enc({ alg: 'HS256' })}.${enc({ sub })}.sig`;
}

test('预期用户校验：匹配通过，跨标签替换 token 或移除 owner 时拒绝', () => {
  const tokenA = jwt(11);
  const tokenB = jwt(22);
  assert.equal(decodeJwtSubject(tokenA), 11);
  assert.equal(assertExpectedSession({ accessToken: tokenA, userId: 11 }, 11), tokenA);
  assert.equal(assertExpectedSession({ accessToken: tokenA }, 11), tokenA);
  assert.throws(() => assertExpectedSession({ accessToken: tokenB, userId: 22 }, 11), (err) => err instanceof SessionChangedError);
  assert.throws(() => assertExpectedSession({ accessToken: tokenA, userId: 22 }, 11), (err) => err instanceof SessionChangedError);
  assert.throws(() => assertExpectedSession({}, 11), (err) => err instanceof SessionChangedError);
  assert.equal(isSessionChangedError(new SessionChangedError()), true);
});

test('无预期用户请求保持兼容，预期用户随请求配置传递', () => {
  assert.equal(assertExpectedSession({ accessToken: jwt(8) }, undefined), jwt(8));
  const config = { headers: {}, fpExpectedUserId: 7 };
  assert.equal(expectedUserIdForRequest(config), 7);
  assert.equal(expectedUserIdForRequest({ headers: {} }), undefined);
});

test('刷新响应返回时若另一标签已切换账号，不覆盖新 token，也不清空它', () => {
  const tokenA = jwt(11);
  const tokenB = jwt(22);
  const refreshedA = jwt(11);
  const storage = { accessToken: tokenB, refreshToken: 'refresh-b', userId: 22 };
  const writes = [];
  const expectedA = sessionFingerprint({ accessToken: tokenA, refreshToken: 'refresh-a' });
  assert.equal(storeTokensIfSameSession(expectedA, { accessToken: refreshedA, refreshToken: 'refresh-a2' }, 'refresh-a', () => storage, (next) => writes.push(next)), false);
  assert.deepEqual(writes, []);
  assert.equal(storage.accessToken, tokenB);

  const expectedB = sessionFingerprint(storage);
  const refreshedB = jwt(22);
  assert.equal(storeTokensIfSameSession(expectedB, { accessToken: refreshedB, refreshToken: 'refresh-b2' }, 'refresh-b', () => storage, (next) => writes.push(next)), true);
  assert.equal(writes.length, 1);
  assert.equal(writes[0].accessToken, refreshedB);
  assert.equal(writes[0].refreshToken, 'refresh-b2');
  assert.equal(writes[0].userId, 22);
});

test('跨标签替换账号后，A 标签的预期用户请求在适配器前被拒绝且不携带 B token', async () => {
  const map = new Map();
  globalThis.localStorage = {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
  const tokenA = jwt(1);
  const tokenB = jwt(2);
  map.set('fp_tokens', JSON.stringify({ accessToken: tokenA, refreshToken: 'ra', userId: 1 }));
  const sent = [];
  const previousAdapter = api.defaults.adapter;
  api.defaults.adapter = async (config) => {
    sent.push(config.headers.Authorization);
    return { data: { ok: true }, status: 200, statusText: 'OK', headers: {}, config };
  };
  try {
    await api.post('/api/inspections', {}, withExpectedUserId({}, 1));
    assert.deepEqual(sent, [`Bearer ${tokenA}`]);
    map.set('fp_tokens', JSON.stringify({ accessToken: tokenB, refreshToken: 'rb', userId: 2 }));
    await assert.rejects(api.post('/api/inspections', {}, withExpectedUserId({}, 1)), (err) => err instanceof SessionChangedError);
    assert.equal(sent.length, 1);
    assert.equal(map.get('fp_tokens').includes(tokenB), true);
  } finally {
    api.defaults.adapter = previousAdapter;
  }
});
