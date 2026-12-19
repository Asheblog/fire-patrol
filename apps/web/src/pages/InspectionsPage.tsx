import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AppLayout } from '@/components/layout/AppLayout';
import { useAuthStore } from '@/stores/auth';
import { api } from '@/lib/api';
import { getErrorMessage } from '@/lib/errors';
import { SelectField } from '@/components/ui/SelectField';

interface InspectionRow {
  id: number;
  overallResult: string;
  source: string;
  description?: string;
  inspectionTime: string;
  inspectionImageUrls?: string[];
  checklistResults?: Array<{ itemName?: string; result?: string; note?: string; numericValue?: number; unit?: string }>;
  geoMeta?: { distanceMeters?: number; lat?: number; lng?: number; channel?: string; capturedAt?: string } | null;
  fraudFlags?: string[] | null;
  equipment?: { id: number; code: string; name: string; locationText: string; factory?: { name: string } };
  inspector?: { id: number; fullName: string; username: string };
  issue?: { id: number; ticketNo: string; status: string } | null;
}

const SOURCE_LABEL: Record<string, string> = {
  H5: '移动 H5',
  MINIPROGRAM: '微信小程序',
  WEB_MANUAL: 'PC 后台',
};

const PAGE_SIZE = 100;

function formatTime(value: string) {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '-' : d.toLocaleString('zh-CN');
}

export function InspectionsPage() {
  const navigate = useNavigate();
  const { factoryId } = useAuthStore();
  const [items, setItems] = useState<InspectionRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [resultFilter, setResultFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<InspectionRow | null>(null);
  const requestRef = useRef(0);

  const load = (nextPage: number) => {
    const reqId = ++requestRef.current;
    setPage(nextPage);
    setLoading(true);
    setError('');
    setItems([]);
    setSelected(null);
    api
      .get('/api/inspections', {
        params: {
          ...(factoryId ? { factoryId } : {}),
          ...(resultFilter ? { result: resultFilter } : {}),
          page: nextPage,
          pageSize: PAGE_SIZE,
        },
      })
      .then((r) => {
        if (reqId !== requestRef.current) return;
        const list: InspectionRow[] = r.data.items;
        setItems(list);
        setTotal(r.data.total);
        setSelected(list[0] ?? null);
      })
      .catch((err) => {
        if (reqId === requestRef.current) setError(getErrorMessage(err, '点检记录加载失败，请重试'));
      })
      .finally(() => {
        if (reqId === requestRef.current) setLoading(false);
      });
  };

  useEffect(() => {
    setTotal(0);
    load(1);
    return () => { requestRef.current++; };
  }, [factoryId, resultFilter]);

  // The list endpoint includes all fields displayed in the detail panel.
  const activeDetail = selected;

  return (
    <AppLayout
      title="点检记录与异常核验"
      subtitle="现场点检流水 · 检查项明细 · 拍照与定位防作弊核验"
      actions={
        <button
          type="button"
          onClick={() => load(page)}
          disabled={loading}
          className="h-9 px-3 rounded-lg fp-primary-bg text-white text-xs font-medium cursor-pointer disabled:opacity-60"
        >
          {loading ? '刷新中...' : '刷新记录'}
        </button>
      }
    >
      {error && (
        <div role="alert" className="px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-center justify-between gap-3">
          <span>{error}</span>
          <button type="button" onClick={() => load(page)} className="font-semibold underline cursor-pointer">重试</button>
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 p-3 flex flex-wrap items-center gap-2">
        <SelectField
          variant="subtle"
          ariaLabel="按点检结果筛选"
          className="min-w-[116px]"
          value={resultFilter}
          onChange={setResultFilter}
          options={[
            { value: '', label: '全部结果' },
            { value: 'NORMAL', label: '正常' },
            { value: 'ABNORMAL', label: '异常' },
          ]}
        />
        <button type="button" onClick={() => load(1)} disabled={loading} className="h-9 px-3 rounded-lg fp-primary-bg text-white text-xs font-medium cursor-pointer disabled:opacity-60">
          查询
        </button>
        <span className="ml-auto text-xs text-slate-500">共 {total} 条点检记录</span>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-8 bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-xs">
              <thead className="whitespace-nowrap">
                <tr className="bg-slate-50 text-slate-500 border-b border-slate-200">
                  <th className="py-3 px-2.5 text-left">器材编号 / 位置</th>
                  <th className="py-3 px-2.5 text-left">点检结果</th>
                  <th className="py-3 px-2.5 text-left">来源端</th>
                  <th className="py-3 px-2.5 text-left">点检人</th>
                  <th className="py-3 px-2.5 text-left">点检时间</th>
                  <th className="py-3 px-2.5 text-left">关联隐患</th>
                  <th className="py-3 px-2.5 text-left">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr><td colSpan={7} className="py-10 text-center text-slate-400">正在加载点检记录...</td></tr>
                ) : items.length === 0 ? (
                  <tr><td colSpan={7} className="py-10 text-center text-slate-400">暂无符合条件的点检记录</td></tr>
                ) : items.map((row) => {
                  const isSel = selected?.id === row.id;
                  return (
                    <tr
                      key={row.id}
                      onClick={() => setSelected(row)}
                      className={`cursor-pointer ${isSel ? 'bg-blue-50/70' : 'hover:bg-slate-50'}`}
                    >
                      <td className="py-3 px-2.5">
                        <div className="font-mono font-bold text-slate-900 [overflow-wrap:anywhere]">{row.equipment?.code || '-'}</div>
                        <div className="text-[11px] text-slate-500 [overflow-wrap:anywhere]">{row.equipment?.name || '-'} · {row.equipment?.locationText || '-'}</div>
                      </td>
                      <td className="py-3 px-2.5">
                        <span
                          className={`inline-block whitespace-nowrap px-2 py-0.5 rounded-full text-[11px] font-medium ${
                            row.overallResult === 'NORMAL' ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-600'
                          }`}
                        >
                          {row.overallResult === 'NORMAL' ? '正常' : '异常'}
                        </span>
                      </td>
                      <td className="py-3 px-2.5 text-slate-600 whitespace-nowrap">{SOURCE_LABEL[row.source] || row.source}</td>
                      <td className="py-3 px-2.5 text-slate-600 [overflow-wrap:anywhere]">{row.inspector?.fullName || '-'}</td>
                      <td className="py-3 px-2.5 text-slate-500">{formatTime(row.inspectionTime)}</td>
                      <td className="py-3 px-2.5 [overflow-wrap:anywhere]">
                        {row.issue ? (
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); navigate('/issues'); }}
                            className="font-mono text-[11px] fp-primary-text font-semibold hover:underline cursor-pointer"
                          >
                            {row.issue.ticketNo}
                          </button>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                      <td className="py-3 px-2.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); setSelected(row); }}
                          className="fp-primary-text font-medium hover:underline cursor-pointer"
                        >
                          查看明细
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {total > PAGE_SIZE && (
            <nav aria-label="点检记录分页" className="p-3 flex items-center justify-end gap-3 border-t border-slate-200 text-xs text-slate-600">
              <button type="button" disabled={loading || page === 1} onClick={() => load(page - 1)} className="px-2 py-1 rounded border border-slate-200 disabled:opacity-50 cursor-pointer">上一页</button>
              <span>第 {page} / {Math.ceil(total / PAGE_SIZE)} 页</span>
              <button type="button" disabled={loading || page >= Math.ceil(total / PAGE_SIZE)} onClick={() => load(page + 1)} className="px-2 py-1 rounded border border-slate-200 disabled:opacity-50 cursor-pointer">下一页</button>
            </nav>
          )}
        </div>

        <div className="xl:col-span-4 bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-[15px] font-bold text-slate-900">点检明细与防作弊校验</h2>
            {activeDetail && (
              <span
                className={`inline-block whitespace-nowrap px-2 py-0.5 rounded-full text-[11px] font-medium ${
                  activeDetail.overallResult === 'NORMAL' ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-600'
                }`}
              >
                {activeDetail.overallResult === 'NORMAL' ? '正常' : '异常'}
              </span>
            )}
          </div>

          {!activeDetail ? (
            <div className="text-xs text-slate-400 py-12 text-center">请在左侧选择一条点检记录查看明细</div>
          ) : (
            <div className="space-y-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                <div className="font-mono font-bold text-slate-900 [overflow-wrap:anywhere]">{activeDetail.equipment?.code}</div>
                <div className="text-slate-700 [overflow-wrap:anywhere]">{activeDetail.equipment?.name} · {activeDetail.equipment?.locationText}</div>
                <div className="text-[11px] text-slate-500">
                  点检人：{activeDetail.inspector?.fullName || '-'} · 来源：{SOURCE_LABEL[activeDetail.source] || activeDetail.source}
                </div>
                <div className="text-[11px] text-slate-500">时间：{formatTime(activeDetail.inspectionTime)}</div>
              </div>

              {activeDetail.description && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[11px] font-bold text-slate-600 mb-1">现场备注</div>
                  <div className="text-slate-700">{activeDetail.description}</div>
                </div>
              )}

              <div className="space-y-1.5">
                <div className="text-[11px] font-bold text-slate-600">检查项结果</div>
                {(!activeDetail.checklistResults || activeDetail.checklistResults.length === 0) ? (
                  <div className="text-slate-400">无检查项明细</div>
                ) : (
                  activeDetail.checklistResults.map((item, idx) => (
                    <div key={idx} className="flex items-center justify-between gap-2 p-2 rounded-lg bg-slate-50 border border-slate-200">
                      <div className="min-w-0">
                        <div className="font-medium text-slate-800 truncate">{item.itemName || `项 ${idx + 1}`}</div>
                        {item.note && <div className="text-[11px] text-slate-500">{item.note}</div>}
                      </div>
                      <div className="shrink-0 whitespace-nowrap text-right">
                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${item.result === 'NORMAL' ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-600'}`}>
                          {item.result === 'NORMAL' ? '正常' : '异常'}
                        </span>
                        {typeof item.numericValue === 'number' && (
                          <div className="text-[11px] text-slate-500 mt-0.5">{item.numericValue}{item.unit || ''}</div>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>

              {activeDetail.fraudFlags && activeDetail.fraudFlags.length > 0 && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 space-y-1">
                  <div className="text-[11px] font-bold">防作弊标记</div>
                  <div className="text-[11px] break-all">{activeDetail.fraudFlags.join(' / ')}</div>
                </div>
              )}

              {activeDetail.geoMeta && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                  <div className="text-[11px] font-bold text-slate-600">现场定位</div>
                  {activeDetail.geoMeta.lat !== undefined && activeDetail.geoMeta.lng !== undefined && (
                    <div className="text-slate-700">纬度 {activeDetail.geoMeta.lat} · 经度 {activeDetail.geoMeta.lng}</div>
                  )}
                  {activeDetail.geoMeta.distanceMeters !== undefined && <div>距离器材 {Math.round(activeDetail.geoMeta.distanceMeters)} 米</div>}
                  {activeDetail.geoMeta.capturedAt && <div>采集时间：{formatTime(activeDetail.geoMeta.capturedAt)}</div>}
                </div>
              )}

              {activeDetail.inspectionImageUrls && activeDetail.inspectionImageUrls.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold text-slate-600">现场照片</div>
                  <div className="grid grid-cols-2 gap-2">
                    {activeDetail.inspectionImageUrls.map((url, index) => (
                      <img key={`${url}-${index}`} src={url} alt={`点检照片 ${index + 1}`} className="w-full h-28 object-cover rounded-lg border border-slate-200" />
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </AppLayout>
  );
}
