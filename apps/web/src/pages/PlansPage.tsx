import React, { useCallback, useEffect, useState } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { useAuthStore } from '@/stores/auth';
import { useBranding } from '@/providers/BrandingProvider';
import { api } from '@/lib/api';
import { hasPermission } from '@/lib/access';
import { getErrorMessage } from '@/lib/errors';
import { SelectField } from '@/components/ui/SelectField';

interface PlanRow {
  id: number;
  name: string;
  description?: string;
  cycleType: string;
  scheduleText: string;
  notifyEnabled: boolean;
  isActive: boolean;
  totalTasks: number;
  completedTasks: number;
  completionRate: number;
  factory?: { name: string };
}

export function PlansPage() {
  const { factoryId, user } = useAuthStore();
  const { branding } = useBranding();
  const canWrite = hasPermission(user, 'plan:write');
  const [plans, setPlans] = useState<PlanRow[]>([]);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [generatingId, setGeneratingId] = useState<number | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [formError, setFormError] = useState('');
  const emptyForm = { name: '', cycleType: 'MONTHLY', scheduleText: '每月 1-25 日', description: '' };
  const [form, setForm] = useState(emptyForm);

  const load = useCallback(() => {
    setLoading(true);
    setError('');
    api.get('/api/plans')
      .then((r) => setPlans(Array.isArray(r.data) ? r.data : []))
      .catch((err) => setError(getErrorMessage(err, '巡检计划加载失败，请重试')))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [factoryId, load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = form.name.trim();
    const scheduleText = form.scheduleText.trim();
    if (name.length < 2) { setFormError('计划名称至少 2 个字'); return; }
    if (scheduleText.length < 2) { setFormError('排班说明至少 2 个字'); return; }
    setFormError('');
    setSaving(true);
    try {
      await api.post('/api/plans', { ...form, name, scheduleText, description: form.description.trim(), factoryId: factoryId || null });
      setShowModal(false);
      setForm(emptyForm);
      setMsg('巡检计划已创建，可点击「生成本期任务」派发');
      load();
    } catch (err) {
      setFormError(getErrorMessage(err, '创建失败，请重试'));
    } finally {
      setSaving(false);
    }
  };

  const generateTasks = async (id: number) => {
    setGeneratingId(id);
    setError('');
    setMsg('');
    try {
      const r = await api.post(`/api/plans/${id}/generate-tasks`);
      setMsg(`已生成 ${r.data.created} 条巡检任务（覆盖 ${r.data.totalEquipments} 台器材）`);
      load();
    } catch (err) {
      setError(getErrorMessage(err, '生成任务失败，请重试'));
    } finally {
      setGeneratingId(null);
    }
  };

  return (
    <AppLayout
      title="巡检计划与多端配置"
      subtitle="周期排班 · 任务生成 · 微信小程序与品牌白标联动"
      actions={
        canWrite ? <button onClick={() => { setFormError(''); setShowModal(true); }} className="h-9 px-3 rounded-lg fp-primary-bg text-white text-xs font-medium cursor-pointer">
          + 新建巡检计划
        </button> : undefined
      }
    >
      {msg && <div role="status" aria-live="polite" className="px-3 py-2 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-700">{msg}</div>}
      {error && <div role="alert" className="px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-center justify-between gap-3"><span>{error}</span><button type="button" onClick={load} className="font-semibold underline cursor-pointer">重试</button></div>}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-8 bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-[15px] font-bold text-slate-900">当前巡检计划 ({plans.length})</h2>
            <span className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-blue-50 text-blue-700">定时调度 · 逾期提醒</span>
          </div>

          {loading ? (
            <div className="text-xs text-slate-400 py-10 text-center">正在加载巡检计划...</div>
          ) : plans.length === 0 ? (
            <div className="text-xs text-slate-400 py-10 text-center">暂无巡检计划，点击右上角「+ 新建巡检计划」开始排班</div>
          ) : (
            plans.map((p) => (
              <div key={p.id} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="text-[15px] font-bold text-slate-900">{p.name}</div>
                  <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium whitespace-nowrap ${p.isActive ? 'bg-blue-50 text-blue-700' : 'bg-slate-200 text-slate-600'}`}>
                    {p.isActive ? '执行中' : '已停用'}
                  </span>
                </div>
                <div className="text-xs text-slate-600">
                  周期：{p.scheduleText} · 厂区：{p.factory?.name || '全部厂区'}
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-500">当前完成率</span>
                    <span className="font-bold fp-primary-text">{p.completionRate}% ({p.completedTasks}/{p.totalTasks})</span>
                  </div>
                  <div className="h-2 bg-slate-200 rounded-full overflow-hidden">
                    <div className="h-full fp-primary-bg" style={{ width: `${Math.min(100, Math.max(0, p.completionRate || 0))}%` }} />
                  </div>
                </div>
                <div className="flex items-center justify-between pt-1">
                  <span className="text-[11px] text-slate-500">逾期提醒：{p.notifyEnabled ? '已开启（微信/企微）' : '关闭'}</span>
                  {canWrite && <button
                    type="button"
                    disabled={generatingId !== null}
                    onClick={() => generateTasks(p.id)}
                    className="h-8 px-3 rounded-lg fp-primary-bg text-white text-xs font-medium cursor-pointer disabled:opacity-60"
                  >
                    {generatingId === p.id ? '生成中...' : '生成本期巡检任务'}
                  </button>}
                </div>
              </div>
            ))
          )}
        </div>

        <div className="xl:col-span-4 bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <div className="border-t-2 fp-primary-border pt-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[15px] font-bold text-slate-900">微信小程序 & 统一码接入</h2>
              <span className="px-2 py-0.5 rounded-full text-[11px] bg-blue-50 text-blue-700 font-medium">多端接入说明</span>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
            <div className="text-xs font-bold text-slate-800">当前品牌租户白标</div>
            <div className="text-sm font-bold fp-primary-text">{branding.brandName}</div>
            <div className="text-[11px] text-slate-500 break-all">小程序扫码落地：{branding.customDomain ? `https://${branding.customDomain}/q/*` : `${window.location.origin}/q/*`}</div>
          </div>

          <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 text-[11px] text-emerald-800">
            请确认微信公众平台「扫普通链接二维码打开小程序」规则与品牌域名一致；浏览器扫码自动 302 进入 H5 点检页，存量二维码无需重贴。
          </div>

          <div className="p-4 rounded-xl bg-[#0F172A] text-white space-y-2">
            <div className="text-xs font-bold">多端统一配置</div>
            <div className="text-[11px] text-slate-300">• 台账与检查模板由 PC 后台统一维护</div>
            <div className="text-[11px] text-slate-300">• 移动 H5 与微信小程序共用同一份品牌配置与统一码</div>
            <div className="text-[11px] text-slate-300">• 可在「报表中心」查看合规报表并打印归档</div>
          </div>
        </div>
      </div>

      {showModal && canWrite && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-900">新建巡检计划</h3>
            <form onSubmit={handleCreate} className="space-y-3 text-xs">
              <div>
                <label htmlFor="plan-name" className="block text-slate-600 mb-1">计划名称 *</label>
                <input id="plan-name" required minLength={2} maxLength={128} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="全厂月度例行消防巡检" className="w-full h-9 px-3 rounded-lg border border-slate-200" />
              </div>
              <div>
                <label htmlFor="plan-cycle" className="block text-slate-600 mb-1">周期类型</label>
                <SelectField
                  id="plan-cycle"
                  value={form.cycleType}
                  onChange={(cycleType) => setForm({ ...form, cycleType })}
                  options={[
                    { value: 'DAILY', label: '每日巡检' },
                    { value: 'WEEKLY', label: '每周巡检' },
                    { value: 'MONTHLY', label: '每月巡检' },
                    { value: 'QUARTERLY', label: '每季巡检' },
                    { value: 'SPECIAL', label: '专项排查' },
                  ]}
                />
              </div>
              <div>
                <label htmlFor="plan-schedule" className="block text-slate-600 mb-1">排班说明 *</label>
                <input id="plan-schedule" required minLength={2} maxLength={128} value={form.scheduleText} onChange={(e) => setForm({ ...form, scheduleText: e.target.value })} className="w-full h-9 px-3 rounded-lg border border-slate-200" />
              </div>
              {formError && <div role="alert" className="text-red-600">{formError}</div>}
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowModal(false)} className="h-9 px-4 rounded-lg border border-slate-300 cursor-pointer">
                  取消
                </button>
                <button type="submit" disabled={saving} className="h-9 px-5 rounded-lg fp-primary-bg text-white font-medium cursor-pointer disabled:opacity-60">
                  {saving ? '创建中...' : '创建计划'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
