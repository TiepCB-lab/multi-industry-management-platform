import { useQuery } from '@tanstack/react-query';
import { LayoutGrid, ReceiptText, Timer, Wallet } from 'lucide-react';
import { useAuth } from '@/modules/auth/AuthContext';
import { getDashboard, getProfile } from '@/shared/api/managementApi';
import { Button, PageHeader, StatCard } from '@/shared/components/ui';
import { money } from '@/shared/store/workspace';

export function DashboardPage() {
  const { session } = useAuth();
  const profile = useQuery({ queryKey: ['profile', session?.tenantId, session?.username], queryFn: getProfile, enabled: !!session });
  const canView = profile.data?.roles?.some(role => ['ROLE_BUSINESS_OWNER', 'ROLE_BRANCH_MANAGER'].includes(role)) ?? false;
  const branchId = session?.activeBranchId;
  const summary = useQuery({ queryKey: ['dashboard', session?.tenantId, branchId], queryFn: () => getDashboard(branchId!), enabled: !!branchId && canView });

  return <div className="stack">
    <PageHeader title="Tổng quan kinh doanh" description="Số liệu của chi nhánh đang chọn." />
    {profile.isPending && <output className="panel block p-6">Đang kiểm tra quyền truy cập…</output>}
    {profile.isError && <div role="alert" className="panel p-6">Không thể kiểm tra quyền: {profile.error.message} <Button variant="secondary" onClick={() => { void profile.refetch(); }}>Thử lại</Button></div>}
    {profile.isSuccess && !canView && <p className="panel p-6">Tổng quan doanh thu chỉ dành cho chủ doanh nghiệp và quản lý chi nhánh.</p>}
    {canView && !branchId && <p className="panel p-6">Tài khoản chưa được cấp quyền cho chi nhánh nào.</p>}
    {canView && branchId && summary.isPending && <output className="panel block p-6">Đang tải số liệu…</output>}
    {canView && summary.isError && <div role="alert" className="panel p-6">Không thể tải tổng quan: {summary.error.message} <Button variant="secondary" onClick={() => { void summary.refetch(); }}>Thử lại</Button></div>}
    {canView && summary.data && <>
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-slate-500">
        <span>Cập nhật lúc {new Date(summary.data.fetchedAt).toLocaleString('vi-VN')} · Doanh thu tính theo giờ Việt Nam.</span>
        <Button variant="secondary" size="sm" disabled={summary.isFetching} onClick={() => { void summary.refetch(); }}>{summary.isFetching ? 'Đang cập nhật…' : 'Làm mới'}</Button>
      </div>
      <div className="metric-grid dashboard-metrics">
        <StatCard label="Doanh thu hôm nay" value={money(Number(summary.data.revenue))} icon={Wallet} detail={<span>Thanh toán thành công</span>} />
        <StatCard label="Đơn hoàn tất hôm nay" value={summary.data.completed} icon={ReceiptText} tone="blue" detail={<span>Đơn có thanh toán thành công</span>} />
        <StatCard label="Bàn / phòng đang sử dụng" value={`${summary.data.occupied} / ${summary.data.resources}`} icon={LayoutGrid} tone="amber" detail={<span>Tài nguyên tại chi nhánh</span>} />
        <StatCard label="Chờ thanh toán" value={summary.data.pending} icon={Timer} tone="purple" detail={<span>Đơn đang chờ thanh toán</span>} />
      </div>
      {summary.data.completed === 0 && summary.data.resources === 0 && summary.data.pending === 0 && <p className="panel p-6">Chi nhánh chưa có dữ liệu vận hành. Số liệu sẽ xuất hiện khi có bàn/phòng và giao dịch.</p>}
    </>}
  </div>;
}
