import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AppLayout } from '@/components/layout/AppLayout';
import { useAuthStore } from '@/stores/auth';
import { useBranding } from '@/providers/BrandingProvider';
import { api } from '@/lib/api';
import { hasPermission } from '@/lib/access';
import { getErrorMessage } from '@/lib/errors';
import { buildEquipmentCreatePayload, defaultEquipmentDates } from '@/lib/equipment';
import { SelectField } from '@/components/ui/SelectField';

interface EquipmentUpdateForm {
  name: string;
  locationText: string;
  specifications: string;
  status: string;
  expiryDate: string;
}

function buildEquipmentUpdatePayload(form: EquipmentUpdateForm, original: EquipmentRow) {
  const name = form.name.trim();
  const locationText = form.locationText.trim();
  if (!name) throw new Error('请填写器材名称');
  if (!locationText) throw new Error('请填写具体位置');
  if (form.expiryDate && !/^\d{4}-\d{2}-\d{2}$/.test(form.expiryDate)) {
    throw new Error('请填写有效的截止日期');
  }
  const productionDate = original.productionDate?.slice(0, 10);
  if (form.expiryDate && productionDate && form.expiryDate < productionDate) {
    throw new Error('有效截止日不能早于生产日期');
  }
  return {
    name,
    locationText,
    specifications: form.specifications.trim(),
    status: form.status,
    ...(form.expiryDate ? { expiryDate: form.expiryDate } : {}),
  };
}

function formatDate(value: string) {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '-' : d.toLocaleDateString('zh-CN');
}

interface EquipmentRow {
  id: number;
  code: string;
  name: string;
  locationText: string;
  specifications?: string;
  status: string;
  expiryDate: string;
  productionDate?: string;
  lastInspectedAt?: string;
  equipmentType?: { id: number; name: string };
  factory?: { id: number; name: string };
}

export function EquipmentsPage() {
  const { factoryId, user } = useAuthStore();
  const { branding } = useBranding();
  const [searchParams, setSearchParams] = useSearchParams();
  const urlQ = searchParams.get('q') || '';
  const canWrite = hasPermission(user, 'equipment:write');
  const [items, setItems] = useState<EquipmentRow[]>([]);
  const [types, setTypes] = useState<Array<{ id: number; name: string }>>([]);
  const [factories, setFactories] = useState<Array<{ id: number; name: string }>>([]);
  const [q, setQ] = useState(urlQ);
  const [statusFilter, setStatusFilter] = useState('');
  const [selected, setSelected] = useState<EquipmentRow | null>(null);
  const [qrMap, setQrMap] = useState<Record<string, { qrContent: string; dataUrl: string }>>({});
  const [showModal, setShowModal] = useState(false);
  const [modalError, setModalError] = useState<{ message: string; field?: 'typeId' | 'factoryId' } | null>(null);
  const [editing, setEditing] = useState<EquipmentRow | null>(null);
  const [editForm, setEditForm] = useState({ name: '', locationText: '', specifications: '', status: 'NORMAL', expiryDate: '' });
  const [editError, setEditError] = useState('');
  const [editSaving, setEditSaving] = useState(false);
  const [importing, setImporting] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const initialDates = defaultEquipmentDates();
  const emptyForm = { code: '', name: '', typeId: '', factoryId: '', locationText: '', specifications: '', ...initialDates };
  const [form, setForm] = useState(emptyForm);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [qrError, setQrError] = useState('');
  const [creating, setCreating] = useState(false);
  const [exporting, setExporting] = useState(false);
  const requestIdRef = useRef(0);

  const load = (queryQ = urlQ) => {
    const reqId = ++requestIdRef.current;
    setLoading(true);
    setError('');
    api
      .get('/api/equipments', {
        params: {
          ...(factoryId ? { factoryId } : {}),
          ...(queryQ.trim() ? { q: queryQ.trim() } : {}),
          ...(statusFilter ? { status: statusFilter } : {}),
          pageSize: 100,
        },
      })
      .then((r) => {
        if (reqId !== requestIdRef.current) return;
        const list: EquipmentRow[] = Array.isArray(r.data?.items) ? r.data.items : [];
        setItems(list);
        setSelected((prev) => (prev ? list.find((e) => e.id === prev.id) ?? list[0] ?? null : list[0] ?? null));
      })
      .catch((err) => { if (reqId === requestIdRef.current) setError(getErrorMessage(err, '器材台账加载失败，请重试')); })
      .finally(() => { if (reqId === requestIdRef.current) setLoading(false); });
  };

  useEffect(() => {
    setQ(urlQ);
  }, [urlQ]);

  useEffect(() => {
    setSelected(null);
    load(urlQ);
  }, [factoryId, statusFilter, urlQ]);

  const applySearch = (nextValue = q) => {
    const next = nextValue.trim();
    if (next === urlQ.trim()) {
      setQ(next);
      load(next);
      return;
    }
    setSearchParams(next ? { q: next } : {}, { replace: true });
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    applySearch();
  };

  const clearSearch = () => {
    setQ('');
    if (urlQ) setSearchParams({}, { replace: true });
    else load('');
  };

  useEffect(() => {
    Promise.all([api.get('/api/equipment-types'), api.get('/api/factories')])
      .then(([t, f]) => {
        setTypes(Array.isArray(t.data) ? t.data : []);
        setFactories(Array.isArray(f.data) ? f.data : []);
      })
      .catch((err) => setError(getErrorMessage(err, '器材类型或厂区加载失败，请刷新重试')));
  }, []);

  useEffect(() => {
    if (!selected) return;
    if (qrMap[selected.code]) return;
    let active = true;
    setQrError('');
    api
      .get(`/api/equipments/${encodeURIComponent(selected.code)}/qrcode`)
      .then((r) => {
        if (!active) return;
        if (!r.data?.dataUrl) throw new Error('二维码接口未返回图片');
        setQrMap((prev) => ({ ...prev, [selected.code]: { qrContent: r.data.qrContent, dataUrl: r.data.dataUrl } }));
      })
      .catch((err) => { if (active) setQrError(getErrorMessage(err, '二维码生成失败，请重试')); });
    return () => { active = false; };
  }, [selected, qrMap]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    setError('');
    setMsg('');
    let payload: ReturnType<typeof buildEquipmentCreatePayload>;
    try {
      payload = buildEquipmentCreatePayload(form);
    } catch (validationErr) {
      const field = !form.typeId ? 'typeId' : !form.factoryId ? 'factoryId' : undefined;
      setModalError({ message: validationErr instanceof Error ? validationErr.message : '请检查填写内容', field });
      if (field) document.getElementById(field === 'typeId' ? 'eq-type' : 'eq-factory')?.focus();
      return;
    }
    setCreating(true);
    try {
      await api.post('/api/equipments', payload);
      setShowModal(false);
      setForm({ ...emptyForm, typeId: payload.typeId ? String(payload.typeId) : '', factoryId: payload.factoryId ? String(payload.factoryId) : '' });
      setMsg('器材新增成功');
      load();
    } catch (err) {
      setModalError({ message: getErrorMessage(err, '新增失败，请重试') });
    } finally {
      setCreating(false);
    }
  };

  const openEdit = (eq: EquipmentRow) => {
    setEditing(eq);
    setEditError('');
    setEditForm({
      name: eq.name,
      locationText: eq.locationText,
      specifications: eq.specifications || '',
      status: eq.status,
      expiryDate: eq.expiryDate ? eq.expiryDate.slice(0, 10) : '',
    });
  };

  const handleEditSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setEditError('');
    let payload: ReturnType<typeof buildEquipmentUpdatePayload>;
    try {
      payload = buildEquipmentUpdatePayload(editForm, editing);
    } catch (validationErr) {
      setEditError(getErrorMessage(validationErr, '请检查填写内容'));
      return;
    }
    setEditSaving(true);
    try {
      await api.put(`/api/equipments/${editing.id}`, payload);
      setMsg(`器材 ${editing.code} 已更新`);
      setEditing(null);
      load();
    } catch (err) {
      setEditError(getErrorMessage(err, '保存失败，请重试'));
    } finally {
      setEditSaving(false);
    }
  };

  const handleDelete = async (eq: EquipmentRow) => {
    if (!window.confirm(`确认删除器材 ${eq.code} (${eq.name}) 吗？如存在关联点检/隐患/任务记录则不能永久删除，可将状态改为「已报废」保留历史记录。`)) return;
    setDeletingId(eq.id);
    setError('');
    setMsg('');
    try {
      await api.delete(`/api/equipments/${eq.id}`);
      setMsg(`器材 ${eq.code} 已删除`);
      if (selected?.id === eq.id) setSelected(null);
      load();
    } catch (err) {
      setError(getErrorMessage(err, '删除失败，请重试'));
    } finally {
      setDeletingId(null);
    }
  };

  const handleImportExcel = async (file: File) => {
    setImporting(true);
    setError('');
    setMsg('');
    try {
      const fd = new FormData();
      fd.append('file', file);
      const r = await api.post('/api/equipments/import/excel', fd);
      const created = r.data?.created ?? 0;
      const errs: string[] = Array.isArray(r.data?.errors) ? r.data.errors : [];
      setMsg(`Excel 导入完成：成功处理 ${created} 条${errs.length ? `，跳过 ${errs.length} 条（${errs.slice(0, 2).join('；')}）` : ''}`);
      load();
    } catch (err) {
      setError(getErrorMessage(err, 'Excel 导入失败，请检查模板格式（第1列编号、第2列名称、第3列"厂区名 · 位置"、第4列规格）'));
    } finally {
      setImporting(false);
    }
  };

  const exportExcel = async () => {
    setExporting(true);
    setError('');
    setMsg('');
    try {
      const res = await api.get('/api/equipments/export/excel', { params: factoryId ? { factoryId } : {}, responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'fire-patrol-equipments.xlsx';
      a.click();
      URL.revokeObjectURL(url);
      setMsg('器材台账 Excel 已导出');
    } catch (err) {
      const data = (err as { response?: { data?: unknown } })?.response?.data;
      if (data instanceof Blob) {
        try {
          const parsed = JSON.parse(await data.text()) as { message?: string };
          setError(parsed.message || '导出失败，请稍后重试');
        } catch {
          setError('导出失败，请稍后重试');
        }
      } else {
        setError(getErrorMessage(err, '导出失败，请稍后重试'));
      }
    } finally {
      setExporting(false);
    }
  };

  const printLabel = () => {
    if (!selected) return;
    window.print();
  };

  const activeQr = selected ? qrMap[selected.code] : undefined;
  const unifiedUrl = `${window.location.origin}/q/${selected?.code || 'FP-A-0012'}`;

  return (
    <AppLayout
      title="器材台账与统一二维码"
      subtitle="器材管理 / 全生命周期台账、批量标签打印与一码通扫"
      actions={
        <>
          {canWrite && (
            <label className={`h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center cursor-pointer ${importing ? 'opacity-60' : ''}`}>
              {importing ? '导入中...' : 'Excel 导入'}
              <input
                type="file"
                accept=".xlsx"
                disabled={importing}
                className="hidden"
                onChange={(e) => { const file = e.target.files?.[0]; if (file) { void handleImportExcel(file); e.target.value = ''; } }}
              />
            </label>
          )}
          <button disabled={exporting} onClick={exportExcel} className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-60">
            {exporting ? '导出中...' : 'Excel 导出'}
          </button>
          {canWrite && <button
            onClick={() => { setModalError(null); setShowModal(true); }}
            className="h-9 px-3 rounded-lg fp-primary-bg text-white text-xs font-medium hover:opacity-95 cursor-pointer"
          >
            + 新增器材
          </button>}
        </>
      }
    >
      {msg && <div role="status" aria-live="polite" className="px-3 py-2 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-700 no-print">{msg}</div>}
      {error && <div role="alert" className="px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 no-print">{error}</div>}

      {/* Filter Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-3 flex flex-wrap items-center gap-2 no-print">
        <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
          <input
            aria-label="搜索器材"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="搜索编号、名称或位置..."
            className="h-9 w-56 px-3 rounded-lg border border-slate-200 bg-slate-50 text-xs"
          />
          <button type="submit" className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
            搜索
          </button>
          {(q || urlQ) && (
            <button type="button" onClick={clearSearch} className="h-9 px-3 rounded-lg text-xs text-slate-500 hover:text-slate-800 cursor-pointer">
              清空
            </button>
          )}
        </form>
        <SelectField
          variant="subtle"
          ariaLabel="按状态筛选器材"
          className="min-w-[116px]"
          value={statusFilter}
          onChange={setStatusFilter}
          options={[
            { value: '', label: '全部状态' },
            { value: 'NORMAL', label: '正常' },
            { value: 'ABNORMAL', label: '异常' },
            { value: 'NEAR_EXPIRY', label: '临期' },
            { value: 'EXPIRED', label: '已到期' },
            { value: 'SCRAPPED', label: '已报废' },
          ]}
        />
        <button type="button" onClick={() => applySearch()} disabled={loading} className="h-9 px-3 rounded-lg fp-primary-bg text-white text-xs font-medium cursor-pointer disabled:opacity-60">
          查询
        </button>
        <span className="ml-auto text-xs text-slate-500">共 {items.length} 台器材</span>
      </div>

      {/* Split Table + Unified QR Drawer */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-8 bg-white rounded-xl border border-slate-200 overflow-hidden no-print">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50 text-slate-500 border-b border-slate-200">
                  <th className="py-3 px-3 text-left">器材编号 / 名称</th>
                  <th className="py-3 px-3 text-left">类型</th>
                  <th className="py-3 px-3 text-left">厂区 / 位置</th>
                  <th className="py-3 px-3 text-left">状态</th>
                  <th className="py-3 px-3 text-left">有效期</th>
                  {canWrite && <th className="py-3 px-3 text-left">操作</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr><td colSpan={canWrite ? 6 : 5} className="py-10 text-center text-slate-400">正在加载器材台账...</td></tr>
                ) : items.length === 0 ? (
                  <tr><td colSpan={canWrite ? 6 : 5} className="py-10 text-center text-slate-400">暂无符合条件的器材</td></tr>
                ) : items.map((eq) => {
                  const isSel = selected?.id === eq.id;
                  return (
                    <tr
                      key={eq.id}
                      onClick={() => { setSelected(eq); setError(''); setMsg(''); }}
                      className={`cursor-pointer ${isSel ? 'bg-blue-50/70' : 'hover:bg-slate-50'}`}
                    >
                      <td className="py-3 px-3">
                        <div className="font-mono font-bold text-slate-900 whitespace-nowrap">{eq.code}</div>
                        <div className="text-[11px] text-slate-500">{eq.name}</div>
                      </td>
                      <td className="py-3 px-3 text-slate-700 whitespace-nowrap">{eq.equipmentType?.name || '-'}</td>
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
                          {eq.status === 'NORMAL' ? '正常' : eq.status === 'ABNORMAL' ? '异常' : eq.status === 'NEAR_EXPIRY' ? '临期' : eq.status === 'EXPIRED' ? '已到期' : '报废'}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-slate-600 whitespace-nowrap">{formatDate(eq.expiryDate)}</td>
                      {canWrite && (
                        <td className="py-3 px-3 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <button type="button" onClick={(e) => { e.stopPropagation(); openEdit(eq); }} className="fp-primary-text font-medium hover:underline cursor-pointer">
                              编辑
                            </button>
                            <button type="button" disabled={deletingId === eq.id} onClick={(e) => { e.stopPropagation(); void handleDelete(eq); }} className="text-red-600 font-medium hover:underline cursor-pointer disabled:opacity-50">
                              {deletingId === eq.id ? '删除中...' : '删除'}
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right Unified QR Drawer (also print-ready 70x50mm label) */}
        <div className="xl:col-span-4 bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-[15px] font-bold text-slate-900">统一码标签预览 · 一码通扫</h2>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-blue-50 text-blue-700">70×50mm</span>
          </div>

          {selected ? (
            <>
              <div className="border-2 border-red-600 rounded-xl p-4 bg-white space-y-3">
                <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
                  <div className="flex items-center gap-2">
                    {branding.showCompanyLogoOnLabel && branding.logoLightUrl ? (
                      <img src={branding.logoLightUrl} alt="logo" className="w-7 h-7 object-contain" />
                    ) : (
                      <div className="w-7 h-7 rounded fp-primary-bg text-white text-xs font-bold flex items-center justify-center">
                        {branding.brandShortName?.slice(0, 1) || '示'}
                      </div>
                    )}
                    <div>
                      <div className="text-xs font-bold text-slate-900">{branding.brandShortName || branding.brandName}</div>
                      <div className="text-[10px] fp-primary-text font-semibold">消防器材点检码</div>
                    </div>
                  </div>
                  <span className="text-[10px] text-slate-400">FirePatrol</span>
                </div>

                <div className="flex items-center gap-4">
                  <div className="w-28 h-28 bg-slate-900 rounded-lg p-1.5 flex items-center justify-center shrink-0">
                    {activeQr ? (
                      <img src={activeQr.dataUrl} alt={selected.code} className="w-full h-full rounded object-contain bg-white" />
                    ) : qrError ? (
                      <span className="text-[10px] text-amber-200 text-center px-1">二维码生成失败，请切换器材或稍后重试</span>
                    ) : (
                      <span className="text-[10px] text-white">生成二维码...</span>
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="font-mono text-base font-bold text-slate-900">{selected.code}</div>
                    <div className="text-xs font-medium text-slate-700 mt-1">{selected.equipmentType?.name || selected.name}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{selected.specifications || '标准规格'}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{selected.locationText}</div>
                  </div>
                </div>

                <div className="text-[10px] text-slate-500 pt-2 border-t border-slate-100">
                  {branding.labelFooterText || '微信扫码直达小程序点检 · 浏览器扫码打开 H5 点检'}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                <div className="text-[11px] text-slate-500 font-medium">统一入口链接</div>
                <div className="font-mono text-[11px] text-blue-700 break-all">{unifiedUrl}</div>
                <div className="text-[10px] text-slate-400">兼容微信「扫普通链接二维码打开小程序」与浏览器 302 跳转 H5</div>
              </div>

              <div className="flex gap-2 no-print">
                {activeQr ? (
                  <a
                    href={activeQr.dataUrl}
                    download={`${selected.code}-qrcode.png`}
                    className="flex-1 h-10 rounded-lg fp-primary-bg text-white text-xs font-semibold flex items-center justify-center"
                  >
                    下载高清二维码 PNG
                  </a>
                ) : (
                  <button type="button" disabled className="flex-1 h-10 rounded-lg fp-primary-bg text-white text-xs font-semibold flex items-center justify-center opacity-60">
                    {qrError ? '二维码暂不可用' : '二维码生成中...'}
                  </button>
                )}
                <button
                  onClick={printLabel}
                  className="h-10 px-4 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  打印标签
                </button>
              </div>
            </>
          ) : (
            <div className="text-xs text-slate-400 py-12 text-center">请在左侧选择一台器材预览统一码标签</div>
          )}
        </div>
      </div>

      {/* Add Equipment Modal */}
      {showModal && canWrite && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-lg p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">新增消防器材</h3>
              <button onClick={() => setShowModal(false)} className="text-slate-400 text-sm cursor-pointer">
                关闭
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="eq-code" className="block text-slate-600 mb-1">器材编号 *</label>
                  <input id="eq-code" required maxLength={64} value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="FP-A-0013" className="w-full h-9 px-3 rounded-lg border border-slate-200" />
                </div>
                <div>
                  <label htmlFor="eq-name" className="block text-slate-600 mb-1">名称 *</label>
                  <input id="eq-name" required maxLength={128} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="手提式干粉灭火器" className="w-full h-9 px-3 rounded-lg border border-slate-200" />
                </div>
                <div>
                  <label htmlFor="eq-type" className="block text-slate-600 mb-1">器材类型 *</label>
                  <SelectField
                    id="eq-type"
                    required
                    invalid={modalError?.field === 'typeId'}
                    describedBy={modalError?.field === 'typeId' ? 'eq-create-error' : undefined}
                    placeholder="请选择器材类型"
                    value={form.typeId}
                    onChange={(typeId) => {
                      setForm({ ...form, typeId });
                      if (modalError?.field === 'typeId') setModalError(null);
                    }}
                    options={types.map((t) => ({ value: String(t.id), label: t.name }))}
                  />
                </div>
                <div>
                  <label htmlFor="eq-factory" className="block text-slate-600 mb-1">所属厂区 *</label>
                  <SelectField
                    id="eq-factory"
                    required
                    invalid={modalError?.field === 'factoryId'}
                    describedBy={modalError?.field === 'factoryId' ? 'eq-create-error' : undefined}
                    placeholder="请选择所属厂区"
                    value={form.factoryId}
                    onChange={(factoryId) => {
                      setForm({ ...form, factoryId });
                      if (modalError?.field === 'factoryId') setModalError(null);
                    }}
                    options={factories.map((f) => ({ value: String(f.id), label: f.name }))}
                  />
                </div>
                <div>
                  <label htmlFor="eq-location" className="block text-slate-600 mb-1">具体位置 *</label>
                  <input id="eq-location" required maxLength={255} value={form.locationText} onChange={(e) => setForm({ ...form, locationText: e.target.value })} placeholder="A厂区 · 1号车间东门" className="w-full h-9 px-3 rounded-lg border border-slate-200" />
                </div>
                <div>
                  <label htmlFor="eq-spec" className="block text-slate-600 mb-1">规格型号</label>
                  <input id="eq-spec" maxLength={128} value={form.specifications} onChange={(e) => setForm({ ...form, specifications: e.target.value })} placeholder="MFZ/ABC4" className="w-full h-9 px-3 rounded-lg border border-slate-200" />
                </div>
                <div>
                  <label htmlFor="eq-production" className="block text-slate-600 mb-1">生产日期 *</label>
                  <input id="eq-production" type="date" required value={form.productionDate} onChange={(e) => setForm({ ...form, productionDate: e.target.value })} className="w-full h-9 px-3 rounded-lg border border-slate-200" />
                </div>
                <div>
                  <label htmlFor="eq-expiry" className="block text-slate-600 mb-1">有效截止日 *</label>
                  <input id="eq-expiry" type="date" required value={form.expiryDate} onChange={(e) => setForm({ ...form, expiryDate: e.target.value })} className="w-full h-9 px-3 rounded-lg border border-slate-200" />
                </div>
              </div>
              {modalError && <div id="eq-create-error" role="alert" className="px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-red-700">{modalError.message}</div>}
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowModal(false)} className="h-9 px-4 rounded-lg border border-slate-300 text-slate-600 cursor-pointer">
                  取消
                </button>
                <button type="submit" disabled={creating} className="h-9 px-5 rounded-lg fp-primary-bg text-white font-medium cursor-pointer disabled:opacity-60">
                  {creating ? '保存中...' : '保存器材'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Equipment Modal */}
      {editing && canWrite && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={() => setEditing(null)}>
          <div className="bg-white rounded-2xl w-full max-w-md p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">编辑器材 · {editing.code}</h3>
              <button type="button" onClick={() => setEditing(null)} className="text-slate-400 text-xs cursor-pointer">
                关闭
              </button>
            </div>
            <form onSubmit={handleEditSave} className="space-y-3 text-xs">
              <div>
                <label htmlFor="edit-eq-name" className="block text-slate-600 mb-1">名称 *</label>
                <input id="edit-eq-name" required maxLength={128} value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} className="w-full h-9 px-3 rounded-lg border border-slate-200" />
              </div>
              <div>
                <label htmlFor="edit-eq-location" className="block text-slate-600 mb-1">具体位置 *</label>
                <input id="edit-eq-location" required maxLength={255} value={editForm.locationText} onChange={(e) => setEditForm({ ...editForm, locationText: e.target.value })} className="w-full h-9 px-3 rounded-lg border border-slate-200" />
              </div>
              <div>
                <label htmlFor="edit-eq-spec" className="block text-slate-600 mb-1">规格型号</label>
                <input id="edit-eq-spec" maxLength={128} value={editForm.specifications} onChange={(e) => setEditForm({ ...editForm, specifications: e.target.value })} className="w-full h-9 px-3 rounded-lg border border-slate-200" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="edit-eq-status" className="block text-slate-600 mb-1">状态</label>
                  <SelectField
                    id="edit-eq-status"
                    value={editForm.status}
                    onChange={(status) => setEditForm({ ...editForm, status })}
                    options={[
                      { value: 'NORMAL', label: '正常' },
                      { value: 'ABNORMAL', label: '异常' },
                      { value: 'NEAR_EXPIRY', label: '临期' },
                      { value: 'EXPIRED', label: '已到期' },
                      { value: 'SCRAPPED', label: '已报废' },
                    ]}
                  />
                </div>
                <div>
                  <label htmlFor="edit-eq-expiry" className="block text-slate-600 mb-1">有效截止日</label>
                  <input id="edit-eq-expiry" type="date" value={editForm.expiryDate} onChange={(e) => setEditForm({ ...editForm, expiryDate: e.target.value })} className="w-full h-9 px-3 rounded-lg border border-slate-200" />
                </div>
              </div>
              {editError && <div role="alert" className="px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-red-700">{editError}</div>}
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditing(null)} className="h-9 px-4 rounded-lg border border-slate-300 text-slate-600 cursor-pointer">取消</button>
                <button type="submit" disabled={editSaving} className="h-9 px-5 rounded-lg fp-primary-bg text-white font-medium cursor-pointer disabled:opacity-60">
                  {editSaving ? '保存中...' : '保存修改'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
