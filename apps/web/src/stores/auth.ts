import { create } from 'zustand';
import { api, decodeJwtSubject } from '@/lib/api';

export interface AuthUser {
  sub: number;
  username: string;
  fullName: string;
  role: 'SUPER_ADMIN' | 'FACTORY_ADMIN' | 'INSPECTOR' | 'RECTIFIER' | 'AUDITOR';
  factoryIds: number[];
  defaultFactoryId?: number | null;
  permissions?: string[];
}

interface AuthState {
  token: string | null;
  user: AuthUser | null;
  factoryId: number | null;
  loading: boolean;
  error: string | null;
  setFactoryId: (id: number | null) => void;
  login: (username: string, password: string) => Promise<void>;
  fetchMe: () => Promise<void>;
  logout: () => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  token: (() => {
    try {
      return JSON.parse(localStorage.getItem('fp_tokens') || '{}').accessToken || null;
    } catch {
      return null;
    }
  })(),
  user: null,
  factoryId: null,
  loading: false,
  error: null,
  setFactoryId: (id) => set({ factoryId: id }),
  login: async (username, password) => {
    const res = await api.post('/api/auth/login', { username, password });
    const { accessToken, refreshToken, user } = res.data;
    localStorage.setItem('fp_tokens', JSON.stringify({ accessToken, refreshToken, userId: user?.sub ?? decodeJwtSubject(accessToken) }));
    set({ token: accessToken, user, factoryId: null, error: null });
  },
  fetchMe: async () => {
    const currentToken = get().token;
    if (!currentToken) return;
    set({ loading: true, error: null });
    try {
      const res = await api.get('/api/auth/me');
      if (get().token !== currentToken) return;
      set({ user: res.data, loading: false, error: null });
    } catch (err: unknown) {
      if (get().token !== currentToken) return;
      const message = (err as { response?: { data?: { message?: unknown } } })?.response?.data?.message;
      set({ loading: false, error: typeof message === 'string' ? message : '用户信息加载失败，请重试' });
    }
  },
  logout: () => {
    const raw = localStorage.getItem('fp_tokens');
    if (raw) {
      try {
        const { refreshToken } = JSON.parse(raw);
        if (refreshToken && navigator.sendBeacon) {
          navigator.sendBeacon('/api/auth/logout', new Blob([JSON.stringify({ refreshToken })], { type: 'application/json' }));
        }
      } catch {
        // ignore
      }
    }
    localStorage.removeItem('fp_tokens');
    set({ token: null, user: null, factoryId: null, error: null, loading: false });
  },
}));
