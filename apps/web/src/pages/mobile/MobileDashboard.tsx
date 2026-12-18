import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '@/lib/api';
import { withExpectedUserId } from '@/lib/api';
import { useBranding } from '@/providers/BrandingProvider';
import { useAuthStore } from '@/stores/auth';
import { getErrorMessage } from '@/lib/errors';
import { clearFailedInspection, flushOfflineInspections, readInspectionQueue, type SyncFailure } from '@/lib/inspection';
import { hasPermission } from '@/lib/access';

export function MobileDashboard() {
  const navigate = useNavigate();
  const { branding } = useBranding();
  const { user, logout } = useAuthStore();
  const [rows, setRows] = useState<Array<{ id: number; overallResult: string; inspectionTime: string; source: string; equipment?: { code: string; locationText: string } }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [syncMsg, setSyncMsg] = useState('');
  const [pendingOffline, setPendingOffline] = useState(0);
  const [syncFailures, setSyncFailures] = useState<SyncFailure[]>([]);
  const [queueItems, setQueueItems] = useState<Array<{ clientSubmissionId: string; equipmentCode: string; lastError?: { message: string } }>>([]);
  const [syncing, setSyncing] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const userId = user?.sub;

  const refreshQueue = useCallback(() => {
    if (!userId) return;
    const queue = readInspectionQueue(userId);
    setQueueItems(queue.map((p) => ({ clientSubmissionId: p.clientSubmissionId, equipmentCode: p.equipmentCode, lastError: p.lastError })));
    setPendingOffline(queue.length);
  }, [userId]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    api.get('/api/inspections', { params: { pageSize: 8 } })
      .then((r) => { if (active) setRows(Array.isArray(r.data?.items) ? r.data.items : []); })
      .catch((err) => { if (active) setError(getErrorMessage(err, '最近点检记录加载失败，请重试')); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const syncOffline = useCallback((manual = false) => {
    if (!userId) return;
    if (!manual && !navigator.onLine) return;
    if (readInspectionQueue(userId).length === 0) {
      refreshQueue();
      return;
    }
    const controller = abortRef.current ?? new AbortController();
    abortRef.current = controller;
    if (controller.signal.aborted) return;
    setSyncing(true);
    setSyncMsg('');
    flushOfflineInspections(userId, (p, signal) => api.post('/api/inspections', p, withExpectedUserId({ signal }, userId)), localStorage, { signal: controller.signal })
      .then((r) => {
        if (controller.signal.aborted) return;
        setSyncFailures(r.failures);
        refreshQueue();
        if (r.synced > 0) setSyncMsg(`已同步 ${r.synced} 条离线点检${r.failed ? `，${r.failed} 条需处理` : ''}`);
        else if (r.failed > 0) setSyncMsg(`${r.failed} 条离线点检被服务端拒绝，请修正或移除后重试`);
        else if (r.stopped) setSyncMsg('网络不稳定，剩余离线记录已保留，稍后自动重试');
      })
      .catch(() => { if (!controller.signal.aborted) setSyncMsg('同步失败，离线记录已保留，可点击重试'); })
      .finally(() => { if (!controller.signal.aborted) setSyncing(false); });
  }, [userId, refreshQueue]);

  useEffect(() => {
    if (!userId) return;
    refreshQueue();
    setSyncFailures([]);
    setSyncMsg('');
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const run = () => {
      if (controller.signal.aborted) return;
      syncOffline();
    };
    run();
    window.addEventListener('online', run);
    return () => {
      window.removeEventListener('online', run);
      controller.abort();
      if (abortRef.current === controller) abortRef.current = null;
    };
  }, [userId, refreshQueue, syncOffline]);

  const removeFailed = (clientSubmissionId: string) => {
    if (!userId) return;
    clearFailedInspection(userId, clientSubmissionId);
    setSyncFailures((prev) => prev.filter((f) => f.clientSubmissionId !== clientSubmissionId));
    refreshQueue();
    setSyncMsg('已从本机队列移除该条离线记录');
  };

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
        <div className="flex items-center gap-2">
          {hasPermission(user, 'dashboard:read') && <Link to="/dashboard" className="text-[11px] px-2.5 py-1 rounded-full bg-slate-800 text-slate-200">
            PC后台
          </Link>}
          <button type="button" onClick={() => { logout(); navigate('/login'); }} className="text-[11px] px-2.5 py-1 rounded-full bg-slate-800 text-slate-200 cursor-pointer">
            退出
          </button>
        </div>
      </header>

      <main className="p-4 space-y-4">
        <div className="rounded-2xl bg-slate-900 text-white p-4 space-y-2">
          <div className="text-xs text-slate-400">现场点检</div>
          <div className="text-xl font-bold">{user?.fullName || '点检员'}，开始本班巡检</div>
          <div className="text-[11px] text-slate-300">现场照片需联网上传；网络中断或服务暂不可用时，点检会保存到当前账号的本机队列，联网后自动补传。</div>
          {pendingOffline > 0 && <div className="text-[11px] text-amber-300">本机有 {pendingOffline} 条点检待同步</div>}
        </div>

        <button
          onClick={() => navigate('/m/scan')}
          className="w-full h-14 rounded-2xl fp-primary-bg text-white font-bold text-base shadow-sm cursor-pointer"
        >
          打开摄像头扫码点检
        </button>

        <Link
          to="/m/issues"
          className="w-full h-11 rounded-xl bg-white border border-slate-200 text-slate-700 font-semibold text-sm flex items-center justify-center"
        >
          移动端隐患整改与复核
        </Link>

        {syncMsg && <div role="status" aria-live="polite" className="px-3 py-2 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-800">{syncMsg}</div>}

        {(queueItems.length > 0 || syncFailures.length > 0) && (
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-bold text-slate-800">本账号待同步点检 ({queueItems.length})</div>
              <button type="button" onClick={() => syncOffline(true)} disabled={syncing} className="text-[11px] font-semibold fp-primary-text cursor-pointer disabled:opacity-50">
                {syncing ? '同步中...' : '立即重试'}
              </button>
            </div>
            {queueItems.map((item) => (
              <div key={item.clientSubmissionId} className={`rounded-xl border p-3 text-xs ${item.lastError ? 'border-red-200 bg-red-50' : 'border-slate-200 bg-slate-50'}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-bold text-slate-900">{item.equipmentCode}</span>
                  <span className={item.lastError ? 'text-red-700' : 'text-amber-700'}>{item.lastError ? '需修正或移除' : '等待同步'}</span>
                </div>
                {item.lastError && <div className="mt-1 text-[11px] text-red-700">原因：{item.lastError.message}</div>}
                {item.lastError && (
                  <button type="button" onClick={() => removeFailed(item.clientSubmissionId)} className="mt-2 h-8 px-3 rounded-lg border border-red-300 bg-white text-red-600 text-[11px] font-semibold cursor-pointer">
                    移出本机队列
                  </button>
                )}
              </div>
            ))}
            {syncFailures.length > 0 && <div className="text-[11px] text-slate-500">被拒绝的记录不会自动删除；请联系管理员核对器材或检查项后，重新点检或移出队列。</div>}
          </div>
        )}

        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5">
          <div className="text-xs font-bold text-slate-800">最近点检记录</div>
          {error && <div role="alert" className="text-xs text-red-600">{error}</div>}
          {loading ? (
            <div className="text-xs text-slate-400 py-6 text-center">正在加载最近点检记录...</div>
          ) : rows.length === 0 ? (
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
