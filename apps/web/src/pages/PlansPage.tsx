import React, { useEffect, useState } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { useAuthStore } from '@/stores/auth';
import { useBranding } from '@/providers/BrandingProvider';
import { api } from '@/lib/api';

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
  const { factoryId } = useAuthStore();
  const { branding } = useBranding();
  const [plans, setPlans] = useState<PlanRow[]>([]);
  const [msg, setMsg] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({ name: '', cycleType: 'MONTHLY', scheduleText: '每月 1-25 日', description: '' });

  const load = () => {
    api.get('/api/plans').then((r) => setPlans(r.data || []));
  };

  useEffect(() => {
    load();
  }, [factoryId]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/api/plans', { ...form, factoryId: factoryId || null });
      setShowModal(false);
      setMsg('巡检计划已创建，可点击「生成本期任务」派发');
      load();
    } catch (err: unknown) {
      const e2 = err as { response?: { data?: { message?: string } } };
      setMsg(e2.response?.data?.message || '创建失败');
    }
  };

  const generateTasks = async (id: number) => {
    try {
      const r = await api.post(`/api/plans/${id}/generate-tasks`);
      setMsg(`已生成 ${r.data.created} 条巡检任务（覆盖 ${r.data.totalEquipments} 台器材）`);
      load();
    } catch (err: unknown) {
      const e2 = err as { response?: { data?: { message?: string } } };
      setMsg(e2.response?.data?.message || '生成任务失败');
    }
  };

  return (
    <AppLayout
      title="巡检计划与多端配置"
      subtitle="周期排班 · 任务生成 · 微信小程序与品牌白标联动"
      actions={
        <button onClick={() => setShowModal(true)} className="h-9 px-3 rounded-lg fp-primary-bg text-white text-xs font-medium cursor-pointer">
          + 新建巡检计划
        </button>
      }
    >
      {msg && <div className="px-3 py-2 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-700">{msg}</div>}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-8 bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-[15px] font-bold text-slate-900">当前巡检计划 ({plans.length})</h2>
            <span className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-blue-50 text-blue-700">BullMQ / Cron 逾期告警</span>
          </div>

          {plans.length === 0 ? (
            <div className="text-xs text-slate-400 py-10 text-center">暂无巡检计划，点击右上角「+ 新建巡检计划」开始排班</div>
          ) : (
            plans.map((p) => (
              <div key={p.id} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="text-[15px] font-bold text-slate-900">{p.name}</div>
                  <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium ${p.isActive ? 'bg-blue-50 text-blue-700' : 'bg-slate-200 text-slate-600'}`}>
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
                    <div className="h-full fp-primary-bg" style={{ width: `${Math.max(4, p.completionRate)}%` }} />
                  </div>
                </div>
                <div className="flex items-center justify-between pt-1">
                  <span className="text-[11px] text-slate-500">逾期提醒：{p.notifyEnabled ? '已开启（微信/企微）' : '关闭'}</span>
                  <button
                    onClick={() => generateTasks(p.id)}
                    className="h-8 px-3 rounded-lg fp-primary-bg text-white text-xs font-medium cursor-pointer"
                  >
                    生成本期巡检任务
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="xl:col-span-4 bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <div className="border-t-2 fp-primary-border pt-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[15px] font-bold text-slate-900">微信小程序 & 统一码接入</h2>
              <span className="px-2 py-0.5 rounded-full text-[11px] bg-emerald-50 text-emerald-700 font-medium">已就绪</span>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
            <div className="text-xs font-bold text-slate-800">当前品牌租户白标</div>
            <div className="text-sm font-bold text-blue-700">{branding.brandName}</div>
            <div className="text-[11px] text-slate-500">小程序扫码落地：{branding.customDomain ? `https://${branding.customDomain}/q/*` : `${window.location.origin}/q/*`}</div>
          </div>

          <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 text-[11px] text-emerald-800">
            扫普通链接二维码打开小程序规则已兼容统一码，存量灭火器二维码无需重贴，浏览器扫码自动 302 进入 H5 点检页。
          </div>

          <div className="p-4 rounded-xl bg-[#0F172A] text-white space-y-2">
            <div className="text-xs font-bold">PostgreSQL 16 + Redis 7 后端基座</div>
            <div className="text-[11px] text-slate-300">● PostgreSQL 16（pg_trgm 模糊索引已启用）</div>
            <div className="text-[11px] text-slate-300">● Redis Token 黑名单 / 定时巡检调度</div>
            <div className="text-[11px] text-slate-300">● 多端一致：PC / 移动 H5 / 微信小程序</div>
          </div>
        </div>
      </div>

      {showModal && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-900">新建巡检计划</h3>
            <form onSubmit={handleCreate} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-600 mb-1">计划名称 *</label>
                <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="全厂月度例行消防巡检" className="w-full h-9 px-3 rounded-lg border border-slate-200" />
              </div>
              <div>
                <label className="block text-slate-600 mb-1">周期类型</label>
                <select value={form.cycleType} onChange={(e) => setForm({ ...form, cycleType: e.target.value })} className="w-full h-9 px-2 rounded-lg border border-slate-200">
                  <option value="DAILY">每日巡检</option>
                  <option value="WEEKLY">每周巡检</option>
                  <option value="MONTHLY">每月巡检</option>
                  <option value="QUARTERLY">每季巡检</option>
                  <option value="SPECIAL">专项排查</option>
                </select>
              </div>
              <div>
                <label className="block text-slate-600 mb-1">排班说明 *</label>
                <input required value={form.scheduleText} onChange={(e) => setForm({ ...form, scheduleText: e.target.value })} className="w-full h-9 px-3 rounded-lg border border-slate-200" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowModal(false)} className="h-9 px-4 rounded-lg border border-slate-300 cursor-pointer">
                  取消
                </button>
                <button type="submit" className="h-9 px-5 rounded-lg fp-primary-bg text-white font-medium cursor-pointer">
                  创建计划
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
