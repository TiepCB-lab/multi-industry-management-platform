import { BrowserRouter, Routes, Route, Navigate, Outlet } from 'react-router-dom';
import { AuthProvider, useAuth } from '@/modules/auth/AuthContext';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NavigationGuardProvider } from '@/shared/store/navigationGuard';
import { WorkspaceLayout } from './WorkspaceLayout';
import { DashboardPage } from '@/modules/dashboard/DashboardPage';
import { LoginPage } from '@/modules/auth/LoginPage';
import { OrdersPage } from '@/modules/orders/OrdersPage';
import { ReportsPage } from '@/modules/reports/ReportsPage';
import { ResourcesPage } from '@/modules/resources/ResourcesPage';
import { SessionsPage } from '@/modules/sessions/SessionsPage';
import { CatalogPage } from '@/modules/catalog/CatalogPage';
import { SettingsPage } from '@/modules/settings/SettingsPage';
import { StaffAccountsPage } from '@/modules/team/StaffAccountsPage';
import { OrdersPage } from '@/modules/orders/OrdersPage';
import { SessionsPage } from '@/modules/sessions/SessionsPage';
import { LiveReportsPage } from '@/modules/reports/LiveReportsPage';

export const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 60 * 1000, refetchOnWindowFocus: false, retry: 1 } } });
function ProtectedRoute() {
  const { session, restoring } = useAuth();
  if (restoring) return <p>Đang xác thực phiên…</p>;
  return session ? <Outlet /> : <Navigate to="/login" replace />;
}
export function App() {
  return <QueryClientProvider client={queryClient}><AuthProvider><NavigationGuardProvider><BrowserRouter><Routes>
    <Route path="/login" element={<LoginPage />} />
    <Route element={<ProtectedRoute />}>
    <Route element={<WorkspaceLayout />}>
      <Route path="/" element={<Navigate to="/dashboard" replace />} />
      <Route path="/dashboard" element={<DashboardPage />} />
      <Route path="/resources" element={<ResourcesPage />} />
      <Route path="/sessions" element={<SessionsPage />} />
      <Route path="/orders" element={<OrdersPage />} />
      <Route path="/reports" element={<LiveReportsPage />} />
      <Route path="/reports" element={<ReportsPage />} />
      <Route path="/catalog" element={<CatalogPage />} />
      <Route path="/team" element={<StaffAccountsPage />} />
      <Route path="/settings" element={<SettingsPage />} />
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Route>
    </Route>
  </Routes></BrowserRouter></NavigationGuardProvider></AuthProvider></QueryClientProvider>;
}
