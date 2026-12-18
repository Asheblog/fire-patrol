import axios from 'axios';

export const api = axios.create({
  baseURL: '',
  timeout: 15000,
});

function getStoredTokens() {
  try {
    return JSON.parse(localStorage.getItem('fp_tokens') || '{}') as {
      accessToken?: string;
      refreshToken?: string;
    };
  } catch {
    return {};
  }
}

api.interceptors.request.use((config) => {
  const { accessToken } = getStoredTokens();
  if (accessToken) {
    config.headers.Authorization = `Bearer ${accessToken}`;
  }
  return config;
});

let refreshing: Promise<string | null> | null = null;

async function tryRefresh(): Promise<string | null> {
  if (refreshing) return refreshing;
  refreshing = (async () => {
    const { refreshToken } = getStoredTokens();
    if (!refreshToken) return null;
    try {
      const res = await axios.post('/api/auth/refresh', { refreshToken });
      const data = res.data;
      if (data?.accessToken) {
        localStorage.setItem('fp_tokens', JSON.stringify({ accessToken: data.accessToken, refreshToken: data.refreshToken }));
        return data.accessToken as string;
      }
    } catch {
      // refresh failed
    }
    return null;
  })();
  const token = await refreshing;
  refreshing = null;
  return token;
}

api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const original = error.config;
    if (error.response?.status === 401 && original && !original._retry && !String(original.url || '').includes('/auth/login')) {
      original._retry = true;
      const newToken = await tryRefresh();
      if (newToken) {
        original.headers.Authorization = `Bearer ${newToken}`;
        return api(original);
      }
      localStorage.removeItem('fp_tokens');
      if (!window.location.pathname.startsWith('/login') && !window.location.pathname.startsWith('/report')) {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  },
);
