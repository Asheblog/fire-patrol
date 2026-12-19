import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AppLayout } from '@/components/layout/AppLayout';
import { useAuthStore } from '@/stores/auth';
import { api } from '@/lib/api';
import { hasPermission } from '@/lib/access';
import { getErrorMessage } from '@/lib/errors';
import { buildRectifyPayload, validateAudit } from '@/lib/issues';
import { SelectField } from '@/components/ui/SelectField';

function buildQuickIssuePayload(form: { equipmentCode: string; severity: string; description: string }) {
  const equipmentCode = form.equipmentCode.trim();
  const description = form.description.trim();
  if (!equipmentCode) throw new Error('请填写关联器材编号');
  if (!description) throw new Error('请填写隐患描述');
  return { equipmentCode, severity: form.severity, description };
}

interface IssueRow {
  id: number;
  ticketNo: string;
  title: string;
  description: string;
  severity: string;
  status: string;
  source: string;
  issuePhotos: string[];
  fixedPhotos: string[];
  solution?: string;
  auditNote?: string;
  slaDueAt?: string;
  createdAt: string;
  equipment?: { id: number; code: string; name: string; locationText: string; factory?: { name: string } };
  activities?: Array<{ id: number; action: string; operatorName?: string; note?: string; createdAt: string }>;
}

const STATUS_TABS = [
  { key: 'PENDING', label: '待整改' },
  { key: 'IN_PROGRESS', label: '整改中' },
  { key: 'PENDING_AUDIT', label: '待复核' },
  { key: 'CLOSED', label: '已关闭' },
  { key: 'REJECTED', label: '已驳回' },
];

const STATUS_LABEL: Record<string, string> = {
  PENDING: '待整改', IN_PROGRESS: '整改中', PENDING_AUDIT: '待复核', CLOSED: '已关闭', REJECTED: '已驳回',
};

export function IssuesPage({ mobile = false }: { mobile?: boolean }) {
  const { factoryId, user } = useAuthStore();
  const navigate = useNavigate();
  const location = useLocation();
  const isMobile = mobile || location.pathname.startsWith('/m/');
  const canRectify = hasPermission(user, 'issue:write');
  const canAudit = hasPermission(user, 'issue:audit');
  const [status, setStatus] = useState('PENDING');
  const [issues, setIssues] = useState<IssueRow[]>([]);
  const [listLoading, setListLoading] = useState(true);
  const [detail, setDetail] = useState<IssueRow | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [solution, setSolution] = useState('');
  const [fixedPhoto, setFixedPhoto] = useState('');
  const [auditNote, setAuditNote] = useState('');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const [reportForm, setReportForm] = useState({ equipmentCode: '', severity: 'MEDIUM', description: '' });
  const [reportError, setReportError] = useState('');
  const [reporting, setReporting] = useState(false);
  const listRequestRef = useRef(0);
  const detailRequestRef = useRef(0);

  const clearActionState = () => {
    setSolution('');
    setFixedPhoto('');
    setAuditNote('');
  };

  const loadDetail = (id: number) => {
    const reqId = ++detailRequestRef.current;
    setDetailLoading(true);
    setError('');
    api.get(`/api/issues/${id}`)
      .then((r) => { if (reqId === detailRequestRef.current) { setDetail(r.data); clearActionState(); } })
      .catch((err) => { if (reqId === detailRequestRef.current) setError(getErrorMessage(err, '隐患详情加载失败，请重试')); })
      .finally(() => { if (reqId === detailRequestRef.current) setDetailLoading(false); });
  };

  const load = (preferredId?: number) => {
    const reqId = ++listRequestRef.current;
    setListLoading(true);
    setError('');
    api
      .get('/api/issues', { params: { status, ...(factoryId ? { factoryId } : {}), pageSize: 50 } })
      .then((r) => {
        if (reqId !== listRequestRef.current) return;
        const list: IssueRow[] = Array.isArray(r.data?.items) ? r.data.items : [];
        setIssues(list);
        if (list.length === 0) {
          setDetail(null);
          clearActionState();
          return;
        }
        const currentId = preferredId ?? detail?.id;
        const next = list.find((i) => i.id === currentId) ?? list[0];
        loadDetail(next.id);
      })
      .catch((err) => {
        if (reqId === listRequestRef.current) setError(getErrorMessage(err, '隐患列表加载失败，请重试'));
      })
      .finally(() => { if (reqId === listRequestRef.current) setListLoading(false); });
  };

  useEffect(() => {
    setDetail(null);
    clearActionState();
    load();
  }, [status, factoryId]);

  const handleUpload = async (file: File) => {
    setUploading(true);
    setError('');
    setMsg('');
    try {
      const fd = new FormData();
      fd.append('file', file);
      const up = await api.post('/api/uploads/image', fd);
      const url = up.data?.url as string | undefined;
      if (!url) throw new Error('上传接口未返回图片地址');
      setFixedPhoto(url);
    } catch (err) {
      setError(getErrorMessage(err, '照片上传失败，请检查格式后重试'));
    } finally {
      setUploading(false);
    }
  };

  const submitRectify = async () => {
    if (!detail) return;
    setError('');
    setMsg('');
    let payload: ReturnType<typeof buildRectifyPayload>;
    try {
      payload = buildRectifyPayload(solution, fixedPhoto);
    } catch (validationErr) {
      setError(getErrorMessage(validationErr, '请检查整改内容'));
      return;
    }
    setSubmitting(true);
    try {
      const issueId = detail.id;
      await api.post(`/api/issues/${issueId}/rectify`, payload);
      setMsg('整改已提交，等待复核关闭');
      clearActionState();
      load(issueId);
    } catch (err) {
      setError(getErrorMessage(err, '提交失败，请重试'));
    } finally {
      setSubmitting(false);
    }
  };

  const submitAudit = async (approved: boolean) => {
    if (!detail) return;
    setError('');
    setMsg('');
    let payload: ReturnType<typeof validateAudit>;
    try {
      payload = validateAudit(approved, auditNote);
    } catch (validationErr) {
      setError(getErrorMessage(validationErr, '请检查复核意见'));
      return;
    }
    setSubmitting(true);
    try {
      await api.post(`/api/issues/${detail.id}/audit`, payload);
      setMsg(approved ? '审核通过，隐患已闭环关闭' : '已驳回并退回重改');
      clearActionState();
      load();
    } catch (err) {
      setError(getErrorMessage(err, '审核失败，请重试'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickReport = async (e: React.FormEvent) => {
    e.preventDefault();
    setReportError('');
    setMsg('');
    setError('');
    let payload: ReturnType<typeof buildQuickIssuePayload>;
    try {
      payload = buildQuickIssuePayload(reportForm);
    } catch (validationErr) {
      setReportError(getErrorMessage(validationErr, '请检查上报内容'));
      return;
    }
    setReporting(true);
    try {
      const r = await api.post('/api/issues', payload);
      setShowReportModal(false);
      setReportForm({ equipmentCode: '', severity: 'MEDIUM', description: '' });
      setMsg(`隐患单 ${r.data?.ticketNo || ''} 已上报，已进入待整改队列`);
      if (status === 'PENDING') {
        load(r.data?.id);
      } else {
        setStatus('PENDING');
      }
    } catch (err) {
      setReportError(getErrorMessage(err, '上报失败，请检查器材编号后重试'));
    } finally {
      setReporting(false);
    }
  };

  const showList = !isMobile || !detail;
  const showDetail = !isMobile || Boolean(detail);

  const reportModal = showReportModal && canRectify ? (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={() => setShowReportModal(false)}>
      <div className="bg-white rounded-2xl w-full max-w-md p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-900">快速上报隐患</h3>
          <button type="button" onClick={() => setShowReportModal(false)} className="text-xs text-slate-400 hover:text-slate-700 cursor-pointer">
            关闭
          </button>
        </div>
        <form onSubmit={handleQuickReport} className="space-y-3 text-xs">
          <div>
            <label htmlFor="issue-eq-code" className="block text-slate-600 mb-1">关联器材编号 *</label>
            <input id="issue-eq-code" required value={reportForm.equipmentCode} onChange={(e) => setReportForm({ ...reportForm, equipmentCode: e.target.value })} placeholder="如 FP-A-0012" className="w-full h-9 px-3 rounded-lg border border-slate-200 font-mono" />
          </div>
          <div>
            <label htmlFor="issue-severity" className="block text-slate-600 mb-1">隐患等级</label>
            <SelectField
              id="issue-severity"
              value={reportForm.severity}
              onChange={(severity) => setReportForm({ ...reportForm, severity })}
              options={[
                { value: 'LOW', label: '一般隐患' },
                { value: 'MEDIUM', label: '中等隐患' },
                { value: 'HIGH', label: '高危隐患' },
                { value: 'CRITICAL', label: '紧急隐患' },
              ]}
            />
          </div>
          <div>
            <label htmlFor="issue-desc" className="block text-slate-600 mb-1">隐患描述 *</label>
            <textarea id="issue-desc" required rows={3} maxLength={1000} value={reportForm.description} onChange={(e) => setReportForm({ ...reportForm, description: e.target.value })} placeholder="说明现场异常情况、缺失部件或压力不足等具体问题..." className="w-full p-3 rounded-lg border border-slate-200" />
          </div>
          {reportError && <div role="alert" className="px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-red-700">{reportError}</div>}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowReportModal(false)} className="h-9 px-4 rounded-lg border border-slate-300 text-slate-600 cursor-pointer">取消</button>
            <button type="submit" disabled={reporting} className="h-9 px-5 rounded-lg fp-primary-bg text-white font-semibold cursor-pointer disabled:opacity-60">
              {reporting ? '上报中...' : '提交隐患单'}
            </button>
          </div>
        </form>
      </div>
    </div>
  ) : null;

  const content = (
    <div className={isMobile ? 'min-h-screen bg-[#F8FAFC] max-w-[430px] mx-auto pb-8' : 'space-y-5'}>
      {isMobile && (
        <header className="bg-[#0F172A] text-white h-14 px-4 flex items-center justify-between sticky top-0 z-20">
          <button type="button" onClick={() => (detail ? setDetail(null) : navigate('/m/dashboard'))} className="min-h-11 text-xs text-slate-200 cursor-pointer">
            ‹ {detail ? '返回列表' : '工作台'}
          </button>
          <span className="text-sm font-bold">隐患整改与复核</span>
          <span className="w-12" />
        </header>
      )}
      <div className={isMobile ? 'p-4 space-y-4' : 'contents'}>
      {!isMobile && <div className="space-y-5">
      {msg && <div role="status" aria-live="polite" className="px-3 py-2 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-700">{msg}</div>}
      {error && <div role="alert" className="px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-center justify-between gap-3"><span>{error}</span><button type="button" onClick={() => (detail ? loadDetail(detail.id) : load())} className="font-semibold underline cursor-pointer">重试</button></div>}
      </div>}
      {isMobile && msg && <div role="status" aria-live="polite" className="px-3 py-2 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-700">{msg}</div>}
      {isMobile && error && <div role="alert" className="px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700"><div>{error}</div><button type="button" onClick={() => (detail ? loadDetail(detail.id) : load())} className="mt-1 font-semibold underline cursor-pointer">重试</button></div>}

      {/* Status Tabs */}
      {showList && <div className={`bg-white rounded-xl border border-slate-200 px-3 flex items-center ${isMobile ? 'gap-3 justify-between h-12 overflow-x-auto overflow-y-hidden' : 'gap-5 h-12 overflow-x-auto overflow-y-hidden'}`}>
        {STATUS_TABS.map((t) => (
          <button
            type="button"
            key={t.key}
            onClick={() => setStatus(t.key)}
            className={`h-full shrink-0 min-h-11 text-[13px] border-b-2 transition-colors cursor-pointer ${
              status === t.key ? 'border-blue-600 fp-primary-text font-bold' : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            {t.label}
          </button>
        ))}
        {!isMobile && canRectify && (
          <button
            type="button"
            onClick={() => { setReportError(''); setShowReportModal(true); }}
            className="ml-auto shrink-0 h-8 px-3 rounded-lg fp-primary-bg text-white text-xs font-medium cursor-pointer"
          >
            + 快速上报隐患
          </button>
        )}
      </div>}

      {/* Master-Detail Split */}
      <div className={isMobile ? 'space-y-4' : 'grid grid-cols-1 xl:grid-cols-12 gap-5 items-start'}>
        {showList && <div className={isMobile ? 'bg-white rounded-2xl border border-slate-200 p-4 space-y-3' : 'xl:col-span-4 bg-white rounded-xl border border-slate-200 p-4 space-y-3'}>
          <div className="flex items-center justify-between gap-2">
            <div className="text-sm font-bold text-slate-900">隐患队列 ({issues.length})</div>
            {isMobile && canRectify && (
              <button
                type="button"
                onClick={() => { setReportError(''); setShowReportModal(true); }}
                className="shrink-0 h-8 px-2.5 rounded-lg fp-primary-bg text-white text-xs font-medium cursor-pointer whitespace-nowrap"
              >
                + 快速上报隐患
              </button>
            )}
          </div>
          {listLoading ? (
            <div className="text-xs text-slate-400 py-10 text-center">正在加载隐患队列...</div>
          ) : issues.length === 0 ? (
            <div className="text-xs text-slate-400 py-10 text-center">当前状态下暂无隐患单</div>
          ) : (
            issues.map((iss) => (
              <button
                type="button"
                key={iss.id}
                onClick={() => loadDetail(iss.id)}
                className={`w-full text-left p-3 rounded-xl border cursor-pointer transition-colors ${
                  detail?.id === iss.id ? 'bg-blue-50/60 border-blue-500' : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold text-slate-900">{iss.ticketNo}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold whitespace-nowrap ${
                      iss.severity === 'CRITICAL' || iss.severity === 'HIGH' ? 'bg-red-50 text-red-600' : 'bg-amber-50 text-amber-700'
                    }`}
                  >
                    {iss.severity === 'CRITICAL' ? '紧急' : iss.severity === 'HIGH' ? '高危' : '一般'}
                  </span>
                </div>
                <div className="text-xs font-medium text-slate-800 mt-1.5">
                  {iss.equipment?.code} · {iss.equipment?.name}
                </div>
                <div className="text-[11px] text-slate-500 mt-1">{iss.equipment?.locationText}</div>
              </button>
            ))
          )}
        </div>}

        {showDetail && <div className={isMobile ? 'bg-white rounded-2xl border border-slate-200 p-4 space-y-4' : 'xl:col-span-8 bg-white rounded-xl border border-slate-200 p-6 space-y-5'}>
          {detailLoading && !detail ? (
            <div className="text-xs text-slate-400 py-16 text-center">正在加载隐患详情...</div>
          ) : !detail ? (
            <div className="text-xs text-slate-400 py-16 text-center">请从左侧选择一条隐患单查看整改闭环详情</div>
          ) : (
            <>
              <div className="border-b border-slate-200 pb-4">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="font-mono text-base font-bold text-slate-900">{detail.ticketNo}</span>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 whitespace-nowrap">{STATUS_LABEL[detail.status] || detail.status}</span>
                  <span className="text-xs text-slate-500">
                    关联器材：{detail.equipment?.code} {detail.equipment?.name} · {detail.equipment?.locationText}
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-2">{detail.description}</p>
              </div>

              {/* Before / After Photos */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-slate-50 border border-red-200 space-y-2">
                  <div className="text-xs font-bold text-red-700">异常现场照 · 整改前</div>
                  {detail.issuePhotos?.[0] ? (
                    <img src={detail.issuePhotos[0]} alt="异常现场照" className="w-full h-40 object-cover rounded-lg" />
                  ) : (
                    <div className="w-full h-40 rounded-lg bg-slate-200 flex items-center justify-center text-xs text-slate-500">
                      暂无上传图片
                    </div>
                  )}
                  <p className="text-xs text-slate-700">{detail.description}</p>
                </div>

                <div className="p-4 rounded-xl bg-slate-50 border border-emerald-200 space-y-2">
                  <div className="text-xs font-bold text-emerald-700">整改后复拍 · 现场整改</div>
                  {detail.fixedPhotos?.[0] ? (
                    <img src={detail.fixedPhotos[0]} alt="整改后复拍" className="w-full h-40 object-cover rounded-lg" />
                  ) : (
                    <div className="w-full h-40 rounded-lg bg-slate-200 flex items-center justify-center text-xs text-slate-500">
                      待整改上传
                    </div>
                  )}
                  <p className="text-xs text-slate-700">{detail.solution || '等待责任人或厂区管理员填写整改措施并拍照上传'}</p>
                </div>
              </div>

              {/* Activity Timeline */}
              {detail.activities && detail.activities.length > 0 && (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                  <div className="text-xs font-bold text-slate-600 mb-1">闭环流转记录</div>
                  {detail.activities.map((a) => (
                    <div key={a.id} className="text-[11px] text-slate-600">
                      ● {new Date(a.createdAt).toLocaleString('zh-CN')} · {a.operatorName || '系统'} · {a.note || a.action}
                    </div>
                  ))}
                </div>
              )}

              {/* Actions depending on status */}
              {canRectify && (detail.status === 'PENDING' || detail.status === 'IN_PROGRESS' || detail.status === 'REJECTED') && (
                <div className="space-y-3 pt-2 border-t border-slate-200">
                  <div className="text-xs font-bold text-slate-800">提交整改方案</div>
                  <textarea
                    aria-label="整改措施"
                    rows={3}
                    maxLength={1000}
                    value={solution}
                    onChange={(e) => setSolution(e.target.value)}
                    placeholder="填写整改措施、更换配件或处理结果（必填，至少 2 字）..."
                    className="w-full p-3 rounded-lg border border-slate-300 text-xs outline-none"
                  />
                  <div className="flex flex-wrap items-center gap-3">
                    <label className={`h-10 px-3 rounded-lg border border-slate-300 bg-white text-xs font-medium flex items-center cursor-pointer ${uploading ? 'opacity-60' : ''}`}>
                      {uploading ? '照片上传中...' : fixedPhoto ? '重新上传复拍照片' : '上传整改后复拍照片'}
                      <input type="file" accept="image/*" disabled={uploading} className="hidden" onChange={(e) => { const file = e.target.files?.[0]; if (file) { void handleUpload(file); e.target.value = ''; } }} />
                    </label>
                    {fixedPhoto && <span className="text-xs text-emerald-600">已上传复拍照片 ✓</span>}
                    <button type="button" disabled={submitting || uploading} onClick={submitRectify} className="h-10 px-5 rounded-lg fp-primary-bg text-white text-xs font-semibold cursor-pointer disabled:opacity-60">
                      {submitting ? '提交中...' : '提交整改 · 推送复核'}
                    </button>
                  </div>
                  {fixedPhoto && <img src={fixedPhoto} alt="待提交的复拍照片" className="w-full max-w-xs h-32 object-cover rounded-lg border border-slate-200" />}
                </div>
              )}

              {canAudit && detail.status === 'PENDING_AUDIT' && (
                <div className="space-y-3 pt-2 border-t border-slate-200">
                  <input
                    aria-label="复核意见"
                    maxLength={500}
                    value={auditNote}
                    onChange={(e) => setAuditNote(e.target.value)}
                    placeholder="填写复核意见（驳回时必填）..."
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 text-xs outline-none"
                  />
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => submitAudit(false)}
                      className="h-10 px-5 rounded-lg border border-red-300 text-red-600 bg-white text-xs font-semibold hover:bg-red-50 cursor-pointer disabled:opacity-60"
                    >
                      驳回重改
                    </button>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => submitAudit(true)}
                      className="h-10 px-6 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 cursor-pointer disabled:opacity-60"
                    >
                      审核通过并关闭隐患
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>}
      </div>
      </div>
      {isMobile && reportModal}
      </div>
  );

  if (isMobile) return content;
  return (
    <AppLayout
      title="隐患闭环治理工作台"
      subtitle="现场上报 → 分派整改 → 复核审核 → 归档关闭（支持 SLA 预警）"
    >
      {content}
      {reportModal}
    </AppLayout>
  );
}
