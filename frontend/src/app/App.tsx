import { BrowserRouter, Routes, Route, Navigate, Outlet } from 'react-router-dom';
import { AuthProvider, useAuth } from '@/modules/auth/AuthContext';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NavigationGuardProvider } from '@/shared/store/navigationGuard';
import { WorkspaceLayout } from './WorkspaceLayout';
import { DashboardPage } from '@/modules/dashboard/DashboardPage';
import { LoginPage } from '@/modules/auth/LoginPage';
import { ResourcesPage } from '@/modules/resources/ResourcesPage';
import { CatalogPage } from '@/modules/catalog/CatalogPage';
import { SettingsPage } from '@/modules/settings/SettingsPage';
import { StaffAccountsPage } from '@/modules/team/StaffAccountsPage';

export const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 60 * 1000, refetchOnWindowFocus: false, retry: 1 } } });
function ProtectedRoute() {
  const { session, restoring } = useAuth();
  if (restoring) return <p>Đang xác thực phiên…</p>;
  return session ? <Outlet /> : <Navigate to="/login" replace />;
}
function PendingIntegration({ name }: Readonly<{ name: string }>) {
  return <section className="panel p-6"><h1>{name}</h1><p>Chức năng đang được kết nối với dữ liệu của chi nhánh. Vui lòng quay lại sau.</p></section>;
}
export function App() {
  return <QueryClientProvider client={queryClient}><AuthProvider><NavigationGuardProvider><BrowserRouter><Routes>
    <Route path="/login" element={<LoginPage />} />
    <Route element={<ProtectedRoute />}>
    <Route element={<WorkspaceLayout />}>
      <Route path="/" element={<Navigate to="/dashboard" replace />} />
      <Route path="/dashboard" element={<DashboardPage />} />
      <Route path="/resources" element={<ResourcesPage />} />
      <Route path="/sessions" element={<PendingIntegration name="Phiên sử dụng" />} />
      <Route path="/orders" element={<PendingIntegration name="Bán hàng & đơn hàng" />} />
      <Route path="/reports" element={<PendingIntegration name="Báo cáo & phân tích" />} />
      <Route path="/catalog" element={<CatalogPage />} />
      <Route path="/team" element={<StaffAccountsPage />} />
      <Route path="/settings" element={<SettingsPage />} />
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Route>
    </Route>
  </Routes></BrowserRouter></NavigationGuardProvider></AuthProvider></QueryClientProvider>;
}
