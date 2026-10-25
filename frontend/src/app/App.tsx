import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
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
export function App() {
  return <QueryClientProvider client={queryClient}><WorkspaceProvider><NavigationGuardProvider><BrowserRouter><Routes>
    <Route path="/login" element={<LoginPage />} />
    <Route element={<WorkspaceLayout />}>
      <Route path="/" element={<Navigate to="/dashboard" replace />} />
      <Route path="/dashboard" element={<DashboardPage />} />
      <Route path="/resources" element={<ResourcesPage />} />
      <Route path="/sessions" element={<SessionsPage />} />
      <Route path="/orders" element={<OrdersPage />} />
      <Route path="/reports" element={<ReportsPage />} />
      <Route path="/catalog" element={<CatalogPage />} />
      <Route path="/team" element={<TeamPage />} />
      <Route path="/settings" element={<SettingsPage />} />
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Route>
  </Routes></BrowserRouter></NavigationGuardProvider></WorkspaceProvider></QueryClientProvider>;
}
