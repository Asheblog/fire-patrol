import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '@/lib/api';
import { useBranding } from '@/providers/BrandingProvider';

export function MobileDashboard() {
  const navigate = useNavigate();
  const { branding } = useBranding();
  const [rows, setRows] = useState<Array<{ id: number; overallResult: string; inspectionTime: string; source: string; equipment?: { code: string; locationText: string } }>>([]);

  useEffect(() => {
    api.get('/api/inspections', { params: { pageSize: 8 } }).then((r) => setRows(r.data?.items || [])).catch(() => undefined);
  }, []);

  return (
    <div className="min-h-screen bg-[#F8FAFC] max-w-[430px] mx-auto pb-24">
      <header className="bg-[#0F172A] text-white px-4 py-4 flex items-center justify-between sticky top-0 z-10">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg fp-primary-bg flex items-center justify-center font-bold text-xs">
            {branding.brandShortName?.slice(0, 1) || 'F'}
          </div>
          <div>
            <div className="text-sm font-bold leading-tight">{branding.brandName} H5</div>
            <div className="text-[11px] text-slate-400">{branding.brandShortName} · 移动巡检工作台</div>
          </div>
        </div>
        <Link to="/dashboard" className="text-[11px] px-2.5 py-1 rounded-full bg-slate-800 text-slate-200">
          PC后台
        </Link>
      </header>

      <main className="p-4 space-y-4">
        <div className="rounded-2xl bg-slate-900 text-white p-4 space-y-2">
          <div className="text-xs text-slate-400">本月现场巡检</div>
          <div className="text-2xl font-bold">支持离线弱网缓存</div>
          <div className="text-[11px] text-slate-300">支持强弱光自适应扫码、连续扫码模式与拍照水印上传</div>
        </div>

        <button
          onClick={() => navigate('/m/scan')}
          className="w-full h-14 rounded-2xl fp-primary-bg text-white font-bold text-base shadow-sm cursor-pointer"
        >
          打开摄像头扫码点检
        </button>

        <Link
          to="/m/issues"
          className="block w-full h-11 rounded-xl bg-white border border-slate-200 text-slate-700 font-semibold text-sm flex items-center justify-center"
        >
          移动端隐患整改与复核
        </Link>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5">
          <div className="text-xs font-bold text-slate-800">最近点检记录</div>
          {rows.length === 0 ? (
            <div className="text-xs text-slate-400 py-6 text-center">暂无点检记录</div>
          ) : (
            rows.map((r) => (
              <div key={r.id} className="p-3 rounded-xl bg-slate-50 flex items-center justify-between text-xs">
                <div>
                  <div className="font-mono font-bold text-slate-900">{r.equipment?.code}</div>
                  <div className="text-[11px] text-slate-500">{r.equipment?.locationText}</div>
                </div>
                <span className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${r.overallResult === 'NORMAL' ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-600'}`}>
                  {r.overallResult === 'NORMAL' ? '正常' : '异常'}
                </span>
              </div>
            ))
          )}
        </div>
      </main>
    </div>
  );
}
