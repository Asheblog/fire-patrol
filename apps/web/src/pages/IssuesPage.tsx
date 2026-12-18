import { useEffect, useState } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { useAuthStore } from '@/stores/auth';
import { api } from '@/lib/api';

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

export function IssuesPage() {
  const { factoryId } = useAuthStore();
  const [status, setStatus] = useState('PENDING');
  const [issues, setIssues] = useState<IssueRow[]>([]);
  const [detail, setDetail] = useState<IssueRow | null>(null);
  const [solution, setSolution] = useState('');
  const [fixedPhoto, setFixedPhoto] = useState('');
  const [auditNote, setAuditNote] = useState('');
  const [msg, setMsg] = useState('');

  const load = () => {
    api
      .get('/api/issues', { params: { status, ...(factoryId ? { factoryId } : {}), pageSize: 50 } })
      .then((r) => {
        const list: IssueRow[] = r.data?.items || [];
        setIssues(list);
        if (list.length > 0) loadDetail(list[0].id);
        else setDetail(null);
      });
  };

  const loadDetail = (id: number) => {
    api.get(`/api/issues/${id}`).then((r) => setDetail(r.data));
  };

  useEffect(() => {
    load();
  }, [status, factoryId]);

  const handleUpload = async (file: File, target: 'fixed' | 'issue') => {
    if (!detail) return;
    const fd = new FormData();
    fd.append('file', file);
    const up = await api.post('/api/uploads/image', fd);
    const url = up.data.url as string;
    if (target === 'fixed') {
      setFixedPhoto(url);
    } else {
      await api
        .post(`/api/issues/${detail.id}/rectify`, { solution: solution || '现场已补传异常照片', fixedImageUrls: [url] })
        .then(() => {
          setMsg('已补充现场照片并提交复核');
          load();
          loadDetail(detail.id);
        });
    }
  };

  const submitRectify = async () => {
    if (!detail) return;
    try {
      await api.post(`/api/issues/${detail.id}/rectify`, {
        solution,
        fixedImageUrls: [fixedPhoto || (detail.issuePhotos?.[0] || '/uploads/demo.jpg')],
      });
      setMsg('整改已提交，等待复核关闭');
      setSolution('');
      setFixedPhoto('');
      load();
      loadDetail(detail.id);
    } catch (err: unknown) {
      const e2 = err as { response?: { data?: { message?: string } } };
      setMsg(e2.response?.data?.message || '提交失败');
    }
  };

  const submitAudit = async (approved: boolean) => {
    if (!detail) return;
    try {
      await api.post(`/api/issues/${detail.id}/audit`, { approved, auditNote });
      setMsg(approved ? '审核通过，隐患已闭环关闭' : '已驳回并退回重改');
      setAuditNote('');
      load();
    } catch (err: unknown) {
      const e2 = err as { response?: { data?: { message?: string } } };
      setMsg(e2.response?.data?.message || '审核失败');
    }
  };

  return (
    <AppLayout
      title="隐患闭环治理工作台"
      subtitle="现场上报 → 分派整改 → 复核审核 → 归档关闭（支持 SLA 预警）"
    >
      {msg && <div className="px-3 py-2 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-700">{msg}</div>}

      {/* Status Tabs */}
      <div className="bg-white rounded-xl border border-slate-200 px-4 flex items-center gap-6 h-12">
        {STATUS_TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setStatus(t.key)}
            className={`h-full text-[13px] border-b-2 transition-colors cursor-pointer ${
              status === t.key ? 'border-blue-600 fp-primary-text font-bold' : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Master-Detail Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-4 bg-white rounded-xl border border-slate-200 p-4 space-y-3">
          <div className="text-sm font-bold text-slate-900">隐患队列 ({issues.length})</div>
          {issues.length === 0 ? (
            <div className="text-xs text-slate-400 py-10 text-center">当前状态下暂无隐患单</div>
          ) : (
            issues.map((iss) => (
              <div
                key={iss.id}
                onClick={() => loadDetail(iss.id)}
                className={`p-3 rounded-xl border cursor-pointer transition-colors ${
                  detail?.id === iss.id ? 'bg-blue-50/60 border-blue-500' : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold text-slate-900">{iss.ticketNo}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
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
              </div>
            ))
          )}
        </div>

        <div className="xl:col-span-8 bg-white rounded-xl border border-slate-200 p-6 space-y-5">
          {!detail ? (
            <div className="text-xs text-slate-400 py-16 text-center">请从左侧选择一条隐患单查看整改闭环详情</div>
          ) : (
            <>
              <div className="border-b border-slate-200 pb-4">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="font-mono text-base font-bold text-slate-900">{detail.ticketNo}</span>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-700">{detail.status}</span>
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
                    <img src={detail.issuePhotos[0]} alt="issue" className="w-full h-40 object-cover rounded-lg" />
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
                    <img src={detail.fixedPhotos[0]} alt="fixed" className="w-full h-40 object-cover rounded-lg" />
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
              {(detail.status === 'PENDING' || detail.status === 'IN_PROGRESS' || detail.status === 'REJECTED') && (
                <div className="space-y-3 pt-2 border-t border-slate-200">
                  <div className="text-xs font-bold text-slate-800">提交整改方案</div>
                  <textarea
                    rows={3}
                    value={solution}
                    onChange={(e) => setSolution(e.target.value)}
                    placeholder="填写整改措施、更换配件或处理结果..."
                    className="w-full p-3 rounded-lg border border-slate-300 text-xs outline-none"
                  />
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-medium flex items-center cursor-pointer">
                      上传整改后照片
                      <input type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && handleUpload(e.target.files[0], 'fixed')} />
                    </label>
                    {fixedPhoto && <span className="text-xs text-emerald-600">已选择整改照片 ✓</span>}
                    <button onClick={submitRectify} className="h-9 px-5 rounded-lg fp-primary-bg text-white text-xs font-semibold cursor-pointer">
                      提交整改 · 推送复核
                    </button>
                  </div>
                </div>
              )}

              {detail.status === 'PENDING_AUDIT' && (
                <div className="space-y-3 pt-2 border-t border-slate-200">
                  <input
                    value={auditNote}
                    onChange={(e) => setAuditNote(e.target.value)}
                    placeholder="填写复核意见（驳回时必填）..."
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 text-xs outline-none"
                  />
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => submitAudit(false)}
                      className="h-10 px-5 rounded-lg border border-red-300 text-red-600 bg-white text-xs font-semibold hover:bg-red-50 cursor-pointer"
                    >
                      驳回重改
                    </button>
                    <button
                      onClick={() => submitAudit(true)}
                      className="h-10 px-6 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 cursor-pointer"
                    >
                      审核通过并关闭隐患
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </AppLayout>
  );
}
