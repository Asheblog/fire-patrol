import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { BrandingProvider } from '@/providers/BrandingProvider';
import { useAuthStore } from '@/stores/auth';
import { LoginPage } from '@/pages/LoginPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { EquipmentsPage } from '@/pages/EquipmentsPage';
import { IssuesPage } from '@/pages/IssuesPage';
import { PlansPage } from '@/pages/PlansPage';
import { BrandingPage } from '@/pages/BrandingPage';
import { ReportsPage } from '@/pages/ReportsPage';
import { UsersPage } from '@/pages/UsersPage';
import { MobileDashboard } from '@/pages/mobile/MobileDashboard';
import { MobileScanPage } from '@/pages/mobile/MobileScanPage';
import { MobileInspectionPage } from '@/pages/mobile/MobileInspectionPage';
import { PublicReportPage } from '@/pages/PublicReportPage';

function RequireAuth({ children }: { children: React.ReactNode }) {
  const token = useAuthStore((s) => s.token);
  if (!token) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

export default function App() {
  return (
    <BrandingProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/report" element={<PublicReportPage />} />
          <Route path="/m/dashboard" element={<RequireAuth><MobileDashboard /></RequireAuth>} />
          <Route path="/m/scan" element={<RequireAuth><MobileScanPage /></RequireAuth>} />
          <Route path="/m/inspection/:code" element={<RequireAuth><MobileInspectionPage /></RequireAuth>} />
          <Route path="/m/issues" element={<RequireAuth><IssuesPage /></RequireAuth>} />
          <Route path="/dashboard" element={<RequireAuth><DashboardPage /></RequireAuth>} />
          <Route path="/equipments" element={<RequireAuth><EquipmentsPage /></RequireAuth>} />
          <Route path="/issues" element={<RequireAuth><IssuesPage /></RequireAuth>} />
          <Route path="/plans" element={<RequireAuth><PlansPage /></RequireAuth>} />
          <Route path="/inspections" element={<RequireAuth><ReportsPage /></RequireAuth>} />
          <Route path="/reports" element={<RequireAuth><ReportsPage /></RequireAuth>} />
          <Route path="/settings" element={<RequireAuth><BrandingPage /></RequireAuth>} />
          <Route path="/users" element={<RequireAuth><UsersPage /></RequireAuth>} />
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </BrowserRouter>
    </BrandingProvider>
  );
}
