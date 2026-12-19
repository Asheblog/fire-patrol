import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { BrandingProvider } from '@/providers/BrandingProvider';
import { useAuthStore } from '@/stores/auth';
import { api } from '@/lib/api';
import { canAccessPath, hasPermission } from '@/lib/access';
import { AppLayout } from '@/components/layout/AppLayout';
import { LoginPage } from '@/pages/LoginPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { EquipmentsPage } from '@/pages/EquipmentsPage';
import { IssuesPage } from '@/pages/IssuesPage';
import { PlansPage } from '@/pages/PlansPage';
import { BrandingPage } from '@/pages/BrandingPage';
import { ReportsPage } from '@/pages/ReportsPage';
import { InspectionsPage } from '@/pages/InspectionsPage';
import { UsersPage } from '@/pages/UsersPage';
import { MobileDashboard } from '@/pages/mobile/MobileDashboard';
import { MobileScanPage } from '@/pages/mobile/MobileScanPage';
import { MobileInspectionPage } from '@/pages/mobile/MobileInspectionPage';
import { PublicReportPage } from '@/pages/PublicReportPage';

function RequireAuth({ children }: { children: React.ReactNode }) {
  const token = useAuthStore((s) => s.token);
  const user = useAuthStore((s) => s.user);
  const fetchMe = useAuthStore((s) => s.fetchMe);
  const loading = useAuthStore((s) => s.loading);
  const error = useAuthStore((s) => s.error);
  useEffect(() => {
    if (token && !user && !loading && !error) void fetchMe();
  }, [token, user, loading, error, fetchMe]);
  if (!token) return <Navigate to="/login" replace />;
  if (!user) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <div className="w-full max-w-sm bg-white rounded-2xl border border-slate-200 p-6 text-center space-y-3">
          {error ? (
            <>
              <div role="alert" className="text-sm text-red-600">{error}</div>
              <button type="button" onClick={() => fetchMe()} className="h-10 px-4 rounded-lg fp-primary-bg text-white text-xs font-semibold cursor-pointer">重试加载用户信息</button>
            </>
          ) : (
            <div className="text-xs text-slate-500">正在加载用户信息...</div>
          )}
        </div>
      </div>
    );
  }
  return <>{children}</>;
}

function RequirePermission({ permission, children }: { permission: string; children: React.ReactNode }) {
  const user = useAuthStore((s) => s.user);
  if (!hasPermission(user, permission)) {
    return (
      <AppLayout title="无权访问" subtitle="当前账号角色无权查看或操作此页面">
        <div role="alert" className="bg-white rounded-xl border border-amber-200 p-6 text-sm text-slate-700">
          当前账号缺少「{permission}」权限。如需访问，请联系超级管理员调整角色或为账号分配对应厂区权限。
        </div>
      </AppLayout>
    );
  }
  return <>{children}</>;
}

function RouteGuard({ children }: { children: React.ReactNode }) {
  const user = useAuthStore((s) => s.user);
  const location = useLocation();
  if (user && !canAccessPath(user, location.pathname)) {
    return (
      <AppLayout title="无权访问" subtitle="当前账号角色无权查看或操作此页面">
        <div role="alert" className="bg-white rounded-xl border border-amber-200 p-6 text-sm text-slate-700">当前账号无权访问该页面，请联系管理员调整权限。</div>
      </AppLayout>
    );
  }
  return <>{children}</>;
}

export default function App() {
  return (
    <BrandingProvider>
      <BrowserRouter>
        <RouteGuard>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/report" element={<PublicReportPage />} />
          <Route path="/m/dashboard" element={<RequireAuth><RequirePermission permission="inspection:read"><MobileDashboard /></RequirePermission></RequireAuth>} />
          <Route path="/m/scan" element={<RequireAuth><RequirePermission permission="inspection:write"><MobileScanPage /></RequirePermission></RequireAuth>} />
          <Route path="/m/inspection/:code" element={<RequireAuth><RequirePermission permission="inspection:write"><MobileInspectionPage /></RequirePermission></RequireAuth>} />
          <Route path="/m/issues" element={<RequireAuth><RequirePermission permission="issue:read"><IssuesPage mobile /></RequirePermission></RequireAuth>} />
          <Route path="/dashboard" element={<RequireAuth><RequirePermission permission="dashboard:read"><DashboardPage /></RequirePermission></RequireAuth>} />
          <Route path="/equipments" element={<RequireAuth><RequirePermission permission="equipment:read"><EquipmentsPage /></RequirePermission></RequireAuth>} />
          <Route path="/issues" element={<RequireAuth><RequirePermission permission="issue:read"><IssuesPage /></RequirePermission></RequireAuth>} />
          <Route path="/plans" element={<RequireAuth><RequirePermission permission="plan:read"><PlansPage /></RequirePermission></RequireAuth>} />
          <Route path="/inspections" element={<RequireAuth><RequirePermission permission="inspection:read"><InspectionsPage /></RequirePermission></RequireAuth>} />
          <Route path="/reports" element={<RequireAuth><RequirePermission permission="report:read"><ReportsPage /></RequirePermission></RequireAuth>} />
          <Route path="/settings" element={<RequireAuth><RequirePermission permission="branding:read"><BrandingPage /></RequirePermission></RequireAuth>} />
          <Route path="/users" element={<RequireAuth><RequirePermission permission="user:read"><UsersPage /></RequirePermission></RequireAuth>} />
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
        </RouteGuard>
      </BrowserRouter>
    </BrandingProvider>
  );
}
