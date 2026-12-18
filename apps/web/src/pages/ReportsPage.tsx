import { useEffect, useState } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { useBranding } from '@/providers/BrandingProvider';
import { api } from '@/lib/api';

export function ReportsPage() {
  const { branding } = useBranding();
  const [report, setReport] = useState<Record<string, unknown> | null>(null);
  const [logs, setLogs] = useState<Array<{ id: number; overallResult: string; inspectionTime: string; source: string; equipment?: { code: string; name: string; locationText: string }; inspector?: { fullName: string } }>>([]);

  useEffect(() => {
    api.get('/api/reports/compliance').then((r) => setReport(r.data));
    api.get('/api/inspections', { params: { pageSize: 30 } }).then((r) => setLogs(r.data?.items || []));
  }, []);

  return (
    <AppLayout
      title="报表中心与迎检合规档案"
      subtitle="白标合规月报预览 · Excel 台账导出 · 历史点检流水"
      actions={
        <>
          <button
            onClick={async () => {
              const res = await api.get('/api/equipments/export/excel', { responseType: 'blob' });
              const url = URL.createObjectURL(res.data);
              const a = document.createElement('a');
              a.href = url;
              a.download = 'fire-patrol-equipments.xlsx';
              a.click();
              URL.revokeObjectURL(url);
            }}
            className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-medium cursor-pointer"
          >
            导出器材 Excel
          </button>
          <button
            onClick={async () => {
              const res = await api.get('/api/reports/export/issues', { responseType: 'blob' });
              const url = URL.createObjectURL(res.data);
              const a = document.createElement('a');
              a.href = url;
              a.download = 'fire-patrol-issues.xlsx';
              a.click();
              URL.revokeObjectURL(url);
            }}
            className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-medium cursor-pointer"
          >
            导出隐患 Excel
          </button>
          <button onClick={() => window.print()} className="h-9 px-3 rounded-lg fp-primary-bg text-white text-xs font-medium cursor-pointer">
            打印迎检 PDF
          </button>
        </>
      }
    >
      <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
        <div className="border-t-4 fp-primary-border pt-4 flex items-center justify-between">
          <div>
            <div className="text-xs font-bold fp-primary-text">{branding.brandShortName || branding.brandName} · 消防安全合规报告</div>
            <h2 className="text-xl font-bold text-slate-900 mt-1">{(report?.reportMeta as { title?: string })?.title || '月度消防器材巡检合规报告'}</h2>
            <div className="text-xs text-slate-500 mt-1">依据标准：GB 25201 / GA 95 / GB 50444</div>
          </div>
          {branding.enablePdfCoverSeal && (
            <div className="w-16 h-16 rounded-full border-2 border-red-600 text-red-600 text-[10px] font-bold flex items-center justify-center text-center p-1">
              {branding.brandShortName || '企业'} 电子专用章
            </div>
          )}
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="p-4 border-b border-slate-200 font-bold text-sm">历史点检流水 ({logs.length})</div>
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="bg-slate-50 text-slate-500">
              <th className="py-2.5 px-4">器材编号</th>
              <th className="py-2.5 px-4">位置</th>
              <th className="py-2.5 px-4">结果</th>
              <th className="py-2.5 px-4">来源端</th>
              <th className="py-2.5 px-4">点检人</th>
              <th className="py-2.5 px-4">时间</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {logs.map((l) => (
              <tr key={l.id}>
                <td className="py-3 px-4 font-mono font-bold text-slate-900">{l.equipment?.code}</td>
                <td className="py-3 px-4 text-slate-600">{l.equipment?.locationText}</td>
                <td className="py-3 px-4">
                  <span className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${l.overallResult === 'NORMAL' ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-600'}`}>
                    {l.overallResult === 'NORMAL' ? '正常' : '异常'}
                  </span>
                </td>
                <td className="py-3 px-4 text-slate-500">{l.source}</td>
                <td className="py-3 px-4 text-slate-600">{l.inspector?.fullName || '-'}</td>
                <td className="py-3 px-4 text-slate-500">{new Date(l.inspectionTime).toLocaleString('zh-CN')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AppLayout>
  );
}
