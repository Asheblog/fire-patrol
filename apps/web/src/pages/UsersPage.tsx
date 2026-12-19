import React, { useEffect, useState } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { api } from '@/lib/api';
import { getErrorMessage } from '@/lib/errors';
import { hasPermission } from '@/lib/access';
import { useAuthStore } from '@/stores/auth';
import { buildCreateUserPayload } from '@/lib/users';

interface UserRow {
  id: number;
  username: string;
  fullName: string;
  primaryRole: string;
  isActive: boolean;
  lastLoginAt?: string;
  factoryAssignments?: Array<{ factory: { id: number; name: string } }>;
}

const ROLE_OPTIONS = [
  { value: 'INSPECTOR', label: '一线点检员' },
  { value: 'FACTORY_ADMIN', label: '厂区安全管理员' },
  { value: 'RECTIFIER', label: '整改专员' },
  { value: 'AUDITOR', label: '安全复核员' },
  { value: 'SUPER_ADMIN', label: '超级管理员' },
] as const;

const ROLE_LABELS: Record<string, string> = Object.fromEntries(ROLE_OPTIONS.map((role) => [role.value, role.label]));
const NON_SUPER_ASSIGNABLE_ROLES = new Set<string>(['INSPECTOR', 'RECTIFIER', 'AUDITOR']);

function assignableRoleOptions(actorRole: string | undefined, currentRole?: string) {
  const base = actorRole === 'SUPER_ADMIN'
    ? ROLE_OPTIONS
    : ROLE_OPTIONS.filter((role) => NON_SUPER_ASSIGNABLE_ROLES.has(role.value));
  if (currentRole && !base.some((role) => role.value === currentRole)) {
    const current = ROLE_OPTIONS.find((role) => role.value === currentRole);
    return current ? [current, ...base] : base;
  }
  return base;
}

export function UsersPage() {
  const { user: currentUser } = useAuthStore();
  const [users, setUsers] = useState<UserRow[]>([]);
  const [factories, setFactories] = useState<Array<{ id: number; name: string }>>([]);
  const [logs, setLogs] = useState<Array<{ id: number; action: string; resource: string; timestamp: string; user?: { fullName: string } }>>([]);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [logsError, setLogsError] = useState('');
  const emptyForm = { username: '', password: '', fullName: '', role: 'INSPECTOR', factoryIds: [] as number[] };
  const [form, setForm] = useState(emptyForm);
  const canWrite = hasPermission(currentUser, 'user:write');
  const canCreateFactory = currentUser?.role === 'SUPER_ADMIN' && hasPermission(currentUser, 'factory:write');
  const canReadLogs = hasPermission(currentUser, 'audit:read');

  // 编辑用户弹窗
  const [editingUser, setEditingUser] = useState<UserRow | null>(null);
  const [editForm, setEditForm] = useState({ fullName: '', role: 'INSPECTOR', isActive: true, password: '', factoryIds: [] as number[] });
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState('');

  // 新增厂区表单
  const [factoryForm, setFactoryForm] = useState({ code: '', name: '', address: '' });
  const [factorySaving, setFactorySaving] = useState(false);
  const [factoryError, setFactoryError] = useState('');

  const load = () => {
    setLoading(true);
    setError('');
    const requests: Promise<unknown>[] = [
      api.get('/api/users').then((r) => setUsers(Array.isArray(r.data) ? r.data : [])),
      api.get('/api/factories').then((r) => setFactories(Array.isArray(r.data) ? r.data : [])),
    ];
    if (canReadLogs) {
      setLogsError('');
      requests.push(api.get('/api/audit-logs').then((r) => setLogs(Array.isArray(r.data) ? r.data : [])).catch((err) => setLogsError(getErrorMessage(err, '审计日志加载失败'))));
    }
    Promise.all(requests)
      .catch((err) => setError(getErrorMessage(err, '用户数据加载失败，请重试')))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [canReadLogs]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMsg('');
    let payload: ReturnType<typeof buildCreateUserPayload>;
    try {
      payload = buildCreateUserPayload(form);
    } catch (validationErr) {
      setError(getErrorMessage(validationErr, '请检查表单'));
      return;
    }
    setCreating(true);
    try {
      await api.post('/api/users', payload);
      setMsg(`账号 ${form.username} 创建成功`);
      setForm(emptyForm);
      load();
    } catch (err: unknown) {
      setError(getErrorMessage(err, '创建失败，请重试'));
    } finally {
      setCreating(false);
    }
  };

  const openEdit = (u: UserRow) => {
    setEditingUser(u);
    setEditError('');
    setEditForm({
      fullName: u.fullName,
      role: u.primaryRole,
      isActive: u.isActive,
      password: '',
      factoryIds: (u.factoryAssignments || []).map((a) => a.factory.id),
    });
  };

  const closeEdit = () => {
    if (!editSaving) setEditingUser(null);
  };

  const handleEditSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setEditError('');
    const fullName = editForm.fullName.trim();
    if (!fullName) {
      setEditError('姓名必填');
      return;
    }
    if (editForm.password && editForm.password.length < 6) {
      setEditError('重置密码长度不能少于 6 位');
      return;
    }
    if (editForm.password.length > 128) {
      setEditError('重置密码长度不能超过 128 位');
      return;
    }
    if (editForm.role !== 'SUPER_ADMIN' && editForm.factoryIds.length === 0) {
      setEditError('非超级管理员必须至少分配一个厂区');
      return;
    }
    setEditSaving(true);
    try {
      const payload: Record<string, unknown> = {
        fullName,
        isActive: editForm.isActive,
      };
      if (editForm.role !== editingUser.primaryRole) payload.role = editForm.role;
      if (editForm.role !== 'SUPER_ADMIN') {
        payload.factoryIds = editForm.factoryIds;
      }
      if (editForm.password) payload.password = editForm.password;
      await api.put(`/api/users/${editingUser.id}`, payload);
      setMsg(`账号 ${editingUser.username} 已更新${editForm.password ? '（密码已重置）' : ''}`);
      setEditingUser(null);
      load();
    } catch (err) {
      setEditError(getErrorMessage(err, '保存失败，请重试'));
    } finally {
      setEditSaving(false);
    }
  };

  const handleCreateFactory = async (e: React.FormEvent) => {
    e.preventDefault();
    setFactoryError('');
    setMsg('');
    if (!factoryForm.code.trim() || !factoryForm.name.trim()) {
      setFactoryError('厂区编码与名称必填');
      return;
    }
    setFactorySaving(true);
    try {
      await api.post('/api/factories', {
        code: factoryForm.code.trim().toUpperCase(),
        name: factoryForm.name.trim(),
        address: factoryForm.address.trim() || undefined,
      });
      setMsg(`厂区「${factoryForm.name.trim()}」创建成功`);
      setFactoryForm({ code: '', name: '', address: '' });
      load();
    } catch (err) {
      setFactoryError(getErrorMessage(err, '厂区创建失败，请重试'));
    } finally {
      setFactorySaving(false);
    }
  };

  return (
    <AppLayout title="用户权限与审计日志" subtitle="统一 RBAC 角色管理 · 厂区归属配置 · 操作审计追溯">
      {msg && <div role="status" aria-live="polite" className="px-3 py-2 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-700">{msg}</div>}
      {error && <div role="alert" className="px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-center justify-between gap-3"><span>{error}</span><button type="button" onClick={load} className="font-semibold underline cursor-pointer">重试</button></div>}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-8 bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="p-4 border-b border-slate-200 font-bold text-sm">系统用户 ({users.length})</div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead>
                <tr className="bg-slate-50 text-slate-500">
                  <th className="py-2.5 px-4 text-left">工号</th>
                  <th className="py-2.5 px-4 text-left">姓名</th>
                  <th className="py-2.5 px-4 text-left">主角色</th>
                  <th className="py-2.5 px-4 text-left">所属厂区</th>
                  <th className="py-2.5 px-4 text-left">状态</th>
                  {canWrite && <th className="py-2.5 px-4 text-left">操作</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr><td colSpan={canWrite ? 6 : 5} className="py-8 text-center text-slate-400">正在加载用户...</td></tr>
                ) : users.length === 0 ? (
                  <tr><td colSpan={canWrite ? 6 : 5} className="py-8 text-center text-slate-400">暂无用户</td></tr>
                ) : users.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono font-semibold whitespace-nowrap">{u.username}</td>
                    <td className="py-3 px-4 whitespace-nowrap">{u.fullName}</td>
                    <td className="py-3 px-4">
                      <span className="inline-block whitespace-nowrap px-2 py-0.5 rounded-full text-[11px] bg-blue-50 text-blue-700 font-medium">
                        {ROLE_LABELS[u.primaryRole] || u.primaryRole}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-500">
                      {u.primaryRole === 'SUPER_ADMIN' ? '全部厂区' : (u.factoryAssignments?.map((a) => a.factory.name).join('、') || '未分配厂区')}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-medium ${u.isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                        {u.isActive ? '正常' : '停用'}
                      </span>
                    </td>
                    {canWrite && (
                      <td className="py-3 px-4 whitespace-nowrap">
                        <button type="button" onClick={() => openEdit(u)} className="fp-primary-text font-medium hover:underline cursor-pointer">
                          编辑 / 重置密码
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="xl:col-span-4 space-y-5">
          {canWrite && <div className="bg-white rounded-xl border border-slate-200 p-5">
            <h3 className="text-sm font-bold mb-3">新增账号</h3>
            <form onSubmit={handleCreate} className="space-y-2.5 text-xs">
              <input required autoComplete="off" aria-label="工号或用户名" placeholder="工号 / 用户名" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} className="w-full h-9 px-3 rounded-lg border border-slate-200" />
              <input required aria-label="姓名" placeholder="姓名" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className="w-full h-9 px-3 rounded-lg border border-slate-200" />
              <input required type="password" autoComplete="new-password" minLength={6} maxLength={128} aria-label="初始密码" placeholder="初始密码 (至少6位)" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="w-full h-9 px-3 rounded-lg border border-slate-200" />
              <select aria-label="角色选择" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} className="w-full h-9 px-3 pr-8 rounded-lg border border-slate-200 bg-white">
                {assignableRoleOptions(currentUser?.role).map((role) => (
                  <option key={role.value} value={role.value}>{role.label}</option>
                ))}
              </select>
              {form.role !== 'SUPER_ADMIN' && (
                <fieldset>
                  <legend className="text-slate-600 mb-1">所属厂区（至少选择 1 个）</legend>
                  <div className="space-y-1.5 p-2 rounded-lg border border-slate-200 bg-slate-50 max-h-32 overflow-y-auto">
                    {factories.length === 0 ? <div className="text-slate-400">暂无可选厂区</div> : factories.map((f) => (
                      <label key={f.id} className="flex items-center gap-2 cursor-pointer">
                        <input type="checkbox" checked={form.factoryIds.includes(f.id)} onChange={(e) => setForm({ ...form, factoryIds: e.target.checked ? [...form.factoryIds, f.id] : form.factoryIds.filter((id) => id !== f.id) })} />
                        <span>{f.name}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}
              <button type="submit" disabled={creating} className="w-full h-9 rounded-lg fp-primary-bg text-white font-semibold cursor-pointer disabled:opacity-60">
                {creating ? '创建中...' : '创建账号'}
              </button>
            </form>
          </div>}

          {canCreateFactory && (
            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <h3 className="text-sm font-bold mb-3">厂区管理（新增厂区）</h3>
              <form onSubmit={handleCreateFactory} className="space-y-2.5 text-xs">
                <fieldset disabled={factorySaving} className="space-y-2.5">
                <div className="grid grid-cols-2 gap-2">
                  <input required maxLength={32} aria-label="厂区编码" placeholder="编码，如 F-A" value={factoryForm.code} onChange={(e) => setFactoryForm({ ...factoryForm, code: e.target.value })} className="w-full h-9 px-3 rounded-lg border border-slate-200 font-mono" />
                  <input required maxLength={64} aria-label="厂区名称" placeholder="厂区名称" value={factoryForm.name} onChange={(e) => setFactoryForm({ ...factoryForm, name: e.target.value })} className="w-full h-9 px-3 rounded-lg border border-slate-200" />
                </div>
                <input maxLength={128} aria-label="厂区地址" placeholder="厂区地址（选填）" value={factoryForm.address} onChange={(e) => setFactoryForm({ ...factoryForm, address: e.target.value })} className="w-full h-9 px-3 rounded-lg border border-slate-200" />
                {factoryError && <div role="alert" className="text-red-600">{factoryError}</div>}
                </fieldset>
                <button type="submit" disabled={factorySaving} className="w-full h-9 rounded-lg border border-slate-300 bg-white text-slate-700 font-semibold hover:bg-slate-50 cursor-pointer disabled:opacity-60">
                  {factorySaving ? '保存中...' : '新增厂区'}
                </button>
              </form>
            </div>
          )}

          <div className="bg-white rounded-xl border border-slate-200 p-5 max-h-72 overflow-y-auto">
            <h3 className="text-sm font-bold mb-2">最近审计日志</h3>
            <div className="space-y-2 text-[11px] text-slate-600">
              {logsError ? (
                <div role="alert" className="text-red-600">{logsError}</div>
              ) : !canReadLogs ? (
                <div className="text-slate-400">当前角色无权查看审计日志</div>
              ) : logs.length === 0 ? (
                <div className="text-slate-400">暂无审计日志</div>
              ) : logs.map((l) => (
                <div key={l.id} className="pb-1.5 border-b border-slate-100">
                  ● {l.user?.fullName || '系统'} · {l.action} ({l.resource}) · {new Date(l.timestamp).toLocaleString('zh-CN')}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {editingUser && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={closeEdit}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-user-title"
            tabIndex={-1}
            className="bg-white rounded-2xl w-full max-w-md p-6 space-y-4 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => { if (e.key === 'Escape' && !editSaving) setEditingUser(null); }}
          >
            <div className="flex items-center justify-between">
              <h3 id="edit-user-title" className="text-base font-bold text-slate-900">编辑账号 · {editingUser.username}</h3>
              <button type="button" onClick={closeEdit} disabled={editSaving} className="text-xs text-slate-400 hover:text-slate-700 cursor-pointer disabled:opacity-60">关闭</button>
            </div>
            <form onSubmit={handleEditSave} className="space-y-3 text-xs">
              <div>
                <label htmlFor="edit-fullName" className="block text-slate-600 mb-1">姓名 *</label>
                <input id="edit-fullName" required value={editForm.fullName} onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })} className="w-full h-9 px-3 rounded-lg border border-slate-200" />
              </div>
              <div>
                <label htmlFor="edit-role" className="block text-slate-600 mb-1">主角色</label>
                <select id="edit-role" value={editForm.role} onChange={(e) => setEditForm({ ...editForm, role: e.target.value })} className="w-full h-9 px-3 pr-8 rounded-lg border border-slate-200 bg-white">
                  {assignableRoleOptions(currentUser?.role, editingUser.primaryRole).map((role) => (
                    <option key={role.value} value={role.value}>{role.label}</option>
                  ))}
                </select>
              </div>
              {editForm.role !== 'SUPER_ADMIN' && (
                <fieldset>
                  <legend className="text-slate-600 mb-1">所属厂区</legend>
                  <div className="space-y-1.5 p-2 rounded-lg border border-slate-200 bg-slate-50 max-h-28 overflow-y-auto">
                    {factories.map((f) => (
                      <label key={f.id} className="flex items-center gap-2 cursor-pointer">
                        <input type="checkbox" checked={editForm.factoryIds.includes(f.id)} onChange={(e) => setEditForm({ ...editForm, factoryIds: e.target.checked ? [...editForm.factoryIds, f.id] : editForm.factoryIds.filter((id) => id !== f.id) })} />
                        <span>{f.name}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}
              <div>
                <label htmlFor="edit-password" className="block text-slate-600 mb-1">重置密码（留空则不修改）</label>
                <input id="edit-password" type="password" autoComplete="new-password" minLength={6} maxLength={128} value={editForm.password} onChange={(e) => setEditForm({ ...editForm, password: e.target.value })} placeholder="新密码至少 6 位" className="w-full h-9 px-3 rounded-lg border border-slate-200" />
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={editForm.isActive} onChange={(e) => setEditForm({ ...editForm, isActive: e.target.checked })} />
                <span>账号启用</span>
              </label>
              {editError && <div role="alert" className="px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-red-700">{editError}</div>}
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={closeEdit} disabled={editSaving} className="h-9 px-4 rounded-lg border border-slate-300 text-slate-600 cursor-pointer disabled:opacity-60">取消</button>
                <button type="submit" disabled={editSaving} className="h-9 px-4 rounded-lg fp-primary-bg text-white font-semibold cursor-pointer disabled:opacity-60">
                  {editSaving ? '保存中...' : '保存修改'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
