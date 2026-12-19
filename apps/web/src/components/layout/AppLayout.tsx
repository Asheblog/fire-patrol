import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Box,
  CalendarClock,
  ClipboardCheck,
  AlertTriangle,
  BarChart3,
  Settings,
  ShieldCheck,
  LogOut,
  KeyRound,
  Bell,
  Search,
  Flame,
} from 'lucide-react';
import { useAuthStore } from '@/stores/auth';
import { useBranding } from '@/providers/BrandingProvider';
import { api } from '@/lib/api';
import { hasPermission } from '@/lib/access';
import { getErrorMessage } from '@/lib/errors';

const NAV_ITEMS = [
  { to: '/dashboard', label: '总览看板', icon: LayoutDashboard, perm: 'dashboard:read' },
  { to: '/equipments', label: '器材台账', icon: Box, perm: 'equipment:read' },
  { to: '/plans', label: '巡检计划', icon: CalendarClock, perm: 'plan:read' },
  { to: '/inspections', label: '点检记录', icon: ClipboardCheck, perm: 'inspection:read' },
  { to: '/issues', label: '隐患闭环', icon: AlertTriangle, perm: 'issue:read' },
  { to: '/reports', label: '报表中心', icon: BarChart3, perm: 'report:read' },
  { to: '/settings', label: '品牌白标与配置', icon: Settings, perm: 'branding:read' },
  { to: '/users', label: '权限与审计', icon: ShieldCheck, perm: 'user:read' },
];

export interface AppLayoutProps {
  title: string;
  subtitle: string;
  actions?: React.ReactNode;
  searchPlaceholder?: string;
  onSearch?: (q: string) => void;
  onSearchSubmit?: (q: string) => void;
  searchValue?: string;
  children: React.ReactNode;
}

export function AppLayout({ title, subtitle, actions, searchPlaceholder, onSearch, onSearchSubmit, searchValue, children }: AppLayoutProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, factoryId, setFactoryId, fetchMe, logout, loading: userLoading, error: userError } = useAuthStore();
  const { branding, loading: brandLoading, error: brandError, refreshBranding } = useBranding();

  useEffect(() => {
    if (!user) void fetchMe();
  }, [user, fetchMe]);

  const [factories, setFactories] = useState<Array<{ id: number; name: string }>>([]);
  const [pendingIssues, setPendingIssues] = useState(0);
  const [navError, setNavError] = useState('');
  // 修改密码弹窗状态
  const [showPwdModal, setShowPwdModal] = useState(false);
  const [oldPwd, setOldPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [pwdMsg, setPwdMsg] = useState('');
  const [pwdError, setPwdError] = useState('');
  const [pwdSaving, setPwdSaving] = useState(false);
  const [searchText, setSearchText] = useState(searchValue ?? '');

  useEffect(() => {
    if (searchValue !== undefined) setSearchText(searchValue);
  }, [searchValue]);

  const openPwdModal = () => {
    setOldPwd('');
    setNewPwd('');
    setConfirmPwd('');
    setPwdMsg('');
    setPwdError('');
    setShowPwdModal(true);
  };

  const closePwdModal = () => {
    if (!pwdSaving) setShowPwdModal(false);
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdMsg('');
    setPwdError('');
    if (!oldPwd) {
      setPwdError('请输入原密码');
      return;
    }
    if (newPwd.length < 6) {
      setPwdError('新密码长度不能少于 6 位');
      return;
    }
    if (newPwd.length > 128) {
      setPwdError('新密码长度不能超过 128 位');
      return;
    }
    if (newPwd !== confirmPwd) {
      setPwdError('两次输入的新密码不一致');
      return;
    }
    setPwdSaving(true);
    try {
      await api.post('/api/auth/change-password', { oldPassword: oldPwd, newPassword: newPwd });
      setPwdMsg('密码修改成功，下次登录请使用新密码');
      setOldPwd('');
      setNewPwd('');
      setConfirmPwd('');
    } catch (err) {
      setPwdError(getErrorMessage(err, '密码修改失败，请重试'));
    } finally {
      setPwdSaving(false);
    }
  };

  useEffect(() => {
    if (!user) return;
    let active = true;
    setNavError('');
    api
      .get('/api/factories')
      .then((r) => { if (active) setFactories(Array.isArray(r.data) ? r.data : []); })
      .catch(() => { if (active) setNavError('厂区列表加载失败'); });
    if (hasPermission(user, 'issue:read')) {
      api
        .get('/api/issues', { params: { status: 'PENDING', pageSize: 1, ...(factoryId ? { factoryId } : {}) } })
        .then((r) => { if (active) setPendingIssues(r.data?.total || 0); })
        .catch(() => undefined);
    } else {
      setPendingIssues(0);
    }
    return () => { active = false; };
  }, [location.pathname, user, factoryId]);

  const visibleNav = NAV_ITEMS.filter((item) => hasPermission(user, item.perm));
  const searchMode = onSearchSubmit ? 'submit' : onSearch ? 'live' : null;
  const inputValue = searchValue !== undefined ? searchValue : searchText;

  const handleSearchChange = (value: string) => {
    setSearchText(value);
    if (searchMode === 'live') onSearch?.(value);
  };

  const handleSearchSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (searchMode === 'submit') onSearchSubmit?.(inputValue.trim());
  };

  const roleLabelMap: Record<string, string> = {
    SUPER_ADMIN: '超级管理员',
    FACTORY_ADMIN: '厂区安全管理员',
    INSPECTOR: '一线点检员',
    RECTIFIER: '整改专员',
    AUDITOR: '安全复核员',
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex">
      {/* Dark Sidebar */}
      <aside className="w-[240px] bg-[#0F172A] text-white flex flex-col shrink-0 sticky top-0 h-screen no-print">
        <div className="px-4 py-5 flex items-center gap-3">
          {branding.logoDarkUrl ? (
            <img src={branding.logoDarkUrl} alt="logo" className="w-9 h-9 rounded-lg object-contain bg-white/10 p-1" />
          ) : (
            <div className="w-9 h-9 rounded-lg fp-primary-bg flex items-center justify-center font-bold text-white shrink-0">
              {branding.brandShortName ? branding.brandShortName.slice(0, 1) : <Flame className="w-5 h-5" />}
            </div>
          )}
          <div className="min-w-0">
            <div className="font-bold text-[16px] truncate">{branding.brandName}</div>
            <div className="text-[11px] text-slate-400 truncate">{branding.brandSubtitle || '消防巡检中枢'}</div>
          </div>
        </div>

        <div className="mx-3 px-3 py-2 bg-slate-800/80 border border-slate-700 rounded-lg">
          <div className="text-[10px] text-slate-400">当前厂区视图</div>
          <select
            value={factoryId ?? ''}
            onChange={(e) => setFactoryId(e.target.value ? Number(e.target.value) : null)}
            className="mt-1 w-full bg-transparent text-[12px] font-medium text-white outline-none cursor-pointer fp-select-dark pl-0 pr-6"
          >
            {user?.role === 'SUPER_ADMIN' && (
              <option value="" className="text-slate-900">
                全部厂区 ({factories.length})
              </option>
            )}
            {factories.map((f) => (
              <option key={f.id} value={f.id} className="text-slate-900">
                {f.name}
              </option>
            ))}
          </select>
          {navError && <div className="mt-1 text-[10px] text-amber-300">{navError}</div>}
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active = location.pathname.startsWith(item.to);
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-[13px] transition-colors ${
                  active ? 'fp-primary-bg text-white font-semibold' : 'text-slate-300 hover:bg-slate-800'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="flex-1">{item.label}</span>
                {item.to === '/issues' && pendingIssues > 0 && (
                  <span className="px-1.5 py-0.5 text-[10px] bg-red-600 text-white rounded-full font-bold">{pendingIssues}</span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="m-3 p-3 bg-slate-800/80 border border-slate-700 rounded-xl flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-full fp-primary-bg flex items-center justify-center text-xs font-bold shrink-0">
            {user?.fullName?.slice(0, 1) || '管'}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[13px] font-semibold truncate">{user?.fullName || '加载中...'}</div>
            <div className="text-[11px] text-slate-400 truncate">{user ? roleLabelMap[user.role] : ''}</div>
          </div>
          <button
            type="button"
            onClick={openPwdModal}
            aria-label="修改密码"
            title="修改密码"
            className="text-slate-400 hover:text-white p-2 cursor-pointer"
          >
            <KeyRound className="w-4 h-4" />
          </button>
          <button
            onClick={() => {
              logout();
              navigate('/login');
            }}
            aria-label="退出登录"
            title="退出登录"
            className="text-slate-400 hover:text-white p-2 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between gap-4 sticky top-0 z-20 no-print">
          <div className="min-w-0">
            <h1 className="text-[17px] font-bold text-slate-900 leading-tight truncate">{title}</h1>
            <p className="text-[11px] text-slate-500 truncate">{subtitle}</p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {searchMode && (
              <form
                role="search"
                onSubmit={handleSearchSubmit}
                className="hidden lg:flex items-center gap-2 h-9 w-[240px] px-3 bg-slate-50 border border-slate-200 rounded-lg"
              >
                <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <input
                  aria-label="搜索"
                  placeholder={searchPlaceholder || '搜索编号 / 位置...'}
                  value={inputValue}
                  onChange={(e) => handleSearchChange(e.target.value)}
                  className="bg-transparent text-xs outline-none w-full min-w-0"
                />
                {searchMode === 'submit' && (
                  <button
                    type="submit"
                    aria-label="提交搜索"
                    className="shrink-0 h-7 px-2 rounded-md fp-primary-bg text-white text-[11px] font-medium cursor-pointer hover:opacity-95"
                  >
                    搜索
                  </button>
                )}
              </form>
            )}
            <Link
              to="/issues"
              aria-label={`待整改隐患 ${pendingIssues} 项`}
              title={`待整改隐患 ${pendingIssues} 项`}
              className="relative w-9 h-9 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-center text-slate-600"
            >
              <Bell className="w-4 h-4" />
              {pendingIssues > 0 && <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-red-600 rounded-full" />}
            </Link>
            {actions}
          </div>
        </header>

        {(brandError || userError) && (
          <div role="alert" className="mx-6 mt-4 px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-center justify-between gap-3">
            <span>{brandError ? `品牌配置加载失败：${brandError}` : `用户信息加载失败：${userError}`}</span>
            <button
              type="button"
              onClick={() => (brandError ? refreshBranding().catch(() => undefined) : fetchMe())}
              disabled={brandLoading || userLoading}
              className="shrink-0 font-semibold underline cursor-pointer disabled:opacity-50"
            >
              {brandLoading || userLoading ? '加载中...' : '重试'}
            </button>
          </div>
        )}

        <main className="flex-1 p-6 space-y-5">{children}</main>

        {!branding.hidePoweredBy && (
          <footer className="px-6 py-3 text-[11px] text-slate-400 border-t border-slate-200 bg-white flex items-center justify-between no-print">
            <span>{branding.copyrightText}</span>
            <span>Powered by FirePatrol</span>
          </footer>
        )}
      </div>

      {showPwdModal && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4 no-print" onClick={closePwdModal}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="change-password-title"
            tabIndex={-1}
            className="bg-white rounded-2xl w-full max-w-sm p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => { if (e.key === 'Escape' && !pwdSaving) setShowPwdModal(false); }}
          >
            <div className="flex items-center justify-between">
              <h3 id="change-password-title" className="text-base font-bold text-slate-900">修改登录密码</h3>
              <button type="button" onClick={closePwdModal} disabled={pwdSaving} className="text-xs text-slate-400 hover:text-slate-700 cursor-pointer disabled:opacity-60">
                关闭
              </button>
            </div>
            <form onSubmit={handleChangePassword} className="space-y-3 text-xs">
              <div>
                <label htmlFor="pwd-old" className="block text-slate-600 mb-1">原密码 *</label>
                <input
                  id="pwd-old"
                  type="password"
                  required
                  autoComplete="current-password"
                  value={oldPwd}
                  onChange={(e) => setOldPwd(e.target.value)}
                  placeholder="请输入当前密码"
                  className="w-full h-9 px-3 rounded-lg border border-slate-200"
                />
              </div>
              <div>
                <label htmlFor="pwd-new" className="block text-slate-600 mb-1">新密码 *</label>
                <input
                  id="pwd-new"
                  type="password"
                  required
                  minLength={6}
                  maxLength={128}
                  autoComplete="new-password"
                  value={newPwd}
                  onChange={(e) => setNewPwd(e.target.value)}
                  placeholder="至少 6 位字符"
                  className="w-full h-9 px-3 rounded-lg border border-slate-200"
                />
              </div>
              <div>
                <label htmlFor="pwd-confirm" className="block text-slate-600 mb-1">确认新密码 *</label>
                <input
                  id="pwd-confirm"
                  type="password"
                  required
                  minLength={6}
                  maxLength={128}
                  autoComplete="new-password"
                  value={confirmPwd}
                  onChange={(e) => setConfirmPwd(e.target.value)}
                  placeholder="请再次输入新密码"
                  className="w-full h-9 px-3 rounded-lg border border-slate-200"
                />
              </div>
              {pwdError && <div role="alert" className="px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-red-700">{pwdError}</div>}
              {pwdMsg && <div role="status" aria-live="polite" className="px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700">{pwdMsg}</div>}
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={closePwdModal} disabled={pwdSaving} className="h-9 px-4 rounded-lg border border-slate-300 text-slate-600 cursor-pointer disabled:opacity-60">
                  {pwdMsg ? '完成' : '取消'}
                </button>
                <button type="submit" disabled={pwdSaving} className="h-9 px-4 rounded-lg fp-primary-bg text-white font-semibold cursor-pointer disabled:opacity-60">
                  {pwdSaving ? '提交中...' : '确认修改'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
