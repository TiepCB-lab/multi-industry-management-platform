import { BrowserRouter, Routes, Route, Navigate, Outlet } from 'react-router-dom';
import { AuthProvider, useAuth } from '@/modules/auth/AuthContext';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { WorkspaceProvider } from '@/shared/store/workspace';
import { NavigationGuardProvider } from '@/shared/store/navigationGuard';
import { WorkspaceLayout } from './WorkspaceLayout';
import { DashboardPage } from '@/modules/dashboard/DashboardPage';
import { LoginPage } from '@/modules/auth/LoginPage';
import { ResourcesPage } from '@/modules/resources/ResourcesPage';
import { SessionsPage } from '@/modules/sessions/SessionsPage';
import { OrdersPage } from '@/modules/orders/OrdersPage';
import { ReportsPage } from '@/modules/reports/ReportsPage';
import { CatalogPage } from '@/modules/catalog/CatalogPage';
import { TeamPage } from '@/modules/team/TeamPage';
import { SettingsPage } from '@/modules/settings/SettingsPage';

export const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 60 * 1000, refetchOnWindowFocus: false, retry: 1 } } });
function ProtectedRoute() {
  const { session } = useAuth();
  return session ? <Outlet /> : <Navigate to="/login" replace />;
}
function ScopedSessionsPage() {
  const { session } = useAuth();
  return <SessionsPage key={`${session?.tenantId}:${session?.activeBranchId}`} />;
}
export function App() {
  return <QueryClientProvider client={queryClient}><AuthProvider><WorkspaceProvider><NavigationGuardProvider><BrowserRouter><Routes>
    <Route path="/login" element={<LoginPage />} />
    <Route element={<ProtectedRoute />}>
    <Route element={<WorkspaceLayout />}>
      <Route path="/" element={<Navigate to="/dashboard" replace />} />
      <Route path="/dashboard" element={<DashboardPage />} />
      <Route path="/resources" element={<ResourcesPage />} />
      <Route path="/sessions" element={<ScopedSessionsPage />} />
      <Route path="/orders" element={<OrdersPage />} />
      <Route path="/reports" element={<ReportsPage />} />
      <Route path="/catalog" element={<CatalogPage />} />
      <Route path="/team" element={<TeamPage />} />
      <Route path="/settings" element={<SettingsPage />} />
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Route>
    </Route>
  </Routes></BrowserRouter></NavigationGuardProvider></WorkspaceProvider></AuthProvider></QueryClientProvider>;
}
