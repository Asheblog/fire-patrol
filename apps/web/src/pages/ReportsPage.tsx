import { useEffect, useState } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { useBranding } from '@/providers/BrandingProvider';
import { api } from '@/lib/api';
import { useAuthStore } from '@/stores/auth';
import { getErrorMessage } from '@/lib/errors';

interface ComplianceReport {
  reportMeta?: { title?: string; standardRef?: string; generatedAt?: string; generatedBy?: string };
  summary?: { totalEquipments?: number; intactRate?: number; monthCompletionRate?: number; pendingIssues?: number; completedTasksMonth?: number; nearExpiryCount?: number; expiredCount?: number; abnormalCount?: number };
}

function downloadBlobError(err: unknown) {
  if (err instanceof Blob) return err.text().then((t) => { try { return JSON.parse(t).message || '导出失败'; } catch { return '导出失败'; } });
  return Promise.resolve(getErrorMessage(err, '导出失败，请稍后重试'));
}

export function ReportsPage() {
  const { branding } = useBranding();
  const { factoryId } = useAuthStore();
  const [report, setReport] = useState<ComplianceReport | null>(null);
  const [logs, setLogs] = useState<Array<{ id: number; overallResult: string; inspectionTime: string; source: string; equipment?: { code: string; name: string; locationText: string }; inspector?: { fullName: string } }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [exporting, setExporting] = useState('');

  const load = () => {
    let active = true;
    setLoading(true);
    setError('');
    const params = factoryId ? { factoryId } : {};
    Promise.all([
      api.get('/api/reports/compliance', { params }),
      api.get('/api/inspections', { params: { pageSize: 30, ...params } }),
    ])
      .then(([complianceRes, logsRes]) => {
        if (!active) return;
        setReport(complianceRes.data);
        setLogs(Array.isArray(logsRes.data?.items) ? logsRes.data.items : []);
      })
      .catch((err) => { if (active) setError(getErrorMessage(err, '报表加载失败，请重试')); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  };

  useEffect(() => load(), [factoryId]);

  const exportExcel = async (kind: 'equipments' | 'issues') => {
    setExporting(kind);
    setNotice('');
    setError('');
    try {
      const res = kind === 'equipments'
        ? await api.get('/api/equipments/export/excel', { params: factoryId ? { factoryId } : {}, responseType: 'blob' })
        : await api.get('/api/reports/export/issues', { responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = kind === 'equipments' ? 'fire-patrol-equipments.xlsx' : 'fire-patrol-issues.xlsx';
      a.click();
      URL.revokeObjectURL(url);
      setNotice(kind === 'equipments' ? '器材 Excel 已导出' : '隐患 Excel 已导出');
    } catch (err) {
      setError(await downloadBlobError(err));
    } finally {
      setExporting('');
    }
  };

  const summary = report?.summary;

  return (
    <AppLayout
      title="报表中心与迎检合规档案"
      subtitle="白标合规月报预览 · Excel 台账导出 · 历史点检流水"
      actions={
        <>
          <button disabled={Boolean(exporting)} onClick={() => exportExcel('equipments')} className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-medium cursor-pointer disabled:opacity-50">
            {exporting === 'equipments' ? '导出中...' : '导出器材 Excel'}
          </button>
          <button disabled={Boolean(exporting)} onClick={() => exportExcel('issues')} className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-medium cursor-pointer disabled:opacity-50">
            {exporting === 'issues' ? '导出中...' : '导出隐患 Excel'}
          </button>
          <button onClick={() => window.print()} className="h-9 px-3 rounded-lg fp-primary-bg text-white text-xs font-medium cursor-pointer">
            打印迎检 PDF
          </button>
        </>
      }
    >
      {error && <div role="alert" className="px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-center justify-between gap-3"><span>{error}</span><button type="button" onClick={load} className="font-semibold underline cursor-pointer">重试</button></div>}
      {notice && <div role="status" aria-live="polite" className="px-3 py-2 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-700">{notice}</div>}
      <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
        <div className="border-t-4 fp-primary-border pt-4 flex items-center justify-between">
          <div>
            <div className="text-xs font-bold fp-primary-text">{branding.brandShortName || branding.brandName} · 消防安全合规报告</div>
            <h2 className="text-xl font-bold text-slate-900 mt-1">{(report?.reportMeta as { title?: string })?.title || '月度消防器材巡检合规报告'}</h2>
            <div className="text-xs text-slate-500 mt-1">依据标准：{report?.reportMeta?.standardRef || 'GB 25201 / GA 95 / GB 50444'}</div>
            {report?.reportMeta?.generatedAt && (
              <div className="text-[11px] text-slate-400 mt-1">生成时间：{new Date(report.reportMeta.generatedAt).toLocaleString('zh-CN')} {report.reportMeta.generatedBy ? `· 生成人：${report.reportMeta.generatedBy}` : ''}</div>
            )}
          </div>
          {branding.enablePdfCoverSeal && (
            branding.sealImageUrl ? (
              <img src={branding.sealImageUrl} alt={`${branding.brandName} 电子签章`} className="w-20 h-20 object-contain -rotate-6" />
            ) : (
              <div className="w-16 h-16 rounded-full border-2 border-red-600 text-red-600 text-[10px] font-bold flex items-center justify-center text-center p-1">
                {branding.brandShortName || '企业'} 电子专用章
              </div>
            )
          )}
        </div>
      </div>

      {summary && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: '在用器材', value: `${summary.totalEquipments ?? 0} 台` },
            { label: '器材完好率', value: `${summary.intactRate ?? 0}%` },
            { label: '本月点检完成', value: `${summary.completedTasksMonth ?? 0} 次` },
            { label: '待闭环隐患', value: `${summary.pendingIssues ?? 0} 项` },
          ].map((item) => (
            <div key={item.label} className="bg-white rounded-xl border border-slate-200 p-4">
              <div className="text-[11px] text-slate-500">{item.label}</div>
              <div className="mt-1 text-xl font-bold text-slate-900">{item.value}</div>
            </div>
          ))}
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="p-4 border-b border-slate-200 font-bold text-sm">历史点检流水 ({logs.length})</div>
        <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-xs">
          <thead>
            <tr className="bg-slate-50 text-slate-500">
              <th className="py-2.5 px-4 text-left">器材编号</th>
              <th className="py-2.5 px-4 text-left">位置</th>
              <th className="py-2.5 px-4 text-left">结果</th>
              <th className="py-2.5 px-4 text-left">来源端</th>
              <th className="py-2.5 px-4 text-left">点检人</th>
              <th className="py-2.5 px-4 text-left">时间</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr><td colSpan={6} className="py-8 text-center text-slate-400">正在加载点检流水与合规报告...</td></tr>
            ) : logs.length === 0 ? (
              <tr><td colSpan={6} className="py-8 text-center text-slate-400">{error ? '加载失败，请点击上方重试' : '暂无点检流水'}</td></tr>
            ) : logs.map((l) => (
              <tr key={l.id}>
                <td className="py-3 px-4 font-mono font-bold text-slate-900">{l.equipment?.code}</td>
                <td className="py-3 px-4 text-slate-600">{l.equipment?.locationText}</td>
                <td className="py-3 px-4">
                  <span className={`inline-block whitespace-nowrap px-2 py-0.5 rounded-full text-[11px] font-medium ${l.overallResult === 'NORMAL' ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-600'}`}>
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
      </div>
    </AppLayout>
  );
}
