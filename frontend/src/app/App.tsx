import { createBrowserRouter, createRoutesFromElements, RouterProvider, Route, Navigate, Outlet, useBlocker } from 'react-router-dom';
import { AuthProvider, useAuth } from '@/modules/auth/AuthContext';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NavigationGuardProvider, useNavigationGuard } from '@/shared/store/navigationGuard';
import { Button, Modal } from '@/shared/components/ui';
import { WorkspaceLayout } from './WorkspaceLayout';
import { DashboardPage } from '@/modules/dashboard/DashboardPage';
import { LoginPage } from '@/modules/auth/LoginPage';
import { ResourcesPage } from '@/modules/resources/ResourcesPage';
import { CatalogPage } from '@/modules/catalog/CatalogPage';
import { SettingsPage } from '@/modules/settings/SettingsPage';
import { StaffAccountsPage } from '@/modules/team/StaffAccountsPage';
import { OrdersPage } from '@/modules/orders/OrdersPage';
import { SessionsPage } from '@/modules/sessions/SessionsPage';
import { LiveReportsPage } from '@/modules/reports/LiveReportsPage';
import { AdminLayout } from './AdminLayout';
import { RoleRoute } from './RoleRoute';
import { AdminDashboardPage } from '@/modules/admin/AdminDashboardPage';
import { AdminTenantsPage } from '@/modules/admin/AdminTenantsPage';
import { AdminOwnersPage } from '@/modules/admin/AdminOwnersPage';
import { AdminAuditPage } from '@/modules/admin/AdminAuditPage';
import { AdminHealthPage } from '@/modules/admin/AdminHealthPage';

export const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 60 * 1000, refetchOnWindowFocus: false, retry: 1 } } });
function ProtectedRoute() {
  const { session, restoring } = useAuth();
  if (restoring) return <p>Đang xác thực phiên…</p>;
  return session ? <Outlet /> : <Navigate to="/login" replace />;
}
function HistoryGuard() {
  const { dirty, setDirty } = useNavigationGuard();
  const blocker = useBlocker(({ historyAction }) => dirty && historyAction === 'POP');
  return <><Outlet />{blocker.state === 'blocked' && <Modal title="Rời bản nháp chưa lưu?" description="Các thay đổi bố trí chưa được lưu." onClose={() => blocker.reset()}><div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => blocker.reset()}>Ở lại chỉnh sửa</Button><Button variant="danger" onClick={() => { setDirty(false); blocker.proceed(); }}>Bỏ thay đổi & tiếp tục</Button></div></Modal>}</>;
}
const router = createBrowserRouter(createRoutesFromElements(<Route element={<HistoryGuard />}>
    <Route path="/login" element={<LoginPage />} />
    <Route element={<ProtectedRoute />}>
    <Route element={<RoleRoute admin />}>
      <Route element={<AdminLayout />}>
        <Route path="/admin/dashboard" element={<AdminDashboardPage />} />
        <Route path="/admin/tenants" element={<AdminTenantsPage />} />
        <Route path="/admin/owners" element={<AdminOwnersPage />} />
        <Route path="/admin/audit" element={<AdminAuditPage />} />
        <Route path="/admin/health" element={<AdminHealthPage />} />
        <Route path="/admin/*" element={<Navigate to="/admin/dashboard" replace />} />
      </Route>
    </Route>
    <Route element={<RoleRoute admin={false} />}>
    <Route element={<WorkspaceLayout />}>
      <Route path="/" element={<Navigate to="/dashboard" replace />} />
      <Route path="/dashboard" element={<DashboardPage />} />
      <Route path="/resources" element={<ResourcesPage />} />
      <Route path="/sessions" element={<SessionsPage />} />
      <Route path="/orders" element={<OrdersPage />} />
      <Route path="/reports" element={<LiveReportsPage />} />
      <Route path="/catalog" element={<CatalogPage />} />
      <Route path="/team" element={<StaffAccountsPage />} />
      <Route path="/settings" element={<SettingsPage />} />
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Route>
    </Route>
    </Route>
  </Route>));
export function App() {
  return <QueryClientProvider client={queryClient}><AuthProvider><NavigationGuardProvider><RouterProvider router={router} /></NavigationGuardProvider></AuthProvider></QueryClientProvider>;
}
