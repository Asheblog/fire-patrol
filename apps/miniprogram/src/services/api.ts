import Taro from '@tarojs/taro';
import { DEFAULT_BRANDING, type TenantBrandingConfig } from '@fire-patrol/shared';
import { ApiError, parseApiError } from './inspection-core';

export const API_BASE = (process.env.TARO_APP_API_BASE || 'https://fire.example.com').replace(/\/+$/, '');

export interface AuthUser {
  sub: number;
  username: string;
  fullName: string;
  role: string;
}

interface StoredTokens {
  accessToken?: string;
  refreshToken?: string;
  userId?: number;
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  user?: AuthUser;
}

export function getTokens(): StoredTokens {
  const raw = Taro.getStorageSync('fp_tokens');
  if (raw && typeof raw === 'object') return raw as StoredTokens;
  if (typeof raw === 'string' && raw.trim()) {
    try {
      return JSON.parse(raw) as StoredTokens;
    } catch {
      return {};
    }
  }
  return {};
}

export function setTokens(tokens: TokenPair): void {
  const stored: StoredTokens = {
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    ...(tokens.user?.sub ? { userId: tokens.user.sub } : {}),
  };
  Taro.setStorageSync('fp_tokens', stored);
}

export function clearTokens(): void {
  Taro.removeStorageSync('fp_tokens');
}

function decodeBase64Url(input: string): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const clean = input.replace(/-/g, '+').replace(/_/g, '/');
  let output = '';
  let buffer = 0;
  let bits = 0;
  for (const ch of clean) {
    const value = alphabet.indexOf(ch);
    if (value < 0) continue;
    buffer = (buffer << 6) | value;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      output += String.fromCharCode((buffer >> bits) & 0xff);
    }
  }
  return output;
}

export function getOwnerId(): number {
  const stored = getTokens();
  if (typeof stored.userId === 'number' && stored.userId > 0) return stored.userId;
  const token = stored.accessToken || '';
  const payload = token.split('.')[1];
  if (payload) {
    try {
      const parsed = JSON.parse(decodeBase64Url(payload)) as { sub?: number };
      if (typeof parsed.sub === 'number' && parsed.sub > 0) return parsed.sub;
    } catch {
      // 无效令牌交给未登录流程处理
    }
  }
  throw new ApiError('登录已过期，请重新登录', 401);
}

let refreshing: Promise<string | null> | null = null;
let redirectingToLogin = false;

async function refreshAccessToken(): Promise<string | null> {
  if (refreshing) return refreshing;
  refreshing = (async () => {
    const { refreshToken } = getTokens();
    if (!refreshToken) return null;
    try {
      const data = await request<TokenPair>('/api/auth/refresh', {
        method: 'POST',
        data: { refreshToken },
        auth: false,
      });
      if (!data?.accessToken) return null;
      setTokens({ accessToken: data.accessToken, refreshToken: data.refreshToken || refreshToken, user: data.user });
      return data.accessToken;
    } catch {
      return null;
    }
  })();
  try {
    return await refreshing;
  } finally {
    refreshing = null;
  }
}

function redirectToLogin(): void {
  if (redirectingToLogin) return;
  redirectingToLogin = true;
  clearTokens();
  void Taro.reLaunch({ url: '/pages/login/index' }).finally(() => {
    redirectingToLogin = false;
  });
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  data?: Record<string, unknown>;
  auth?: boolean;
  retried?: boolean;
}

export async function request<T = unknown>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', data, auth = true, retried = false } = options;
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (auth) {
    const { accessToken } = getTokens();
    if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  }

  let res: { statusCode: number; data: unknown };
  try {
    res = await Taro.request({ url: `${API_BASE}${path}`, method, data, header: headers, timeout: 15000 });
  } catch (err) {
    const fromResponse = err as { statusCode?: number; data?: unknown; errMsg?: string } | null;
    if (typeof fromResponse?.statusCode !== 'number' || !fromResponse.errMsg) {
      throw new ApiError('网络连接失败，请检查网络后重试', 0);
    }
    res = { statusCode: fromResponse.statusCode, data: fromResponse.data };
  }

  if (res.statusCode === 401 && auth) {
    if (!retried) {
      const nextToken = await refreshAccessToken();
      if (nextToken) return request<T>(path, { ...options, retried: true });
    }
    redirectToLogin();
    throw parseApiError(401, res.data);
  }
  if (res.statusCode < 200 || res.statusCode >= 300) {
    throw parseApiError(res.statusCode, res.data);
  }
  return res.data as T;
}

function parseUploadBody(data: unknown): unknown {
  if (typeof data !== 'string') return data;
  try {
    return JSON.parse(data);
  } catch {
    return { message: data };
  }
}

export async function uploadImage(filePath: string, retried = false): Promise<string> {
  const headers: Record<string, string> = {};
  const { accessToken } = getTokens();
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  let res: { statusCode: number; data: unknown };
  try {
    res = await Taro.uploadFile({
      url: `${API_BASE}/api/uploads/image`,
      filePath,
      name: 'file',
      header: headers,
      timeout: 30000,
    });
  } catch {
    throw new ApiError('照片上传失败，请检查网络后重试', 0);
  }
  const body = parseUploadBody(res.data);
  if (res.statusCode === 401 && !retried) {
    const nextToken = await refreshAccessToken();
    if (nextToken) return uploadImage(filePath, true);
    redirectToLogin();
    throw parseApiError(401, body);
  }
  if (res.statusCode < 200 || res.statusCode >= 300) {
    throw parseApiError(res.statusCode, body);
  }
  const url = (body as { url?: unknown } | null)?.url;
  if (typeof url !== 'string' || !url) throw new ApiError('上传接口未返回图片地址', res.statusCode);
  return url;
}

export async function fetchBranding(): Promise<TenantBrandingConfig> {
  try {
    const data = await request<Partial<TenantBrandingConfig>>('/api/public/branding', { auth: false });
    return { ...DEFAULT_BRANDING, ...data };
  } catch {
    return DEFAULT_BRANDING;
  }
}

export interface PublicConfig {
  publicBaseUrl: string;
  wechatMiniProgramEnabled: boolean;
  wechatSubscribeTemplateId: string;
}

export async function fetchPublicConfig(): Promise<PublicConfig | null> {
  try {
    return await request<PublicConfig>('/api/public/config', { auth: false });
  } catch {
    return null;
  }
}
