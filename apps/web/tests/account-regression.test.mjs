import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readSource = (relativePath) => fs.readFileSync(path.join(root, relativePath), 'utf8');

test('顶栏搜索支持提交模式与受控输入，无回调时不渲染', () => {
  const layout = readSource('src/components/layout/AppLayout.tsx');
  assert.match(layout, /onSearch\?: \(q: string\) => void;/);
  assert.match(layout, /onSearchSubmit\?: \(q: string\) => void;/);
  assert.match(layout, /searchValue\?: string;/);
  assert.match(layout, /const searchMode = onSearchSubmit \? 'submit' : onSearch \? 'live' : null;/);
  assert.match(layout, /onSearchSubmit\?\.\(inputValue\.trim\(\)\)/);
  assert.match(layout, /if \(searchMode === 'live'\) onSearch\?\.\(value\)/);
  assert.match(layout, /<form[^>]*role="search"[^>]*onSubmit=\{handleSearchSubmit\}/);
  assert.match(layout, /type="submit"[^>]*>\s*搜索\s*<\/button>/);
  assert.match(layout, /useEffect\(\(\) => \{\s*if \(searchValue !== undefined\) setSearchText\(searchValue\);/);
  assert.match(layout, /value=\{inputValue\}/);
  assert.match(layout, /const \[searchText, setSearchText\] = useState\(searchValue \?\? ''\);/);
  assert.doesNotMatch(layout, /\(onSearch \|\| \)/);
});

test('账号角色中文标签与系统内置角色名称一致且选项复用同一份定义', () => {
  const page = readSource('src/pages/UsersPage.tsx');
  assert.match(page, /const ROLE_OPTIONS = \[/);
  assert.match(page, /value: 'SUPER_ADMIN', label: '超级管理员'/);
  assert.match(page, /value: 'FACTORY_ADMIN', label: '厂区安全管理员'/);
  assert.match(page, /value: 'INSPECTOR', label: '一线点检员'/);
  assert.match(page, /value: 'RECTIFIER', label: '整改专员'/);
  assert.match(page, /value: 'AUDITOR', label: '安全复核员'/);
  assert.doesNotMatch(page, /<option value="SUPER_ADMIN">/);
  assert.doesNotMatch(page, /<option value="(INSPECTOR|FACTORY_ADMIN|RECTIFIER|AUDITOR|SUPER_ADMIN)">/);
});

test('非超管不能选择越权角色，厂区新增仅对超管开放', () => {
  const page = readSource('src/pages/UsersPage.tsx');
  assert.match(page, /NON_SUPER_ASSIGNABLE_ROLES/);
  assert.match(page, /currentUser\?\.role === 'SUPER_ADMIN'/);
  assert.match(page, /canCreateFactory/);
  assert.match(page, /\{canCreateFactory && \(/);
  assert.match(page, /assignableRoleOptions\(currentUser\?\.role, editingUser\.primaryRole\)/);
});

test('顶栏与用户表使用一致的角色中文名称，未分配厂区的非超管不显示全部厂区', () => {
  const layout = readSource('src/components/layout/AppLayout.tsx');
  const page = readSource('src/pages/UsersPage.tsx');
  for (const [code, label] of [
    ['SUPER_ADMIN', '超级管理员'],
    ['FACTORY_ADMIN', '厂区安全管理员'],
    ['INSPECTOR', '一线点检员'],
    ['RECTIFIER', '整改专员'],
    ['AUDITOR', '安全复核员'],
  ]) {
    assert.match(layout, new RegExp(`${code}: '${label}'`));
    assert.match(page, new RegExp(`value: '${code}', label: '${label}'`));
  }
  assert.match(page, /u\.primaryRole === 'SUPER_ADMIN' \? '全部厂区' : \(u\.factoryAssignments\?\.map\(\(a\) => a\.factory\.name\)\.join\('、'\) \|\| '未分配厂区'\)/);
});

test('编辑账号会校验姓名、密码长度上限及非超管厂区归属，且只在角色变更时提交角色', () => {
  const page = readSource('src/pages/UsersPage.tsx');
  assert.match(page, /if \(!fullName\) \{\s*setEditError\('姓名必填'\);/);
  assert.match(page, /editForm\.password\.length > 128/);
  assert.match(page, /非超级管理员必须至少分配一个厂区/);
  assert.match(page, /if \(editForm\.role !== editingUser\.primaryRole\) payload\.role = editForm\.role;/);
  assert.match(page, /maxLength=\{128\}/);
});

test('修改密码入口校验两次新密码并限制长度上限', () => {
  const layout = readSource('src/components/layout/AppLayout.tsx');
  assert.match(layout, /newPwd !== confirmPwd/);
  assert.match(layout, /newPwd\.length > 128/);
  assert.match(layout, /maxLength=\{128\}/);
});

test('账号与密码弹窗提供键盘可达的对话框语义、关闭操作和提交中保护', () => {
  const layout = readSource('src/components/layout/AppLayout.tsx');
  const page = readSource('src/pages/UsersPage.tsx');
  assert.match(layout, /role="dialog"[^>]*aria-modal="true"[^>]*aria-labelledby="change-password-title"/);
  assert.match(layout, /id="change-password-title"/);
  assert.match(layout, /disabled=\{pwdSaving\}[^>]*>\s*\{pwdMsg \? '完成' : '取消'\}/);
  assert.match(layout, /onKeyDown=\{\(e\) => \{ if \(e\.key === 'Escape' && !pwdSaving\) setShowPwdModal\(false\); \}\}/);
  assert.match(page, /role="dialog"[^>]*aria-modal="true"[^>]*aria-labelledby="edit-user-title"/);
  assert.match(page, /id="edit-user-title"/);
  assert.match(page, /disabled=\{editSaving\}/);
  assert.match(page, /onKeyDown=\{\(e\) => \{ if \(e\.key === 'Escape' && !editSaving\) setEditingUser\(null\); \}\}/);
  assert.match(page, /<form onSubmit=\{handleCreateFactory\}[^>]*>\s*<fieldset disabled=\{factorySaving\}/);
});
