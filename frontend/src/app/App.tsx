import { lazy, Suspense, type ReactNode } from 'react';
import { createBrowserRouter, createRoutesFromElements, RouterProvider, Route, Navigate, Outlet, useBlocker } from 'react-router-dom';
import { AuthProvider, useAuth } from '@/modules/auth/AuthContext';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { NavigationGuardProvider, useNavigationGuard } from '@/shared/store/navigationGuard';
import { Button, Modal } from '@/shared/components/ui';
import { getProfile } from '@/shared/api/managementApi';
import { WorkspaceLayout } from './WorkspaceLayout';
import { LoginPage } from '@/modules/auth/LoginPage';
import { RoleRoute } from './RoleRoute';

const DashboardPage = lazy(() => import('@/modules/dashboard/DashboardPage').then(m => ({ default: m.DashboardPage })));
const ResourcesPage = lazy(() => import('@/modules/resources/ResourcesPage').then(m => ({ default: m.ResourcesPage })));
const CatalogPage = lazy(() => import('@/modules/catalog/CatalogPage').then(m => ({ default: m.CatalogPage })));
const SettingsPage = lazy(() => import('@/modules/settings/SettingsPage').then(m => ({ default: m.SettingsPage })));
const StaffAccountsPage = lazy(() => import('@/modules/team/StaffAccountsPage').then(m => ({ default: m.StaffAccountsPage })));
const OrdersPage = lazy(() => import('@/modules/orders/OrdersPage').then(m => ({ default: m.OrdersPage })));
const SessionsPage = lazy(() => import('@/modules/sessions/SessionsPage').then(m => ({ default: m.SessionsPage })));
const LiveReportsPage = lazy(() => import('@/modules/reports/LiveReportsPage').then(m => ({ default: m.LiveReportsPage })));
const AdminLayout = lazy(() => import('./AdminLayout').then(m => ({ default: m.AdminLayout })));
const AdminDashboardPage = lazy(() => import('@/modules/admin/AdminDashboardPage').then(m => ({ default: m.AdminDashboardPage })));
const AdminTenantsPage = lazy(() => import('@/modules/admin/AdminTenantsPage').then(m => ({ default: m.AdminTenantsPage })));
const AdminOwnersPage = lazy(() => import('@/modules/admin/AdminOwnersPage').then(m => ({ default: m.AdminOwnersPage })));
const AdminAuditPage = lazy(() => import('@/modules/admin/AdminAuditPage').then(m => ({ default: m.AdminAuditPage })));
const AdminHealthPage = lazy(() => import('@/modules/admin/AdminHealthPage').then(m => ({ default: m.AdminHealthPage })));

export const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 60 * 1000, refetchOnWindowFocus: false, retry: 1 } } });

function LazyPage({ children }: Readonly<{ children: ReactNode }>) {
  return <Suspense fallback={<output className="page-loading">Đang tải màn hình…</output>}>{children}</Suspense>;
}

function ProtectedRoute() {
  const { session, restoring } = useAuth();
  if (restoring) return <output className="page-loading">Đang xác thực phiên…</output>;
  return session ? <Outlet /> : <Navigate to="/login" replace />;
}

function WorkspaceHomeRedirect() {
  const { session } = useAuth();
  const profile = useQuery({ queryKey: ['profile', session?.tenantId ?? '', session?.username], queryFn: getProfile, enabled: !!session });
  if (profile.isPending) return <output className="page-loading">Đang điều hướng…</output>;
  const canViewDashboard = profile.data?.roles?.some(role => ['ROLE_BUSINESS_OWNER', 'ROLE_BRANCH_MANAGER'].includes(role)) ?? false;
  return <Navigate to={canViewDashboard ? '/dashboard' : '/orders'} replace />;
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
      <Route element={<LazyPage><AdminLayout /></LazyPage>}>
        <Route path="/admin/dashboard" element={<LazyPage><AdminDashboardPage /></LazyPage>} />
        <Route path="/admin/tenants" element={<LazyPage><AdminTenantsPage /></LazyPage>} />
        <Route path="/admin/owners" element={<LazyPage><AdminOwnersPage /></LazyPage>} />
        <Route path="/admin/audit" element={<LazyPage><AdminAuditPage /></LazyPage>} />
        <Route path="/admin/health" element={<LazyPage><AdminHealthPage /></LazyPage>} />
        <Route path="/admin/*" element={<Navigate to="/admin/dashboard" replace />} />
      </Route>
    </Route>
    <Route element={<RoleRoute admin={false} />}>
      <Route element={<WorkspaceLayout />}>
        <Route path="/" element={<WorkspaceHomeRedirect />} />
        <Route path="/dashboard" element={<LazyPage><DashboardPage /></LazyPage>} />
        <Route path="/resources" element={<LazyPage><ResourcesPage /></LazyPage>} />
        <Route path="/sessions" element={<LazyPage><SessionsPage /></LazyPage>} />
        <Route path="/orders" element={<LazyPage><OrdersPage /></LazyPage>} />
        <Route path="/reports" element={<LazyPage><LiveReportsPage /></LazyPage>} />
        <Route path="/catalog" element={<LazyPage><CatalogPage /></LazyPage>} />
        <Route path="/team" element={<LazyPage><StaffAccountsPage /></LazyPage>} />
        <Route path="/settings" element={<LazyPage><SettingsPage /></LazyPage>} />
        <Route path="*" element={<WorkspaceHomeRedirect />} />
      </Route>
    </Route>
  </Route>
</Route>));

export function App() {
  return <QueryClientProvider client={queryClient}><AuthProvider><NavigationGuardProvider><RouterProvider router={router} /></NavigationGuardProvider></AuthProvider></QueryClientProvider>;
}
