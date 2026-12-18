import React, { useEffect, useState } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { api } from '@/lib/api';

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
  const [users, setUsers] = useState<UserRow[]>([]);
  const [logs, setLogs] = useState<Array<{ id: number; action: string; resource: string; timestamp: string; user?: { fullName: string } }>>([]);
  const [msg, setMsg] = useState('');
  const [form, setForm] = useState({ username: '', password: '', fullName: '', role: 'INSPECTOR' });

  const load = () => {
    api.get('/api/users').then((r) => setUsers(r.data || [])).catch(() => undefined);
    api.get('/api/audit-logs').then((r) => setLogs(r.data || [])).catch(() => undefined);
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/api/users', form);
      setMsg(`账号 ${form.username} 创建成功`);
      setForm({ username: '', password: '', fullName: '', role: 'INSPECTOR' });
      load();
    } catch (err: unknown) {
      const e2 = err as { response?: { data?: { message?: string } } };
      setMsg(e2.response?.data?.message || '创建失败');
    }
  };

  return (
    <AppLayout title="用户权限与审计日志" subtitle="统一 RBAC 角色管理 · 厂区归属配置 · 操作审计追溯">
      {msg && <div className="px-3 py-2 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-700">{msg}</div>}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-8 bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="p-4 border-b border-slate-200 font-bold text-sm">系统用户 ({users.length})</div>
          <table className="w-full text-left text-xs">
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
              {users.map((u) => (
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

        <div className="xl:col-span-4 space-y-5">
          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <h3 className="text-sm font-bold mb-3">新增账号</h3>
            <form onSubmit={handleCreate} className="space-y-2.5 text-xs">
              <input required placeholder="工号 / 用户名" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} className="w-full h-9 px-3 rounded-lg border border-slate-200" />
              <input required placeholder="姓名" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className="w-full h-9 px-3 rounded-lg border border-slate-200" />
              <input required type="password" placeholder="初始密码 (≥6位)" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="w-full h-9 px-3 rounded-lg border border-slate-200" />
              <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} className="w-full h-9 px-2 rounded-lg border border-slate-200">
                <option value="INSPECTOR">一线点检员</option>
                <option value="FACTORY_ADMIN">厂区安全管理员</option>
                <option value="RECTIFIER">整改专员</option>
                <option value="AUDITOR">安全复核员</option>
                <option value="SUPER_ADMIN">超级管理员</option>
              </select>
              <button type="submit" className="w-full h-9 rounded-lg fp-primary-bg text-white font-semibold cursor-pointer">
                创建账号
              </button>
            </form>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 max-h-72 overflow-y-auto">
            <h3 className="text-sm font-bold mb-2">最近审计日志</h3>
            <div className="space-y-2 text-[11px] text-slate-600">
              {logs.map((l) => (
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
