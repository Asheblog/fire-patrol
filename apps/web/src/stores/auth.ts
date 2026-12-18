import { create } from 'zustand';
import { api } from '@/lib/api';

export interface AuthUser {
  sub: number;
  username: string;
  fullName: string;
  role: 'SUPER_ADMIN' | 'FACTORY_ADMIN' | 'INSPECTOR' | 'RECTIFIER' | 'AUDITOR';
  factoryIds: number[];
  defaultFactoryId?: number | null;
}

interface AuthState {
  token: string | null;
  user: AuthUser | null;
  factoryId: number | null;
  loading: boolean;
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
  setFactoryId: (id) => set({ factoryId: id }),
  login: async (username, password) => {
    const res = await api.post('/api/auth/login', { username, password });
    const { accessToken, refreshToken, user } = res.data;
    localStorage.setItem('fp_tokens', JSON.stringify({ accessToken, refreshToken }));
    set({ token: accessToken, user, factoryId: null });
  },
  fetchMe: async () => {
    if (!get().token) return;
    set({ loading: true });
    try {
      const res = await api.get('/api/auth/me');
      set({ user: res.data, loading: false });
    } catch {
      set({ loading: false });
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
    set({ token: null, user: null, factoryId: null });
  },
}));
