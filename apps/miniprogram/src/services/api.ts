import Taro from '@tarojs/taro';
import { DEFAULT_BRANDING, type TenantBrandingConfig } from '@fire-patrol/shared';

export const API_BASE = process.env.TARO_APP_API_BASE || 'https://fire.example.com';

export function getTokens(): { accessToken?: string; refreshToken?: string } {
  return Taro.getStorageSync('fp_tokens') || {};
}

export function setTokens(tokens: { accessToken: string; refreshToken: string }): void {
  Taro.setStorageSync('fp_tokens', tokens);
}

export function clearTokens(): void {
  Taro.removeStorageSync('fp_tokens');
}

export async function request<T = unknown>(
  path: string,
  options: { method?: 'GET' | 'POST' | 'PUT' | 'DELETE'; data?: Record<string, unknown>; auth?: boolean } = {},
): Promise<T> {
  const { method = 'GET', data, auth = true } = options;
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (auth) {
    const { accessToken } = getTokens();
    if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  }
  const res = await Taro.request({
    url: `${API_BASE}${path}`,
    method,
    data,
    header: headers,
    timeout: 15000,
  });
  if (res.statusCode === 401 && auth) {
    clearTokens();
    Taro.reLaunch({ url: '/pages/login/index' });
  }
  if (res.statusCode >= 400) {
    const msg = (res.data as { message?: string })?.message || `请求失败 (${res.statusCode})`;
    throw new Error(msg);
  }
  return res.data as T;
}

export async function fetchBranding(): Promise<TenantBrandingConfig> {
  try {
    const data = await request<Partial<TenantBrandingConfig>>('/api/public/branding', { auth: false });
    return { ...DEFAULT_BRANDING, ...data };
  } catch {
    return DEFAULT_BRANDING;
  }
}
