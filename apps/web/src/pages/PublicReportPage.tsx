import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '@/lib/api';
import { getErrorMessage } from '@/lib/errors';
import { buildPublicReportPayload, type PublicReportForm } from '@/lib/publicReport';

export function PublicReportPage() {
  const navigate = useNavigate();
  const emptyForm: PublicReportForm = { factoryCode: '', locationText: '', description: '', reporterName: '', reporterPhone: '' };
  const [form, setForm] = useState<PublicReportForm>(emptyForm);
  const [done, setDone] = useState('');
  const [err, setErr] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    let payload: ReturnType<typeof buildPublicReportPayload>;
    try {
      payload = buildPublicReportPayload(form);
    } catch (validationErr) {
      setErr(getErrorMessage(validationErr, '请检查填写内容'));
      return;
    }
    setSubmitting(true);
    try {
      const r = await api.post('/api/public/report', payload);
      setDone(`上报成功！单号：${r.data.ticketNo}，安全管理员将尽快处理。`);
    } catch (e2: unknown) {
      setErr(getErrorMessage(e2, '提交失败，请检查网络后重试'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 max-w-[430px] mx-auto p-4 flex flex-col justify-center">
      <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
        <div>
          <h1 className="text-lg font-bold text-slate-900">全员消防隐患上报</h1>
          <p className="text-xs text-slate-500 mt-1">免登录上报：发现消防通道堵塞、器材损坏、违规动火请立即填写上报，安全管理员将尽快核实处理。</p>
        </div>
        {done ? (
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-800 space-y-3">
            <div>{done}</div>
            <button onClick={() => { setDone(''); setForm(emptyForm); setErr(''); }} className="text-xs font-bold text-emerald-700 underline cursor-pointer">
              继续上报其他隐患
            </button>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-3 text-xs">
            <div>
              <label htmlFor="factoryCode" className="block font-medium text-slate-600 mb-1">所属厂区编码 *</label>
              <input id="factoryCode" required maxLength={64} value={form.factoryCode} onChange={(e) => setForm({ ...form, factoryCode: e.target.value })} placeholder="例如：FACTORY-A" className="w-full h-10 px-3 rounded-lg border border-slate-300 font-mono" />
              <div className="mt-1 text-[11px] text-slate-500">请向管理员确认所在厂区的编码，避免上报到其他厂区。</div>
            </div>
            <div>
              <label htmlFor="locationText" className="block font-medium text-slate-600 mb-1">隐患位置 *</label>
              <input id="locationText" required maxLength={255} value={form.locationText} onChange={(e) => setForm({ ...form, locationText: e.target.value })} placeholder="例如：2号仓库北侧通道" className="w-full h-10 px-3 rounded-lg border border-slate-300" />
            </div>
            <div>
              <label htmlFor="description" className="block font-medium text-slate-600 mb-1">问题描述 *</label>
              <textarea id="description" required minLength={4} maxLength={1000} rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="请描述异常现象（至少 4 个字）..." className="w-full p-3 rounded-lg border border-slate-300" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input aria-label="姓名（选填）" maxLength={64} value={form.reporterName} onChange={(e) => setForm({ ...form, reporterName: e.target.value })} placeholder="姓名(选填)" className="h-10 px-3 rounded-lg border border-slate-300" />
              <input aria-label="电话（选填）" type="tel" maxLength={32} value={form.reporterPhone} onChange={(e) => setForm({ ...form, reporterPhone: e.target.value })} placeholder="电话(选填)" className="h-10 px-3 rounded-lg border border-slate-300" />
            </div>
            {err && <div role="alert" aria-live="polite" className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700">{err}</div>}
            <button type="submit" disabled={submitting} className="w-full h-11 rounded-xl fp-primary-bg text-white font-semibold text-sm cursor-pointer disabled:opacity-60">
              {submitting ? '提交中...' : '立即提交隐患'}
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
