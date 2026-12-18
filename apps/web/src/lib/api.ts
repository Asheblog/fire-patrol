import axios from 'axios';
import type { AxiosError, AxiosRequestConfig, InternalAxiosRequestConfig } from 'axios';

export const api = axios.create({
  baseURL: '',
  timeout: 15000,
});

function getStoredTokens(): SessionSnapshot {
  try {
    return JSON.parse(localStorage.getItem('fp_tokens') || '{}') as SessionSnapshot;
  } catch {
    return {};
  }
}

export interface SessionSnapshot {
  accessToken?: string;
  refreshToken?: string;
  userId?: number;
}

export class SessionChangedError extends Error {
  constructor() {
    super('登录账号已发生变化，请重新操作');
    this.name = 'SessionChangedError';
  }
}

type RetryConfig = InternalAxiosRequestConfig & { _retry?: boolean; fpExpectedUserId?: number };

function toAbortSignal(signal: AxiosRequestConfig['signal']): AbortSignal | undefined {
  return signal && typeof signal === 'object' && 'aborted' in signal ? signal as AbortSignal : undefined;
}

export function decodeJwtSubject(token: string | undefined | null): number | null {
  if (!token) return null;
  try {
    const part = token.split('.')[1];
    if (!part) return null;
    const base64 = part.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
    const payload = JSON.parse(atob(padded)) as { sub?: unknown };
    return typeof payload.sub === 'number' && Number.isInteger(payload.sub) ? payload.sub : null;
  } catch {
    return null;
  }
}

export function sessionFingerprint(tokens: Pick<SessionSnapshot, 'accessToken' | 'refreshToken'>): string {
  return `${tokens.accessToken || ''}::${tokens.refreshToken || ''}`;
}

export function expectedUserIdForRequest(config: AxiosRequestConfig): number | undefined {
  return (config as RetryConfig).fpExpectedUserId;
}

export function withExpectedUserId(config: AxiosRequestConfig, userId: number | undefined): RetryConfig | AxiosRequestConfig {
  return userId === undefined ? config : { ...config, fpExpectedUserId: userId };
}

export function assertExpectedSession(stored: SessionSnapshot, expectedUserId: number | undefined) {
  if (expectedUserId === undefined) return stored.accessToken;
  const actualUserId = stored.userId ?? decodeJwtSubject(stored.accessToken);
  if (!stored.accessToken || actualUserId !== expectedUserId) throw new SessionChangedError();
  return stored.accessToken;
}

api.interceptors.request.use((config) => {
  const stored = getStoredTokens();
  const expectedUserId = expectedUserIdForRequest(config);
  const accessToken = assertExpectedSession(stored, expectedUserId);
  if (accessToken) {
    config.headers.Authorization = `Bearer ${accessToken}`;
  }
  return config;
});

let refreshing: { promise: Promise<string | null>; fingerprint: string } | null = null;

export function storeTokensIfSameSession(
  fingerprint: string,
  data: { accessToken: string; refreshToken?: string },
  refreshToken: string,
  read: () => SessionSnapshot = getStoredTokens,
  write: (next: { accessToken: string; refreshToken: string; userId?: number }) => void = (next) => localStorage.setItem('fp_tokens', JSON.stringify(next)),
): boolean {
  const current = read();
  if (sessionFingerprint(current) !== fingerprint) return false;
  write({
    accessToken: data.accessToken,
    refreshToken: data.refreshToken || refreshToken,
    userId: decodeJwtSubject(data.accessToken) ?? current.userId,
  });
  return true;
}

async function tryRefresh(signal: AbortSignal | undefined, expectedFingerprint: string): Promise<string | null> {
  if (signal?.aborted) return null;
  const current = getStoredTokens();
  if (sessionFingerprint(current) !== expectedFingerprint) return null;
  if (refreshing && refreshing.fingerprint === expectedFingerprint) return refreshing.promise;
  let entry: { fingerprint: string; promise: Promise<string | null> } | null = null;
  const promise = (async () => {
    const { refreshToken } = getStoredTokens();
    if (!refreshToken) return null;
    try {
      const res = await axios.post('/api/auth/refresh', { refreshToken }, { signal });
      const data = res.data;
      if (data?.accessToken && storeTokensIfSameSession(expectedFingerprint, data, refreshToken)) {
        return data.accessToken as string;
      }
    } catch {
      // refresh failed
    }
    return null;
  })();
  entry = { fingerprint: expectedFingerprint, promise };
  refreshing = entry;
  try {
    return await promise;
  } finally {
    if (refreshing?.promise === promise) refreshing = null;
  }
}

function isAuthFailure(error: unknown): error is AxiosError {
  return Boolean((error as AxiosError | null)?.response && (error as AxiosError).config);
}

export function isSessionChangedError(error: unknown): boolean {
  return error instanceof SessionChangedError;
}

api.interceptors.response.use(
  (res) => res,
  async (error: unknown): Promise<unknown> => {
    if (!isAuthFailure(error)) return Promise.reject(error);
    const original = error.config as RetryConfig;
    if (error.response?.status === 401 && original && !original._retry && !String(original.url || '').includes('/auth/login')) {
      const signal = toAbortSignal(original.signal);
      if (signal?.aborted) return Promise.reject(error);
      const authHeader = String(original.headers?.Authorization || '');
      const sentToken = authHeader.replace(/^Bearer\s+/i, '');
      const expectedUserId = expectedUserIdForRequest(original);
      const stored = getStoredTokens();
      const storedUserId = stored.userId ?? decodeJwtSubject(stored.accessToken);
      if (expectedUserId !== undefined) {
        if (storedUserId !== expectedUserId || stored.accessToken !== sentToken) return Promise.reject(new SessionChangedError());
        original.fpExpectedUserId = expectedUserId;
      }
      const expectedFingerprint = sessionFingerprint({ accessToken: sentToken, refreshToken: stored.refreshToken });
      // 旧请求重放前确保 access token 就是本次发送的 token（刷新后 token 变了但 owner 相同也允许进入共享刷新流程）。
      const ownerOnlyChanged = stored.accessToken !== sentToken && storedUserId === expectedUserId;
      original._retry = true;
      const newToken = await tryRefresh(signal, ownerOnlyChanged ? sessionFingerprint(stored) : expectedFingerprint);
      if (signal?.aborted) return Promise.reject(error);
      const after = getStoredTokens();
      if (expectedUserId !== undefined) {
        const afterUserId = after.userId ?? decodeJwtSubject(after.accessToken);
        if (afterUserId !== expectedUserId || (newToken && after.accessToken !== newToken)) {
          return Promise.reject(new SessionChangedError());
        }
      }
      if (newToken) {
        original.headers.Authorization = `Bearer ${newToken}`;
        return api(original);
      }
      if (sessionFingerprint(after) !== expectedFingerprint) return Promise.reject(new SessionChangedError());
      localStorage.removeItem('fp_tokens');
      if (!window.location.pathname.startsWith('/login') && !window.location.pathname.startsWith('/report')) {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  },
);
