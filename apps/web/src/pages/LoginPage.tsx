import React, { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { Flame, Lock, User } from 'lucide-react';
import { useAuthStore } from '@/stores/auth';
import { useBranding } from '@/providers/BrandingProvider';
import { getErrorMessage } from '@/lib/errors';

export function LoginPage() {
  const navigate = useNavigate();
  const { login, token } = useAuthStore();
  const { branding } = useBranding();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  if (token) return <Navigate to="/dashboard" replace />;

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(username.trim(), password);
      navigate('/dashboard');
    } catch (err: unknown) {
      setError(getErrorMessage(err, '登录失败，请检查账号密码'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4">
      <div className="w-full max-w-[420px] bg-white rounded-2xl border border-slate-200 shadow-sm p-8">
        <div className="flex items-center gap-3 mb-6">
          {branding.logoLightUrl ? (
            <img src={branding.logoLightUrl} alt="logo" className="w-12 h-12 rounded-xl object-contain border border-slate-200 p-1" />
          ) : (
            <div className="w-12 h-12 rounded-xl fp-primary-bg flex items-center justify-center text-white font-bold text-xl">
              {branding.brandShortName ? branding.brandShortName.slice(0, 1) : <Flame className="w-6 h-6" />}
            </div>
          )}
          <div>
            <h1 className="text-xl font-bold text-slate-900">{branding.brandName}</h1>
            <p className="text-xs text-slate-500">{branding.brandSubtitle || '消防器材点检与隐患闭环平台'}</p>
          </div>
        </div>

        {branding.enableLoginHeroBanner && (
          <div className="mb-5 p-3 rounded-xl bg-slate-900 text-white text-xs font-medium">
            {branding.brandShortName} · 消防安全数字化作业平台
          </div>
        )}

        <form onSubmit={onSubmit} className="space-y-4">
          <div>
            <label htmlFor="fp-username" className="block text-xs font-medium text-slate-600 mb-1.5">账号 / 工号</label>
            <div className="flex items-center gap-2 h-11 px-3 bg-slate-50 border border-slate-200 rounded-xl focus-within:border-blue-500">
              <User className="w-4 h-4 text-slate-400" />
              <input
                id="fp-username"
                name="username"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                placeholder="请输入管理员或点检员工号"
                className="bg-transparent text-sm outline-none w-full"
              />
            </div>
          </div>

          <div>
            <label htmlFor="fp-password" className="block text-xs font-medium text-slate-600 mb-1.5">密码</label>
            <div className="flex items-center gap-2 h-11 px-3 bg-slate-50 border border-slate-200 rounded-xl focus-within:border-blue-500">
              <Lock className="w-4 h-4 text-slate-400" />
              <input
                id="fp-password"
                name="password"
                autoComplete="current-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                placeholder="请输入登录密码"
                className="bg-transparent text-sm outline-none w-full"
              />
            </div>
          </div>

          {error && <div role="alert" aria-live="polite" className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</div>}

          <button
            type="submit"
            disabled={loading}
            className="w-full h-11 rounded-xl fp-primary-bg text-white font-semibold text-sm hover:opacity-95 disabled:opacity-60 cursor-pointer"
          >
            {loading ? '登录中...' : '登录管理后台'}
          </button>
        </form>

        <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
          <span>{branding.copyrightText}</span>
          <button onClick={() => navigate('/report')} className="fp-primary-text hover:underline cursor-pointer">
            全员隐患随手拍 →
          </button>
        </div>
      </div>
    </div>
  );
}
