import React, { useEffect, useState } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { useBranding } from '@/providers/BrandingProvider';
import { api } from '@/lib/api';
import { BRAND_COLOR_PRESETS, type TenantBrandingConfig } from '@fire-patrol/shared';
import { getErrorMessage } from '@/lib/errors';

export function BrandingPage() {
  const { branding, refreshBranding, loading, error: loadError } = useBranding();
  const [form, setForm] = useState<TenantBrandingConfig>(branding);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<string | null>(null);

  useEffect(() => {
    if (!loading) setForm(branding);
  }, [branding, loading]);

  const uploadAsset = async (file: File, field: 'logoDarkUrl' | 'logoLightUrl' | 'faviconUrl' | 'sealImageUrl') => {
    const fd = new FormData();
    fd.append('file', file);
    setUploading(field);
    setError('');
    setMsg('');
    try {
      const r = await api.post('/api/branding/upload', fd);
      if (!r.data?.url) throw new Error('上传接口未返回图片地址');
      setForm((prev) => ({ ...prev, [field]: r.data.url }));
      setMsg('图片已上传，点击「保存并发布全端」立即生效');
    } catch (err) {
      setError(getErrorMessage(err, '图片上传失败，请确认格式为 PNG/JPG/SVG'));
    } finally {
      setUploading(null);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg('');
    setError('');
    try {
      const payload = { ...form, primaryColor: form.primaryColor.trim().toUpperCase() };
      await api.put('/api/branding', payload);
      await refreshBranding();
      setForm(payload);
      setMsg('品牌白标已保存，CSS 变量与 Logo 已全端实时生效！');
    } catch (err) {
      setError(getErrorMessage(err, '保存失败，请重试'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppLayout
      title="品牌白标与企业定制"
      subtitle="企业 Logo · 品牌主题色 · 独立域名 · 标签打印抬头与合规报告章"
      actions={
        <button
          onClick={handleSave}
          disabled={saving}
          className="h-9 px-4 rounded-lg fp-primary-bg text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
        >
          {saving ? '发布中...' : uploading ? '图片上传中...' : '保存并发布全端'}
        </button>
      }
    >
      {loadError && (
        <div role="alert" className="px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-center justify-between gap-3">
          <span>品牌配置加载失败：{loadError}</span>
          <button type="button" onClick={() => refreshBranding().catch(() => undefined)} disabled={loading} className="font-semibold underline cursor-pointer disabled:opacity-50">
            {loading ? '加载中...' : '重试'}
          </button>
        </div>
      )}
      {msg && <div role="status" aria-live="polite" className="px-3 py-2 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-700">{msg}</div>}
      {error && <div role="alert" className="px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">{error}</div>}

      <form onSubmit={handleSave} className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left Config Panel */}
        <div className="xl:col-span-7 bg-white rounded-xl border border-slate-200 p-6 space-y-6">
          <section className="space-y-4">
            <h2 className="text-[15px] font-bold text-slate-900">01 · 企业身份与独立域名</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div>
                <label htmlFor="brandName" className="block font-medium text-slate-600 mb-1">品牌 / 系统名称 *</label>
                <input
                  id="brandName"
                  required
                  maxLength={128}
                  value={form.brandName}
                  onChange={(e) => setForm({ ...form, brandName: e.target.value })}
                  className="w-full h-10 px-3 rounded-lg bg-slate-50 border border-slate-300"
                />
              </div>
              <div>
                <label htmlFor="brandShortName" className="block font-medium text-slate-600 mb-1">企业简称</label>
                <input
                  id="brandShortName"
                  maxLength={64}
                  value={form.brandShortName}
                  onChange={(e) => setForm({ ...form, brandShortName: e.target.value })}
                  className="w-full h-10 px-3 rounded-lg bg-slate-50 border border-slate-300"
                />
              </div>
              <div>
                <label htmlFor="brandSubtitle" className="block font-medium text-slate-600 mb-1">品牌副标题</label>
                <input
                  id="brandSubtitle"
                  maxLength={128}
                  value={form.brandSubtitle}
                  onChange={(e) => setForm({ ...form, brandSubtitle: e.target.value })}
                  placeholder="消防巡检中枢"
                  className="w-full h-10 px-3 rounded-lg bg-slate-50 border border-slate-300"
                />
              </div>
              <div>
                <label htmlFor="customDomain" className="block font-medium text-slate-600 mb-1">独立访问域名 (CNAME)</label>
                <input
                  id="customDomain"
                  maxLength={255}
                  value={form.customDomain}
                  onChange={(e) => setForm({ ...form, customDomain: e.target.value })}
                  placeholder="fire.demo-corp.com"
                  className="w-full h-10 px-3 rounded-lg bg-slate-50 border border-slate-300 font-mono"
                />
              </div>
              <div className="md:col-span-2">
                <label htmlFor="copyrightText" className="block font-medium text-slate-600 mb-1">页脚版权声明</label>
                <input
                  id="copyrightText"
                  maxLength={255}
                  value={form.copyrightText}
                  onChange={(e) => setForm({ ...form, copyrightText: e.target.value })}
                  className="w-full h-10 px-3 rounded-lg bg-slate-50 border border-slate-300"
                />
              </div>
            </div>
          </section>

          <hr className="border-slate-200" />

          {/* Logo Uploads */}
          <section className="space-y-3">
            <h2 className="text-[15px] font-bold text-slate-900">02 · 公司 Logo 与标识上传</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              {[
                { label: '侧边栏深色 Logo', field: 'logoDarkUrl' as const, dark: true },
                { label: '登录/报告主 Logo', field: 'logoLightUrl' as const, dark: false },
                { label: 'Favicon / 标签图标', field: 'faviconUrl' as const, dark: false },
              ].map((item) => (
                <div key={item.field} className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="font-semibold text-slate-700">{item.label}</div>
                  <div className={`h-16 rounded-lg flex items-center justify-center p-2 ${item.dark ? 'bg-[#0F172A]' : 'bg-white border border-slate-200'}`}>
                    {form[item.field] ? (
                      <img src={form[item.field]} alt={item.label} className="max-h-12 object-contain" />
                    ) : (
                      <span className={`text-[11px] ${item.dark ? 'text-slate-300' : 'text-slate-400'}`}>
                        {form.brandShortName || form.brandName}
                      </span>
                    )}
                  </div>
                  <label className="block text-center py-2 rounded-lg bg-blue-50 border border-blue-200 text-blue-700 font-medium cursor-pointer">
                    {uploading === item.field ? '上传中...' : '上传 PNG / SVG'}
                    <input type="file" accept="image/*" disabled={uploading !== null} className="hidden" onChange={(e) => { const file = e.target.files?.[0]; if (file) { void uploadAsset(file, item.field); e.target.value = ''; } }} />
                  </label>
                  {form[item.field] && (
                    <button type="button" onClick={() => setForm((prev) => ({ ...prev, [item.field]: '' }))} className="w-full text-[11px] text-slate-500 hover:text-red-600 cursor-pointer">
                      移除图片
                    </button>
                  )}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="font-semibold text-slate-700">报告电子签章图片（启用 PDF 签章时使用）</div>
                <div className="h-16 rounded-lg bg-white border border-slate-200 flex items-center justify-center p-2">
                  {form.sealImageUrl ? <img src={form.sealImageUrl} alt="报告电子签章" className="max-h-12 object-contain" /> : <span className="text-slate-400">尚未上传签章</span>}
                </div>
                <label className="block text-center py-2 rounded-lg bg-blue-50 border border-blue-200 text-blue-700 font-medium cursor-pointer">
                  {uploading === 'sealImageUrl' ? '上传中...' : '上传签章图片'}
                  <input type="file" accept="image/*" disabled={uploading !== null} className="hidden" onChange={(e) => { const file = e.target.files?.[0]; if (file) { void uploadAsset(file, 'sealImageUrl'); e.target.value = ''; } }} />
                </label>
                {form.sealImageUrl && (
                  <button type="button" onClick={() => setForm((prev) => ({ ...prev, sealImageUrl: '' }))} className="w-full text-[11px] text-slate-500 hover:text-red-600 cursor-pointer">移除签章</button>
                )}
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <label htmlFor="labelFooterText" className="block font-semibold text-slate-700">二维码标签页脚说明</label>
                <textarea id="labelFooterText" rows={3} maxLength={255} value={form.labelFooterText} onChange={(e) => setForm({ ...form, labelFooterText: e.target.value })} className="w-full p-2 rounded-lg bg-white border border-slate-300" />
              </div>
            </div>
          </section>

          <hr className="border-slate-200" />

          {/* Theme Presets */}
          <section className="space-y-3">
            <h2 className="text-[15px] font-bold text-slate-900">03 · 品牌主色（CSS 变量实时热更新）</h2>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {BRAND_COLOR_PRESETS.map((preset) => {
                const selected = form.primaryColor.toUpperCase() === preset.hex;
                return (
                  <button
                    type="button"
                    key={preset.hex}
                    onClick={() => setForm({ ...form, primaryColor: preset.hex })}
                    className={`p-3 rounded-xl border text-left cursor-pointer transition-all ${
                      selected ? 'border-blue-600 bg-blue-50 ring-2 ring-blue-200' : 'border-slate-200 bg-slate-50 hover:bg-white'
                    }`}
                  >
                    <div className="w-5 h-5 rounded-full mb-1.5" style={{ backgroundColor: preset.hex }} />
                    <div className="text-xs font-bold text-slate-800">
                      {preset.name} {selected ? '✓' : ''}
                    </div>
                    <div className="text-[10px] font-mono text-slate-500">{preset.hex}</div>
                  </button>
                );
              })}
            </div>
          </section>

          <hr className="border-slate-200" />

          {/* White-Label Strategy Toggles */}
          <section className="space-y-3">
            <h2 className="text-[15px] font-bold text-slate-900">04 · 白标策略与报告电子章</h2>
            {[
              { key: 'showCompanyLogoOnLabel', label: '二维码 / 小程序码标签打印公司 Logo 与企业抬头' },
              { key: 'enablePdfCoverSeal', label: '迎检合规报告启用企业电子签章' },
              { key: 'hidePoweredBy', label: '隐藏底部“Powered by FirePatrol”技术支持标识（纯白标）' },
              { key: 'enableLoginHeroBanner', label: '登录页与小程序开屏启用自定义企业横幅' },
            ].map((t) => {
              const checked = Boolean(form[t.key as keyof TenantBrandingConfig]);
              return (
                <label key={t.key} className="flex items-center justify-between py-2 px-3 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer text-xs font-medium text-slate-800">
                  <span>{t.label}</span>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => setForm({ ...form, [t.key]: e.target.checked })}
                    className="w-4 h-4 accent-blue-600"
                  />
                </label>
              );
            })}
          </section>
        </div>

        {/* Right Live Multi-End Preview */}
        <div className="xl:col-span-5 bg-white rounded-xl border border-slate-200 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-[15px] font-bold text-slate-900">多端白标实时效果预览</h2>
            <span className="px-2 py-0.5 rounded-full text-[11px] bg-emerald-50 text-emerald-700 font-medium">全端同步</span>
          </div>

          {/* PC Header preview */}
          <div className="p-4 rounded-xl bg-[#0F172A] text-white space-y-2">
            <div className="text-[10px] text-slate-400">PC 后台品牌头预览</div>
            <div className="flex items-center gap-3">
              {form.logoDarkUrl ? (
                <img src={form.logoDarkUrl} alt="dark logo" className="w-9 h-9 object-contain rounded" />
              ) : (
                <div className="w-9 h-9 rounded-lg text-white font-bold flex items-center justify-center" style={{ backgroundColor: form.primaryColor }}>
                  {(form.brandShortName || form.brandName || 'F').slice(0, 1)}
                </div>
              )}
              <div>
                <div className="font-bold text-sm">{form.brandName}</div>
                <div className="text-[11px] text-slate-400">{form.brandSubtitle || form.brandShortName}</div>
              </div>
            </div>
          </div>

          {/* Mini Program preview */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
            <div className="text-[10px] text-slate-500">微信小程序头部预览</div>
            <div className="bg-white rounded-xl border border-slate-200 p-3 flex items-center justify-between">
              <div className="text-xs font-bold text-slate-900">{form.brandShortName || form.brandName} 消防巡检</div>
              <span className="px-3 py-1 rounded-lg text-white text-[11px] font-semibold" style={{ backgroundColor: form.primaryColor }}>
                立即扫码
              </span>
            </div>
          </div>

          {/* Label & PDF Cover preview */}
          <div className="grid grid-cols-2 gap-3">
            <div className="p-3 rounded-xl border border-slate-300 bg-white space-y-2 text-center">
              <div className="text-[10px] font-bold" style={{ color: form.primaryColor }}>
                {form.brandShortName || '示例科技'} · 点检码
              </div>
              <div className="w-20 h-20 mx-auto bg-slate-900 rounded-lg flex items-center justify-center text-white text-[10px]">
                QR 统一码
              </div>
              <div className="font-mono text-xs font-bold">FP-A-0012</div>
              <div className="text-[10px] text-slate-500">70×50mm 标签</div>
            </div>

            <div className="p-3 rounded-xl border border-slate-300 bg-white space-y-1.5 text-left relative overflow-hidden">
              <div className="h-1 w-full rounded" style={{ backgroundColor: form.primaryColor }} />
              <div className="text-[10px] font-bold" style={{ color: form.primaryColor }}>
                {form.brandShortName} · 合规月报
              </div>
              <div className="text-xs font-bold text-slate-900">2026年12月消防器材巡检报告</div>
              <div className="text-[9px] text-slate-500">依据 GB 25201 / GA 95</div>
              {form.enablePdfCoverSeal && (
                form.sealImageUrl ? (
                  <img src={form.sealImageUrl} alt="报告电子签章预览" className="mt-2 w-12 h-12 object-contain rotate-[-12deg]" />
                ) : (
                  <div className="mt-2 w-12 h-12 rounded-full border-2 border-red-600 text-red-600 text-[8px] font-bold flex items-center justify-center rotate-[-12deg]">
                    专用章
                  </div>
                )
              )}
            </div>
          </div>
        </div>
      </form>
    </AppLayout>
  );
}
