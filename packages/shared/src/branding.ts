export interface BrandColorPreset {
  hex: string;
  name: string;
  description: string;
}

export interface TenantBrandingConfig {
  brandName: string;
  brandSubtitle: string;
  brandShortName: string;
  customDomain: string;
  copyrightText: string;
  logoDarkUrl: string;
  logoLightUrl: string;
  faviconUrl: string;
  primaryColor: string;
  sealImageUrl: string;
  labelFooterText: string;
  showCompanyLogoOnLabel: boolean;
  enablePdfCoverSeal: boolean;
  hidePoweredBy: boolean;
  enableLoginHeroBanner: boolean;
  supportHotline: string;
}

export const BRAND_COLOR_PRESETS: BrandColorPreset[] = [
  { hex: '#2563EB', name: '工业蓝', description: '默认推荐 · 专业可靠' },
  { hex: '#DC2626', name: '消防红', description: '应急救援 · 高辨识' },
  { hex: '#0D9488', name: '安全青', description: 'EHS 环保 · 清爽工业' },
  { hex: '#1E293B', name: '商务黑', description: '沉稳简约 · 集团风范' },
  { hex: '#7C3AED', name: '科技紫', description: '智慧园区 · 数字化' },
];

export const DEFAULT_BRANDING: TenantBrandingConfig = {
  brandName: 'FirePatrol',
  brandSubtitle: '消防巡检中枢',
  brandShortName: '示例科技',
  customDomain: '',
  copyrightText: '© FirePatrol 消防安全管理平台',
  logoDarkUrl: '',
  logoLightUrl: '',
  faviconUrl: '',
  primaryColor: '#2563EB',
  sealImageUrl: '',
  labelFooterText: '微信扫码直达小程序点检 · 浏览器扫码打开 H5 点检',
  showCompanyLogoOnLabel: true,
  enablePdfCoverSeal: true,
  hidePoweredBy: false,
  enableLoginHeroBanner: false,
  supportHotline: '',
};

export function isValidHexColor(color: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(color.trim());
}

export function normalizeHexColor(color: string, fallback = '#2563EB'): string {
  if (!color) return fallback;
  let c = color.trim();
  if (!c.startsWith('#')) c = '#' + c;
  if (/^#[0-9a-fA-F]{3}$/.test(c)) {
    c = '#' + c[1] + c[1] + c[2] + c[2] + c[3] + c[3];
  }
  return isValidHexColor(c) ? c.toUpperCase() : fallback;
}
