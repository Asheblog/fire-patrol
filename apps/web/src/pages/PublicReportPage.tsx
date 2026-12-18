import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '@/lib/api';

export function PublicReportPage() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ locationText: '', description: '', reporterName: '', reporterPhone: '' });
  const [done, setDone] = useState('');
  const [err, setErr] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    try {
      const r = await api.post('/api/public/report', form);
      setDone(`上报成功！单号：${r.data.ticketNo}，安全管理员将尽快处理。`);
    } catch (e2: unknown) {
      const er = e2 as { response?: { data?: { message?: string } } };
      setErr(er.response?.data?.message || '提交失败');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 max-w-[430px] mx-auto p-4 flex flex-col justify-center">
      <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
        <div>
          <h1 className="text-lg font-bold text-slate-900">全员消防隐患随手拍</h1>
          <p className="text-xs text-slate-500 mt-1">免登录上报：发现消防通道堵塞、器材损坏、违规动火请立即拍照上报</p>
        </div>
        {done ? (
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-800 space-y-3">
            <div>{done}</div>
            <button onClick={() => { setDone(''); setForm({ locationText: '', description: '', reporterName: '', reporterPhone: '' }); }} className="text-xs font-bold text-emerald-700 underline cursor-pointer">
              继续上报其他隐患
            </button>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-3 text-xs">
            <div>
              <label className="block font-medium text-slate-600 mb-1">隐患位置 *</label>
              <input required value={form.locationText} onChange={(e) => setForm({ ...form, locationText: e.target.value })} placeholder="例如：A厂区 2号仓库北侧通道" className="w-full h-10 px-3 rounded-lg border border-slate-300" />
            </div>
            <div>
              <label className="block font-medium text-slate-600 mb-1">问题描述 *</label>
              <textarea required rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="请描述异常现象..." className="w-full p-3 rounded-lg border border-slate-300" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input value={form.reporterName} onChange={(e) => setForm({ ...form, reporterName: e.target.value })} placeholder="姓名(选填)" className="h-10 px-3 rounded-lg border border-slate-300" />
              <input value={form.reporterPhone} onChange={(e) => setForm({ ...form, reporterPhone: e.target.value })} placeholder="电话(选填)" className="h-10 px-3 rounded-lg border border-slate-300" />
            </div>
            {err && <div className="text-red-600">{err}</div>}
            <button type="submit" className="w-full h-11 rounded-xl fp-primary-bg text-white font-semibold text-sm cursor-pointer">
              立即提交举报
            </button>
          </form>
        )}
        <button onClick={() => navigate('/login')} className="text-[11px] text-slate-400 hover:underline cursor-pointer">
          ← 返回管理员登录
        </button>
      </div>
    </div>
  );
}
