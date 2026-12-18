import test from 'node:test';
import assert from 'node:assert/strict';
import { getErrorMessage } from '../src/lib/errors.ts';
import { buildRectifyPayload, validateAudit } from '../src/lib/issues.ts';
import { buildEquipmentCreatePayload } from '../src/lib/equipment.ts';
import { buildPublicReportPayload } from '../src/lib/publicReport.ts';
import { buildCreateUserPayload } from '../src/lib/users.ts';

test('错误信息优先取 API message，兼容数组信息与网络失败回退', () => {
  assert.equal(getErrorMessage({ response: { data: { message: '器材编号已存在' } } }, '失败'), '器材编号已存在');
  assert.equal(getErrorMessage({ response: { data: { message: ['甲', '乙'] } } }, '失败'), '甲；乙');
  assert.equal(getErrorMessage(new Error('Network Error'), '网络异常，请重试'), '网络异常，请重试');
  assert.equal(getErrorMessage(null, '失败'), '失败');
});

test('整改必须填写措施并上传真实复拍照片，不能用异常照或 demo 兜底', () => {
  assert.throws(() => buildRectifyPayload('', '/uploads/fixed.jpg'), /整改措施/);
  assert.throws(() => buildRectifyPayload('已更换灭火器', ''), /复拍照片/);
  assert.deepEqual(buildRectifyPayload(' 已更换灭火器 ', '/uploads/fixed.jpg'), { solution: '已更换灭火器', fixedImageUrls: ['/uploads/fixed.jpg'] });
});

test('驳回必须填写复核意见，通过可不填', () => {
  assert.throws(() => validateAudit(false, '  '), /复核意见/);
  assert.deepEqual(validateAudit(false, '照片不清晰'), { approved: false, auditNote: '照片不清晰' });
  assert.deepEqual(validateAudit(true, ''), { approved: true, auditNote: '' });
});

test('新增器材校验正数 ID 和日期，不发送写死有效期', () => {
  const base = {
    code: ' FP-A-0013 ', name: ' 灭火器 ', typeId: '2', factoryId: '3', locationText: ' 东门 ',
    specifications: ' MFZ/ABC4 ', productionDate: '2026-01-02', expiryDate: '2036-01-02',
  };
  assert.deepEqual(buildEquipmentCreatePayload(base), {
    code: 'FP-A-0013', name: '灭火器', typeId: 2, factoryId: 3, locationText: '东门',
    specifications: 'MFZ/ABC4', productionDate: '2026-01-02', expiryDate: '2036-01-02',
  });
  assert.throws(() => buildEquipmentCreatePayload({ ...base, typeId: '' }), /器材类型/);
  assert.throws(() => buildEquipmentCreatePayload({ ...base, expiryDate: '2025-01-01' }), /截止日/);
  assert.throws(() => buildEquipmentCreatePayload({ ...base, productionDate: '' }), /日期/);
});

test('公开隐患上报必须填写厂区编码，且描述至少 4 字', () => {
  const base = { factoryCode: ' A01 ', locationText: ' 东门 ', description: ' 通道堵塞 ', reporterName: '', reporterPhone: '' };
  assert.deepEqual(buildPublicReportPayload(base), { factoryCode: 'A01', locationText: '东门', description: '通道堵塞' });
  assert.throws(() => buildPublicReportPayload({ ...base, factoryCode: '' }), /厂区编码/);
  assert.throws(() => buildPublicReportPayload({ ...base, description: '堵塞' }), /描述/);
});

test('创建非超管账号必须分配至少一个厂区并校验密码长度', () => {
  const base = { username: ' u01 ', fullName: ' 张三 ', password: '123456', role: 'INSPECTOR', factoryIds: [2] };
  assert.deepEqual(buildCreateUserPayload(base), { username: 'u01', fullName: '张三', password: '123456', role: 'INSPECTOR', factoryIds: [2] });
  assert.throws(() => buildCreateUserPayload({ ...base, factoryIds: [] }), /厂区/);
  assert.throws(() => buildCreateUserPayload({ ...base, password: '123' }), /密码/);
  assert.deepEqual(buildCreateUserPayload({ ...base, role: 'SUPER_ADMIN', factoryIds: [] }), { username: 'u01', fullName: '张三', password: '123456', role: 'SUPER_ADMIN', factoryIds: [] });
});
