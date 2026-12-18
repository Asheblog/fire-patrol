import test from 'node:test';
import assert from 'node:assert/strict';
import { hasPermission } from '../src/lib/access.ts';

test('角色权限与后端一致：只读角色不能进入写页面', () => {
  assert.equal(hasPermission({ role: 'INSPECTOR' }, 'equipment:read'), true);
  assert.equal(hasPermission({ role: 'INSPECTOR' }, 'equipment:write'), false);
  assert.equal(hasPermission({ role: 'INSPECTOR' }, 'user:read'), false);
  assert.equal(hasPermission({ role: 'RECTIFIER' }, 'inspection:write'), false);
  assert.equal(hasPermission({ role: 'RECTIFIER' }, 'plan:write'), false);
  assert.equal(hasPermission({ role: 'AUDITOR' }, 'issue:audit'), true);
  assert.equal(hasPermission({ role: 'AUDITOR' }, 'issue:write'), false);
});

test('超级管理员与额外授权可访问，未知角色默认拒绝', () => {
  assert.equal(hasPermission({ role: 'SUPER_ADMIN' }, 'branding:update'), true);
  assert.equal(hasPermission({ role: 'FACTORY_ADMIN', permissions: ['branding:update'] }, 'branding:update'), true);
  assert.equal(hasPermission({ role: 'FACTORY_ADMIN' }, 'branding:update'), false);
  assert.equal(hasPermission({ role: 'UNKNOWN' }, 'dashboard:read'), false);
});
