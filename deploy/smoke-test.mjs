import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';

// This option writes data and must only be used with an isolated, demo-seeded DB.
const exerciseInspection = process.argv.includes('--exercise-inspection');
if (exerciseInspection) assert.ok(process.env.INIT_ADMIN_PASSWORD, 'Inspection smoke test requires a test admin');
const server = spawn(process.execPath, ['dist/main.js'], {
  cwd: new URL('../apps/api/', import.meta.url),
  stdio: 'inherit',
});
const stopped = once(server, 'exit');
const base = 'http://127.0.0.1:' + (process.env.PORT || 3001);

async function waitForHealth() {
  while (server.exitCode === null && server.signalCode === null) {
    const response = await fetch(base + '/status', { signal: AbortSignal.timeout(500) }).catch(() => null);
    if (response) return response;
    await delay(250);
  }
  throw new Error('API exited before /status was ready: ' + server.exitCode);
}

async function inspectDemoEquipment(accessToken, signal) {
  const code = 'FP-A-0012';
  const headers = { Authorization: 'Bearer ' + accessToken };
  const qr = await fetch(base + '/api/equipments/' + code + '/qrcode', { headers, signal });
  assert.equal(qr.status, 200, 'Authenticated equipment QR');
  const label = await qr.json();
  assert.equal(label.code, code);
  assert.ok(label.qrContent.endsWith('/q/' + code));
  assert.ok(label.dataUrl.startsWith('data:image/png;base64,'));

  const equipment = await fetch(base + '/api/equipments/by-code/' + code, { headers, signal });
  assert.equal(equipment.status, 200);
  const { id: equipmentId, equipmentType: { checklistTemplates } } = await equipment.json();
  const pressure = checklistTemplates.find((item) => item.inputType === 'NUMBER');
  assert.ok(pressure && typeof pressure.minValue === 'number', 'Demo equipment has a numeric pressure template');

  const photo = new FormData();
  const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j0ZkAAAAASUVORK5CYII=', 'base64');
  photo.set('file', new Blob([pixel], { type: 'image/png' }), 'smoke.png');
  const uploaded = await fetch(base + '/api/uploads/image', { method: 'POST', headers, body: photo, signal });
  assert.equal(uploaded.status, 201);
  const { url } = await uploaded.json();
  assert.ok(url.startsWith('/uploads/'));
  const image = await fetch(base + url, { signal });
  assert.equal(image.status, 200);
  assert.deepEqual(Buffer.from(await image.arrayBuffer()), pixel);

  const body = JSON.stringify({
    equipmentCode: code, clientSubmissionId: randomUUID(), overallResult: 'NORMAL',
    checklistResults: checklistTemplates.map((item) => ({
      templateId: item.id, itemName: item.itemName, result: 'NORMAL',
      numericValue: item.id === pressure.id ? pressure.minValue - 0.1 : undefined,
    })),
    inspectionImageUrls: [url],
  });
  const submit = () => fetch(base + '/api/inspections', {
    method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body, signal,
  });
  const first = await submit();
  assert.equal(first.status, 201, 'Submit inspection');
  const created = await first.json();
  assert.equal(created.overallResult, 'ABNORMAL');
  assert.equal(created.duplicate, false);
  assert.ok(created.issue?.id, 'Out-of-range result creates an issue');
  const second = await submit();
  assert.equal(second.status, 201);
  const duplicate = await second.json();
  assert.equal(duplicate.duplicate, true);
  assert.equal(duplicate.id, created.id);
  assert.equal(duplicate.issue?.id, created.issue.id);
  console.log('Authenticated QR generation, evidence upload, threshold evaluation and idempotent inspection passed');

  const removal = await fetch(base + '/api/equipments/' + equipmentId, { method: 'DELETE', headers, signal });
  assert.equal(removal.status, 409, 'Equipment with safety history cannot be deleted');
  const log = await fetch(base + '/api/inspections/' + created.id, { headers, signal });
  assert.equal(log.status, 200, 'Rejected delete preserves the inspection');
  assert.equal((await log.json()).issue?.id, created.issue.id, 'Rejected delete preserves the linked issue');
}

const deadline = setTimeout(() => server.kill(), 15_000);
try {
  const health = await Promise.race([
    waitForHealth(),
    stopped.then(([code]) => { throw new Error('API exited before smoke checks: ' + code); }),
  ]);
  assert.equal(health.status, 200);
  const status = await health.json();
  assert.equal(status.ok, true);
  if (process.env.REDIS_URL) assert.equal(status.cache, 'redis');

  const signal = AbortSignal.timeout(5_000);
  if (process.env.INIT_ADMIN_PASSWORD) {
    const username = process.env.INIT_ADMIN_USERNAME || 'admin';
    const login = await fetch(base + '/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password: process.env.INIT_ADMIN_PASSWORD }),
      signal,
    });
    assert.equal(login.status, 201);
    const { accessToken } = await login.json();
    assert.ok(accessToken, 'Expected access token');
    const profile = await fetch(base + '/api/auth/me', {
      headers: { Authorization: 'Bearer ' + accessToken }, signal,
    });
    assert.equal(profile.status, 200);
    assert.equal((await profile.json()).profile.username, username);
    if (exerciseInspection) await inspectDemoEquipment(accessToken, signal);
  }
  const qr = await fetch(base + '/q/FP-A-0012', { redirect: 'manual', signal });
  assert.equal(qr.status, 302);
  assert.equal(qr.headers.get('location'), '/m/inspection/FP-A-0012');
  for (const path of ['/', qr.headers.get('location')]) {
    const page = await fetch(base + path, { signal });
    assert.equal(page.status, 200);
    assert.ok((await page.text()).includes('<div id="root"></div>'), 'Expected Web SPA at ' + path);
  }
  console.log('Service health, QR redirect and PC/H5 serving passed');
} finally {
  clearTimeout(deadline);
  if (server.exitCode === null && server.signalCode === null) server.kill();
  await stopped;
}
