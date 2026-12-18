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
  const canReadLogs = hasPermission(currentUser, 'audit:read');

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

  return (
    <AppLayout title="用户权限与审计日志" subtitle="统一 RBAC 角色管理 · 厂区归属配置 · 操作审计追溯">
      {msg && <div role="status" aria-live="polite" className="px-3 py-2 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-700">{msg}</div>}
      {error && <div role="alert" className="px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-center justify-between gap-3"><span>{error}</span><button type="button" onClick={load} className="font-semibold underline cursor-pointer">重试</button></div>}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-8 bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="p-4 border-b border-slate-200 font-bold text-sm">系统用户 ({users.length})</div>
          <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-left text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-500">
                <th className="py-2.5 px-4">工号</th>
                <th className="py-2.5 px-4">姓名</th>
                <th className="py-2.5 px-4">主角色</th>
                <th className="py-2.5 px-4">所属厂区</th>
                <th className="py-2.5 px-4">状态</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan={5} className="py-8 text-center text-slate-400">正在加载用户...</td></tr>
              ) : users.length === 0 ? (
                <tr><td colSpan={5} className="py-8 text-center text-slate-400">暂无用户</td></tr>
              ) : users.map((u) => (
                <tr key={u.id}>
                  <td className="py-3 px-4 font-mono font-semibold">{u.username}</td>
                  <td className="py-3 px-4">{u.fullName}</td>
                  <td className="py-2 px-4">
                    <span className="px-2 py-0.5 rounded-full text-[11px] bg-blue-50 text-blue-700 font-medium">{u.primaryRole}</span>
                  </td>
                  <td className="py-3 px-4 text-slate-500">
                    {u.factoryAssignments?.map((a) => a.factory.name).join('、') || '全部厂区'}
                  </td>
                  <td className="py-3 px-4">{u.isActive ? '正常' : '停用'}</td>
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
              <input required type="password" autoComplete="new-password" minLength={6} aria-label="初始密码" placeholder="初始密码 (至少6位)" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="w-full h-9 px-3 rounded-lg border border-slate-200" />
              <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} className="w-full h-9 px-2 rounded-lg border border-slate-200">
                <option value="INSPECTOR">一线点检员</option>
                <option value="FACTORY_ADMIN">厂区安全管理员</option>
                <option value="RECTIFIER">整改专员</option>
                <option value="AUDITOR">安全复核员</option>
                <option value="SUPER_ADMIN">超级管理员</option>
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
    </AppLayout>
  );
}
