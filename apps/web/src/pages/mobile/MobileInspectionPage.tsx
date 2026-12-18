import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '@/lib/api';
import { withExpectedUserId } from '@/lib/api';
import { getErrorMessage } from '@/lib/errors';
import { buildInspectionPayload, enqueueInspection, newSubmissionId } from '@/lib/inspection';
import { useAuthStore } from '@/stores/auth';

interface TemplateItem {
  id: number;
  itemName: string;
  inputType: string;
  unit?: string;
}

interface EquipmentInfo {
  code: string;
  name: string;
  locationText: string;
  specifications?: string;
  equipmentType?: { name: string; checklistTemplates?: TemplateItem[] };
}

export function MobileInspectionPage() {
  const { code = '' } = useParams();
  const navigate = useNavigate();
  const userId = useAuthStore((s) => s.user?.sub);
  const [equipment, setEquipment] = useState<EquipmentInfo | null>(null);
  const [loadError, setLoadError] = useState('');
  const [results, setResults] = useState<Record<number, { result: 'NORMAL' | 'ABNORMAL'; note: string; numericValue?: string }>>({});
  const [description, setDescription] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [photoError, setPhotoError] = useState('');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const submissionIdRef = useRef(newSubmissionId());
  const queuedRef = useRef(false);

  const load = useCallback(() => {
    let active = true;
    setLoadError('');
    setEquipment(null);
    submissionIdRef.current = newSubmissionId();
    queuedRef.current = false;
    api
      .get(`/api/equipments/by-code/${encodeURIComponent(code)}`)
      .then((r) => {
        if (!active) return;
        setEquipment(r.data);
        const init: Record<number, { result: 'NORMAL' | 'ABNORMAL'; note: string; numericValue?: string }> = {};
        for (const item of Array.isArray(r.data?.equipmentType?.checklistTemplates) ? r.data.equipmentType.checklistTemplates : []) {
          init[item.id] = { result: 'NORMAL', note: '' };
        }
        setResults(init);
      })
      .catch((err: unknown) => {
        if (active) setLoadError(getErrorMessage(err, '加载器材信息失败，请检查网络后重试'));
      });
    return () => { active = false; };
  }, [code]);

  useEffect(() => load(), [load]);

  const handlePhoto = async (file: File) => {
    setUploading(true);
    setPhotoError('');
    const fd = new FormData();
    fd.append('file', file);
    try {
      const r = await api.post('/api/uploads/image', fd);
      if (!r.data?.url) throw new Error('missing url');
      setPhotoUrl(r.data.url);
    } catch (err) {
      setPhotoError(getErrorMessage(err, '照片上传失败，请检查网络后重试'));
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!equipment) return;
    setSubmitting(true);
    setMsg('');
    setError('');
    try {
      const payload = buildInspectionPayload({
        equipment,
        results,
        description,
        photoUrl,
        clientSubmissionId: submissionIdRef.current,
      });

      if (!navigator.onLine) {
        if (!userId) throw new Error('登录状态已失效，请重新登录');
        enqueueInspection(userId, payload);
        queuedRef.current = true;
        setMsg('当前处于离线状态，点检已缓存至本地离线队列；返回工作台并联网后将自动同步');
        return;
      }

      let r;
      try {
        r = await api.post('/api/inspections', payload, withExpectedUserId({}, userId));
      } catch (err) {
        const status = (err as { response?: { status?: number } })?.response?.status;
        if (!status) {
          if (!userId) throw new Error('登录状态已失效，请重新登录');
          enqueueInspection(userId, payload);
          queuedRef.current = true;
          setMsg('网络异常，点检已缓存至本地离线队列；返回工作台并联网后将自动同步');
          return;
        }
        throw err;
      }
      queuedRef.current = false;
      submissionIdRef.current = newSubmissionId();
      setMsg(r.data.overallResult === 'ABNORMAL' ? `已提交并自动生成隐患单 ${r.data.issue?.ticketNo || ''}` : '点检提交成功（正常）');
    } catch (err: unknown) {
      setError(getErrorMessage(err, '提交失败，请重试'));
    } finally {
      setSubmitting(false);
    }
  };

  if (loadError) {
    return (
      <div className="min-h-screen bg-slate-50 max-w-[430px] mx-auto p-6 text-center space-y-4">
        <div className="text-sm text-red-600 font-medium">{loadError}</div>
        <div className="flex justify-center gap-2">
          <button type="button" onClick={load} className="h-11 px-4 rounded-xl border border-slate-300 bg-white text-xs font-semibold cursor-pointer">重试</button>
          <button type="button" onClick={() => navigate('/m/dashboard')} className="h-11 px-4 rounded-xl fp-primary-bg text-white text-xs font-semibold cursor-pointer">
            返回工作台
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] max-w-[430px] mx-auto pb-28">
      <header className="bg-white border-b border-slate-200 h-12 px-4 flex items-center justify-between sticky top-0 z-10">
        <button type="button" onClick={() => (queuedRef.current ? navigate('/m/dashboard') : navigate(-1))} className="min-h-11 text-xs text-slate-600 cursor-pointer">
          ‹ 返回
        </button>
        <span className="text-sm font-bold">执行现场点检</span>
              <span className="w-8" />
      </header>

      {!equipment ? (
        <div role="status" className="p-8 text-center text-xs text-slate-400">加载器材与检查项模板中...</div>
      ) : (
        <form onSubmit={handleSubmit} className="p-4 space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 border-l-4 fp-primary-border">
            <div className="flex items-center gap-2">
              <span className="font-mono text-base font-bold text-red-600">{equipment.code}</span>
              <span className="px-2 py-0.5 rounded-full text-[11px] bg-red-50 text-red-700 font-medium">{equipment.equipmentType?.name}</span>
            </div>
            <div className="text-xs text-slate-600 mt-1.5">{equipment.locationText} · 规格 {equipment.specifications || '-'}</div>
          </div>

          <div className="space-y-3">
            {(equipment.equipmentType?.checklistTemplates || []).map((t, idx) => {
              const cur = results[t.id] || { result: 'NORMAL', note: '' };
              const abnormal = cur.result === 'ABNORMAL';
              return (
                <div key={t.id} className={`bg-white rounded-2xl p-4 border ${abnormal ? 'border-red-400' : 'border-slate-200'}`}>
                  <div className="text-xs font-semibold text-slate-900">
                    {idx + 1}. {t.itemName}
                  </div>
                  {t.inputType === 'NUMBER' && (
                    <input
                      type="number"
                      step="0.01"
                        value={cur.numericValue ?? ''}
                        required
                      onChange={(e) => setResults({ ...results, [t.id]: { ...cur, numericValue: e.target.value } })}
                      placeholder={`输入实测数值 (${t.unit || ''})`}
                      aria-label={`${t.itemName}实测数值`}
                      className="mt-2 w-full h-11 px-3 rounded-lg border border-slate-300 text-xs"
                    />
                  )}
                  <div className="grid grid-cols-2 gap-2 mt-3">
                    <button
                      type="button"
                      onClick={() => setResults({ ...results, [t.id]: { ...cur, result: 'NORMAL' } })}
                      aria-pressed={!abnormal}
                      className={`h-11 rounded-lg text-xs font-semibold cursor-pointer ${
                        !abnormal ? 'bg-emerald-500 text-white' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      ✓ 正常
                    </button>
                    <button
                      type="button"
                      onClick={() => setResults({ ...results, [t.id]: { ...cur, result: 'ABNORMAL' } })}
                      aria-pressed={abnormal}
                      className={`h-11 rounded-lg text-xs font-semibold cursor-pointer ${
                        abnormal ? 'bg-red-600 text-white' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      ! 异常
                    </button>
                  </div>
                  {abnormal && (
                    <input
                      aria-label={`${t.itemName}异常说明`}
                      required
                      value={cur.note}
                      onChange={(e) => setResults({ ...results, [t.id]: { ...cur, note: e.target.value } })}
                      placeholder="请简要说明异常情况（必填）..."
                      className="mt-2 w-full h-11 px-3 rounded-lg border border-red-200 bg-red-50 text-xs"
                    />
                  )}
                </div>
              );
            })}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
            <div className="text-xs font-bold text-slate-800">异常 / 现场描述</div>
            <textarea
              aria-label="异常或现场描述"
              rows={2}
              maxLength={1000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="补充说明（存在异常时必填）"
              className="w-full p-2.5 rounded-lg border border-slate-300 text-xs"
            />
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center justify-between">
            <div>
              <div className="text-xs font-bold text-slate-900">现场凭证照片</div>
              <div className="text-[11px] text-slate-500">{uploading ? '照片上传中...' : photoUrl ? '已上传现场照片 ✓' : photoError ? <span className="text-red-600">{photoError}</span> : '请拍摄器材全貌照（必填，需联网上传）'}</div>
            </div>
            <label className={`min-h-11 px-4 rounded-lg fp-primary-bg text-white text-xs font-medium flex items-center cursor-pointer ${uploading ? 'opacity-60' : ''}`}>
              {photoUrl ? '重拍/更换' : '拍照/上传'}
              <input type="file" accept="image/*" capture="environment" disabled={uploading} className="hidden" onChange={(e) => { const file = e.target.files?.[0]; if (file) { void handlePhoto(file); e.target.value = ''; } }} />
            </label>
          </div>
          {photoUrl && <img src={photoUrl} alt="现场点检照片预览" className="w-full max-h-48 object-cover rounded-2xl border border-slate-200" />}

          {msg && <div role="status" aria-live="polite" className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-800">{msg}</div>}
          {error && <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">{error}</div>}

          <div className="fixed bottom-0 left-0 right-0 max-w-[430px] mx-auto bg-white border-t border-slate-200 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] z-10">
            <button
              type="submit"
              disabled={submitting || uploading}
              className="w-full h-12 rounded-xl fp-primary-bg text-white font-bold text-sm cursor-pointer disabled:opacity-60"
            >
              {submitting ? '提交中...' : uploading ? '照片上传中...' : queuedRef.current ? '重新尝试 / 继续点检' : '提交点检记录'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
