import { useQuery } from '@tanstack/react-query';
import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '@/modules/auth/AuthContext';
import { getCurrentUser } from '@/modules/auth/authApi';
import { ForcePasswordChangePage } from '@/modules/auth/ForcePasswordChangePage';

export function RoleRoute({ admin }: Readonly<{ admin: boolean }>) {
  const { session } = useAuth();
  const profile = useQuery({ queryKey: ['verified-route-profile', session?.accessToken], queryFn: getCurrentUser, enabled: !!session, retry: false });
  if (profile.isPending) return <p>Đang kiểm tra quyền truy cập…</p>;
  if (profile.isError) return <div role="alert">Không thể kiểm tra quyền truy cập. <button onClick={() => void profile.refetch()}>Thử lại</button></div>;
  if (profile.data.mustChangePassword) return <ForcePasswordChangePage />;
  const isAdmin = profile.data.roles.some(role => role === 'ROLE_SYSTEM_ADMIN' || role === 'SYSTEM_ADMIN');
  return isAdmin === admin ? <Outlet /> : <Navigate to={isAdmin ? '/admin/dashboard' : '/dashboard'} replace />;
}
