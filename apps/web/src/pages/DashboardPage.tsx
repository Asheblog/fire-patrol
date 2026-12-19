import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { AppLayout } from '@/components/layout/AppLayout';
import { useAuthStore } from '@/stores/auth';
import { api } from '@/lib/api';
import { getErrorMessage } from '@/lib/errors';

interface DashboardData {
  kpis: {
    totalEquipments: number;
    intactRate: number;
    monthCompletionRate: number;
    completedTasksMonth: number;
    openTasks: number;
    pendingIssues: number;
    nearExpiryCount: number;
    expiredCount: number;
    abnormalCount: number;
  };
  monthlyTrend: Array<{ month: string; inspections: number; rate: number }>;
  urgentIssues: Array<{ id: number; ticketNo: string; title: string; status: string; severity: string; equipment?: { code: string; locationText: string } }>;
  monitoredEquipments: Array<{
    id: number;
    code: string;
    name: string;
    locationText: string;
    status: string;
    expiryDate: string;
    specifications?: string;
    equipmentType?: { name: string };
    factory?: { name: string };
  }>;
}

export function DashboardPage() {
  const navigate = useNavigate();
  const { factoryId } = useAuthStore();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const requestRef = useRef(0);

  const load = () => {
    const reqId = ++requestRef.current;
    setLoading(true);
    setError('');
    api
      .get('/api/reports/dashboard', { params: factoryId ? { factoryId } : {} })
      .then((r) => { if (reqId === requestRef.current) setData(r.data); })
      .catch((err) => { if (reqId === requestRef.current) setError(getErrorMessage(err, '看板数据加载失败，请重试')); })
      .finally(() => { if (reqId === requestRef.current) setLoading(false); });
  };

  useEffect(() => {
    load();
  }, [factoryId]);

  const kpis = data?.kpis;
  const hasTrend = data?.monthlyTrend.some((month) => month.inspections > 0) ?? false;

  return (
    <AppLayout
      title="安全管理总览"
      subtitle={`首页 / 总览看板 · ${new Date().toLocaleDateString('zh-CN')} 实时数据`}
      searchPlaceholder="搜索器材编号 / 位置..."
      onSearchSubmit={(q) => navigate(q.trim() ? `/equipments?q=${encodeURIComponent(q.trim())}` : '/equipments')}
      actions={
        <>
          <button
            onClick={() => navigate('/m/dashboard')}
            className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            移动工作台
          </button>
          <button
            onClick={() => navigate('/equipments')}
            className="h-9 px-3 rounded-lg fp-primary-bg text-white text-xs font-medium hover:opacity-95 cursor-pointer"
          >
            + 新增器材
          </button>
        </>
      }
    >
      {error && <div role="alert" className="px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-center justify-between gap-3"><span>{error}</span><button type="button" onClick={load} className="font-semibold underline cursor-pointer">重试</button></div>}
      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {[
          {
            label: '器材完好率',
            value: kpis ? `${kpis.intactRate}%` : loading ? '加载中...' : '—',
            sub: `共 ${kpis?.totalEquipments ?? 0} 台在用器材`,
            color: 'text-emerald-700 bg-emerald-50',
            accent: 'bg-emerald-500',
          },
          {
            label: '本月点检完成率',
            value: kpis ? `${kpis.monthCompletionRate}%` : loading ? '加载中...' : '—',
            sub: `本月已完成 ${kpis?.completedTasksMonth ?? 0} 次`,
            color: 'text-blue-700 bg-blue-50',
            accent: 'bg-blue-600',
          },
          {
            label: '待闭环隐患',
            value: kpis ? `${kpis.pendingIssues} 项` : loading ? '加载中...' : '—',
            sub: `异常器材 ${kpis?.abnormalCount ?? 0} 台`,
            color: 'text-red-700 bg-red-50',
            accent: 'bg-red-600',
          },
          {
            label: '30天临期器材',
            value: kpis ? `${kpis.nearExpiryCount} 台` : loading ? '加载中...' : '—',
            sub: `已到期 ${kpis?.expiredCount ?? 0} 台`,
            color: 'text-amber-700 bg-amber-50',
            accent: 'bg-amber-500',
          },
        ].map((k) => (
          <div key={k.label} className="relative bg-white rounded-xl border border-slate-200 p-4 overflow-hidden">
            <div className={`absolute left-0 top-3 bottom-3 w-1 rounded-r ${k.accent}`} />
            <div className="text-xs font-medium text-slate-500 pl-2">{k.label}</div>
            <div className="text-3xl font-bold text-slate-900 mt-1 pl-2">{k.value}</div>
            <div className="mt-3 pl-2">
              <span className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-medium ${k.color}`}>{k.sub}</span>
            </div>
          </div>
        ))}
      </div>

      {/* Middle Row: Chart + Urgent Todos */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-8 bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-[15px] font-bold text-slate-900">近6月巡检点检趋势与完成率</h2>
            <span className="px-3 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap bg-blue-50 text-blue-700 border border-blue-200">
              {hasTrend && data ? `${data.monthlyTrend[data.monthlyTrend.length - 1].month} 趋势已更新` : '实时汇总'}
            </span>
          </div>
          <div className="h-[220px] relative">
            {loading ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-500">正在加载趋势数据...</div>
            ) : error ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-500">趋势加载失败，请点击上方重试</div>
            ) : !hasTrend ? (
              <div className="h-full flex flex-col items-center justify-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl">
                <span>近 6 个月暂无点检趋势数据</span>
                <span className="text-[11px] mt-1">完成移动端或小程序首次点检后，将自动生成统计图表</span>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data?.monthlyTrend || []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
                  <Tooltip />
                  <Bar dataKey="rate" name="完成率%" fill="var(--fp-action-primary, #2563EB)" radius={[6, 6, 0, 0]} maxBarSize={32} />
                  <Bar dataKey="inspections" name="点检次数" fill="#10B981" radius={[6, 6, 0, 0]} maxBarSize={32} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="xl:col-span-4 bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-[15px] font-bold text-slate-900">紧急待办与实时隐患</h2>
            <button onClick={() => navigate('/issues')} className="text-xs fp-primary-text font-medium hover:underline cursor-pointer">
              全部隐患 →
            </button>
          </div>
          <div className="space-y-2.5">
            {loading && !data ? (
              <div className="text-xs text-slate-400 py-8 text-center">正在加载紧急隐患...</div>
            ) : error && !data ? (
              <div className="text-xs text-slate-400 py-8 text-center">加载失败，请点击上方重试</div>
            ) : (data?.urgentIssues || []).length === 0 ? (
              <div className="text-xs text-slate-400 py-8 text-center">当前无未闭环隐患，状态良好</div>
            ) : (
              data?.urgentIssues.map((iss) => (
                <button
                  type="button"
                  key={iss.id}
                  onClick={() => navigate('/issues')}
                  className="w-full text-left p-3 rounded-lg bg-slate-50 hover:bg-blue-50/50 cursor-pointer flex items-start gap-2.5"
                >
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-red-50 text-red-600 shrink-0 whitespace-nowrap">
                    {iss.status === 'PENDING_AUDIT' ? '待复核' : iss.severity === 'CRITICAL' ? '紧急' : '待整改'}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-slate-900 truncate">
                      {iss.ticketNo} · {iss.title}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate mt-0.5">
                      {iss.equipment?.code} · {iss.equipment?.locationText}
                    </div>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Bottom Monitored Equipment Table */}
      <div className="bg-white rounded-xl border border-slate-200 p-5">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <h2 className="text-[15px] font-bold text-slate-900">重点监控器材列表</h2>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-red-50 text-red-600">
              临期 / 异常 {(data?.monitoredEquipments || []).length}
            </span>
          </div>
          <button onClick={() => navigate('/equipments')} className="text-xs fp-primary-text font-medium cursor-pointer">
            进入器材台账 →
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-500">
                <th className="py-2.5 px-3 rounded-l-lg">器材编号</th>
                <th className="py-2.5 px-3">类型与规格</th>
                <th className="py-2.5 px-3">所属厂区 / 位置</th>
                <th className="py-2.5 px-3">状态</th>
                <th className="py-2.5 px-3">有效截止日</th>
                <th className="py-2.5 px-3 rounded-r-lg">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    正在加载台账数据...
                  </td>
                </tr>
              ) : (data?.monitoredEquipments || []).length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    当前厂区暂无临期或异常器材
                  </td>
                </tr>
              ) : (
                data?.monitoredEquipments.map((eq) => (
                  <tr key={eq.id} className="hover:bg-slate-50">
                    <td className="py-3 px-3 font-mono font-semibold text-red-600">{eq.code}</td>
                    <td className="py-3 px-3 text-slate-700">
                      {eq.equipmentType?.name} {eq.specifications ? `· ${eq.specifications}` : ''}
                    </td>
                    <td className="py-3 px-3 text-slate-600">{eq.locationText}</td>
                    <td className="py-3 px-3">
                      <span
                        className={`inline-block whitespace-nowrap px-2 py-0.5 rounded-full text-[11px] font-medium ${
                          eq.status === 'ABNORMAL'
                            ? 'bg-red-50 text-red-600'
                            : eq.status === 'NEAR_EXPIRY' || eq.status === 'EXPIRED'
                              ? 'bg-amber-50 text-amber-700'
                              : 'bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        {eq.status === 'NORMAL'
                          ? '正常'
                          : eq.status === 'ABNORMAL'
                            ? '异常'
                            : eq.status === 'NEAR_EXPIRY'
                              ? '临期'
                              : eq.status === 'EXPIRED'
                                ? '已到期'
                                : '报废'}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-slate-600">{Number.isNaN(new Date(eq.expiryDate).getTime()) ? '-' : new Date(eq.expiryDate).toLocaleDateString('zh-CN')}</td>
                    <td className="py-3 px-3">
                      <button onClick={() => navigate(`/m/inspection/${eq.code}`)} className="fp-primary-text font-medium hover:underline cursor-pointer">
                        去点检
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </AppLayout>
  );
}
