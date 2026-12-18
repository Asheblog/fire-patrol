import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '@/lib/api';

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
  const [equipment, setEquipment] = useState<EquipmentInfo | null>(null);
  const [loadError, setLoadError] = useState('');
  const [results, setResults] = useState<Record<number, { result: 'NORMAL' | 'ABNORMAL'; note: string; numericValue?: string }>>({});
  const [description, setDescription] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    api
      .get(`/api/equipments/by-code/${encodeURIComponent(code)}`)
      .then((r) => {
        setEquipment(r.data);
        const init: Record<number, { result: 'NORMAL' | 'ABNORMAL'; note: string; numericValue?: string }> = {};
        for (const item of r.data?.equipmentType?.checklistTemplates || []) {
          init[item.id] = { result: 'NORMAL', note: '' };
        }
        setResults(init);
      })
      .catch((err: unknown) => {
        const e2 = err as { response?: { data?: { message?: string } } };
        setLoadError(e2.response?.data?.message || '加载器材信息失败');
      });
  }, [code]);

  const handlePhoto = async (file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    const r = await api.post('/api/uploads/image', fd);
    setPhotoUrl(r.data.url);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!equipment) return;
    setSubmitting(true);
    setMsg('');
    try {
      const checklistResults = (equipment.equipmentType?.checklistTemplates || []).map((t) => ({
        templateId: t.id,
        itemName: t.itemName,
        result: results[t.id]?.result || 'NORMAL',
        note: results[t.id]?.note || '',
        numericValue: results[t.id]?.numericValue ? Number(results[t.id].numericValue) : undefined,
        unit: t.unit,
      }));
      const hasAbnormal = checklistResults.some((i) => i.result === 'ABNORMAL');
      const payload = {
        equipmentCode: equipment.code,
        clientSubmissionId: crypto.randomUUID ? crypto.randomUUID() : undefined,
        overallResult: hasAbnormal ? 'ABNORMAL' : 'NORMAL',
        description: description || (hasAbnormal ? '移动端点检发现异常' : ''),
        inspectionImageUrls: [photoUrl || '/uploads/demo.jpg'],
        issueImageUrls: hasAbnormal ? [photoUrl || '/uploads/demo.jpg'] : [],
        checklistResults,
        source: 'H5',
        geoMeta: { channel: 'H5_WEB', capturedAt: new Date().toISOString() },
      };

      if (!navigator.onLine) {
        const queue = JSON.parse(localStorage.getItem('fp_offline_queue') || '[]');
        queue.push(payload);
        localStorage.setItem('fp_offline_queue', JSON.stringify(queue));
        setMsg('当前处于离线状态，点检已缓存至本地离线队列，联网后自动同步');
        return;
      }

      const r = await api.post('/api/inspections', payload);
      setMsg(r.data.overallResult === 'ABNORMAL' ? `已提交并自动生成隐患单 ${r.data.issue?.ticketNo || ''}` : '点检提交成功（正常）');
    } catch (err: unknown) {
      const e2 = err as { response?: { data?: { message?: string } } };
      setMsg(e2.response?.data?.message || '提交失败');
    } finally {
      setSubmitting(false);
    }
  };

  if (loadError) {
    return (
      <div className="min-h-screen bg-slate-50 max-w-[430px] mx-auto p-6 text-center space-y-4">
        <div className="text-sm text-red-600 font-medium">{loadError}</div>
        <button onClick={() => navigate('/m/dashboard')} className="h-10 px-4 rounded-xl fp-primary-bg text-white text-xs">
          返回工作台
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] max-w-[430px] mx-auto pb-28">
      <header className="bg-white border-b border-slate-200 h-12 px-4 flex items-center justify-between sticky top-0 z-10">
        <button onClick={() => navigate(-1)} className="text-xs text-slate-600 cursor-pointer">
          ‹ 返回
        </button>
        <span className="text-sm font-bold">执行现场点检</span>
        <span className="w-8" />
      </header>

      {!equipment ? (
        <div className="p-8 text-center text-xs text-slate-400">加载器材与检查项模板中...</div>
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
                      value={cur.numericValue || ''}
                      onChange={(e) => setResults({ ...results, [t.id]: { ...cur, numericValue: e.target.value } })}
                      placeholder={`输入实测数值 (${t.unit || ''})`}
                      className="mt-2 w-full h-9 px-3 rounded-lg border border-slate-300 text-xs"
                    />
                  )}
                  <div className="grid grid-cols-2 gap-2 mt-3">
                    <button
                      type="button"
                      onClick={() => setResults({ ...results, [t.id]: { ...cur, result: 'NORMAL' } })}
                      className={`h-9 rounded-lg text-xs font-semibold cursor-pointer ${
                        !abnormal ? 'bg-emerald-500 text-white' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      ✓ 正常
                    </button>
                    <button
                      type="button"
                      onClick={() => setResults({ ...results, [t.id]: { ...cur, result: 'ABNORMAL' } })}
                      className={`h-9 rounded-lg text-xs font-semibold cursor-pointer ${
                        abnormal ? 'bg-red-600 text-white' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      ! 异常
                    </button>
                  </div>
                  {abnormal && (
                    <input
                      value={cur.note}
                      onChange={(e) => setResults({ ...results, [t.id]: { ...cur, note: e.target.value } })}
                      placeholder="请简要说明异常情况..."
                      className="mt-2 w-full h-9 px-3 rounded-lg border border-red-200 bg-red-50 text-xs"
                    />
                  )}
                </div>
              );
            })}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
            <div className="text-xs font-bold text-slate-800">异常 / 现场描述</div>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="补充说明（存在异常时必填）"
              className="w-full p-2.5 rounded-lg border border-slate-300 text-xs"
            />
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center justify-between">
            <div>
              <div className="text-xs font-bold text-slate-900">现场凭证照片</div>
              <div className="text-[11px] text-slate-500">{photoUrl ? '已上传现场照片 ✓' : '请拍摄器材全貌照'}</div>
            </div>
            <label className="px-3 py-2 rounded-lg fp-primary-bg text-white text-xs font-medium cursor-pointer">
              拍照/上传
              <input type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => e.target.files?.[0] && handlePhoto(e.target.files[0])} />
            </label>
          </div>

          {msg && <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-800">{msg}</div>}

          <div className="fixed bottom-0 left-0 right-0 max-w-[430px] mx-auto bg-white border-t border-slate-200 p-4">
            <button
              type="submit"
              disabled={submitting}
              className="w-full h-12 rounded-xl fp-primary-bg text-white font-bold text-sm cursor-pointer disabled:opacity-60"
            >
              {submitting ? '提交中...' : '提交点检记录'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
