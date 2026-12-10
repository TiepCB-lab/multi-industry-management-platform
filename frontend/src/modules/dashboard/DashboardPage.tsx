import { useQuery } from '@tanstack/react-query';
import { Banknote, CreditCard, Landmark, LayoutGrid, ReceiptText, Timer, Wallet } from 'lucide-react';
import { useAuth } from '@/modules/auth/AuthContext';
import { getDashboard, getProfile } from '@/shared/api/managementApi';
import { Button, PageHeader, StatCard } from '@/shared/components/ui';
import { Link } from 'react-router-dom';
import { useState } from 'react';
import { getAllowedResourceType, listResources } from '@/modules/resources/resourcesApi';
import { reportsApi } from '@/modules/reports/reportsApi';
import { BarChartPanel, dateRange, DonutChart, formatMoney, Freshness, PAYMENT_METHOD_COLORS, RevenueBreakdownNotice, RevenueChart, sumRevenue } from '@/modules/reports/analyticsUi';

export function DashboardPage() {
  const { session } = useAuth();
  const profile = useQuery({ queryKey: ['profile', session?.tenantId, session?.username], queryFn: getProfile, enabled: !!session });
  const canView = profile.data?.roles?.some(role => ['ROLE_BUSINESS_OWNER', 'ROLE_BRANCH_MANAGER'].includes(role)) ?? false;
  const branchId = session?.activeBranchId;
  const summary = useQuery({ queryKey: ['dashboard', session?.tenantId, branchId], queryFn: () => getDashboard(branchId!), enabled: !!branchId && canView });
  const [period, setPeriod] = useState<'7' | '30'>('7');
  const range = dateRange(period);
  const enabled = !!branchId && canView;
  const resources = useQuery({ queryKey: ['resources', session?.tenantId, branchId], queryFn: () => listResources(branchId!), enabled, retry: false });
  const industry = useQuery({ queryKey: ['allowed-resource-type', session?.tenantId], queryFn: getAllowedResourceType, enabled, retry: false });
  const revenue = useQuery({ queryKey: ['report-revenue', session?.tenantId, branchId, range.start, range.end], queryFn: () => reportsApi.getDailyRevenue(branchId!, range.start, range.end), enabled, retry: false });
  const products = useQuery({ queryKey: ['report-products', session?.tenantId, branchId, range.start, range.end, 5], queryFn: () => reportsApi.getTopProducts(branchId!, range.start, range.end, 5), enabled, retry: false });
  const totals = sumRevenue(revenue.data ?? []);
  const statusNames = { AVAILABLE: 'Sẵn sàng', OCCUPIED: 'Đang sử dụng', RESERVED: 'Đã đặt', MAINTENANCE: 'Bảo trì' };
  const statusData = Object.entries(statusNames).map(([key, name]) => ({ name, value: resources.data?.filter(item => item.status === key).length ?? 0 }));
  const todayCash = Number(summary.data?.cashRevenue ?? 0);
  const todayCashCount = Number(summary.data?.cashCount ?? 0);
  const todayTransfer = Number(summary.data?.transferRevenue ?? 0);
  const todayTransferCount = Number(summary.data?.transferCount ?? 0);
  const todayCard = Number(summary.data?.cardRevenue ?? 0);
  const todayCardCount = Number(summary.data?.cardCount ?? 0);
  const todayMethodsTotal = todayCash + todayTransfer + todayCard;
  const todayMethodSlices = [
    { name: 'Tiền mặt', value: todayCash },
    { name: 'Chuyển khoản', value: todayTransfer },
    { name: 'Thẻ', value: todayCard },
  ];

  return <div className="stack">
    <PageHeader title="Tổng quan kinh doanh" description="Số liệu của chi nhánh đang chọn." />
    {profile.isPending && <output className="panel block p-6">Đang kiểm tra quyền truy cập…</output>}
    {profile.isError && <div role="alert" className="panel p-6">Không thể kiểm tra quyền: {profile.error.message} <Button variant="secondary" onClick={() => { void profile.refetch(); }}>Thử lại</Button></div>}
    {profile.isSuccess && !canView && <p className="panel p-6">Tổng quan doanh thu chỉ dành cho chủ doanh nghiệp và quản lý chi nhánh.</p>}
    {canView && !branchId && <p className="panel p-6">Tài khoản chưa được cấp quyền cho chi nhánh nào.</p>}
    {canView && branchId && summary.isPending && <output className="panel block p-6">Đang tải số liệu…</output>}
    {canView && summary.isError && <div role="alert" className="panel p-6">Không thể tải tổng quan: {summary.error.message} <Button variant="secondary" onClick={() => { void summary.refetch(); }}>Thử lại</Button></div>}
    {canView && summary.isSuccess && summary.data && <>
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-slate-500">
        <span>Cập nhật lúc {new Date(summary.data.fetchedAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })} · Doanh thu tính theo giờ Việt Nam.</span>
        <Button variant="secondary" size="sm" disabled={summary.isFetching} onClick={() => { void summary.refetch(); }}>{summary.isFetching ? 'Đang cập nhật…' : 'Làm mới'}</Button>
      </div>
      <div className="metric-grid dashboard-metrics">
        <StatCard label="Doanh thu hôm nay" value={formatMoney(Number(summary.data.revenue))} icon={Wallet} detail={<span>Thanh toán thành công</span>} />
        <StatCard label="Đơn hoàn tất hôm nay" value={summary.data.completed} icon={ReceiptText} tone="blue" detail={<span>Đơn có thanh toán thành công</span>} />
        <StatCard label="Bàn / phòng đang sử dụng" value={`${summary.data.occupied} / ${summary.data.resources}`} icon={LayoutGrid} tone="amber" detail={<span>Tài nguyên tại chi nhánh</span>} />
        <StatCard label="Chờ thanh toán" value={summary.data.pending} icon={Timer} tone="purple" detail={<span>Đơn đang chờ thanh toán</span>} />
      </div>
      <section className="panel p-6 stack">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="panel-title">Chốt sổ hôm nay theo hình thức thanh toán</h2>
            <p className="muted text-sm">Số liệu thực tế theo thanh toán thành công hôm nay (giờ Việt Nam).</p>
          </div>
          <Link className="button button-secondary button-sm" to="/reports">Đối soát nhiều ngày</Link>
        </div>
        <div className="grid gap-4 lg:grid-cols-2 items-center">
          <div className="reconcile-list">
            <div className="reconcile-row">
              <div className="reconcile-row-left">
                <span className="stat-icon stat-icon-green"><Banknote size={17} strokeWidth={1.8} /></span>
                <div><strong>Tiền mặt</strong><small>{todayCashCount} lượt thanh toán</small></div>
              </div>
              <span className="reconcile-row-amount">{formatMoney(todayCash)}</span>
            </div>
            <div className="reconcile-row">
              <div className="reconcile-row-left">
                <span className="stat-icon stat-icon-blue"><Landmark size={17} strokeWidth={1.8} /></span>
                <div><strong>Chuyển khoản</strong><small>{todayTransferCount} lượt thanh toán</small></div>
              </div>
              <span className="reconcile-row-amount">{formatMoney(todayTransfer)}</span>
            </div>
            <div className="reconcile-row">
              <div className="reconcile-row-left">
                <span className="stat-icon stat-icon-amber"><CreditCard size={17} strokeWidth={1.8} /></span>
                <div><strong>Thẻ</strong><small>{todayCardCount} lượt thanh toán</small></div>
              </div>
              <span className="reconcile-row-amount">{formatMoney(todayCard)}</span>
            </div>
          </div>
          <div className="min-w-0">
            {todayMethodsTotal > 0 ? (
              <DonutChart currency rows={todayMethodSlices} palette={PAYMENT_METHOD_COLORS} />
            ) : (
              <p className="muted text-sm text-center py-8">Hôm nay chưa có giao dịch thanh toán thành công để hiển thị biểu đồ.</p>
            )}
          </div>
        </div>
      </section>
      {summary.data.completed === 0 && summary.data.resources === 0 && summary.data.pending === 0 && <p className="panel p-6">Chi nhánh chưa có dữ liệu vận hành. Số liệu sẽ xuất hiện khi có bàn/phòng và giao dịch.</p>}
    </>}
    {enabled && <>
      <section className="dashboard-analysis" aria-labelledby="dashboard-analysis-title">
      <div className="dashboard-analysis-header">
        <div><h2 id="dashboard-analysis-title" className="panel-title">Phân tích hoạt động</h2><Freshness enabled={enabled} tenantId={session?.tenantId} /></div>
        <div className="dashboard-analysis-filter" role="group" aria-label="Khoảng thời gian doanh thu và sản phẩm">
          <span>Khoảng thời gian doanh thu và sản phẩm</span>
          <div className="flex gap-2"><Button variant={period === '7' ? 'primary' : 'secondary'} size="sm" aria-pressed={period === '7'} onClick={() => setPeriod('7')}>7 ngày</Button><Button variant={period === '30' ? 'primary' : 'secondary'} size="sm" aria-pressed={period === '30'} onClick={() => setPeriod('30')}>30 ngày</Button></div>
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="panel p-6 min-w-0"><h3 className="panel-title">Xu hướng doanh thu</h3><p className="muted text-sm">Báo cáo tổng hợp · {period} ngày gần nhất</p>{revenue.isPending && <p>Đang tải doanh thu…</p>}{revenue.isError && <p role="alert">Không tải được doanh thu. <Button variant="secondary" size="sm" onClick={() => void revenue.refetch()}>Thử lại</Button></p>}{revenue.isSuccess && (revenue.data.length ? <RevenueChart rows={revenue.data} /> : <p className="muted mt-4">Chưa có số liệu trong khoảng ngày này.</p>)}</section>
        <section className="panel p-6 min-w-0"><h3 className="panel-title">Trạng thái bàn / phòng</h3><p className="muted text-sm">Trạng thái vận hành hiện tại</p>{resources.isPending && <p>Đang tải trạng thái…</p>}{resources.isError && <p role="alert">Không tải được trạng thái. <Button variant="secondary" size="sm" onClick={() => void resources.refetch()}>Thử lại</Button></p>}{resources.isSuccess && (resources.data.length ? <><DonutChart rows={statusData} /><ul className="status-summary-list">{statusData.map(item => <li key={item.name}><span>{item.name}:</span><strong>{item.value}</strong></li>)}</ul></> : <p className="muted mt-4">Chi nhánh chưa có bàn/phòng.</p>)}</section>
        {industry.isSuccess && industry.data !== 'TABLE_FNB' && <section className="panel p-6 min-w-0"><h3 className="panel-title">Cơ cấu doanh thu</h3><p className="muted text-sm">Tiền món và tiền giờ · báo cáo tổng hợp</p>{revenue.isPending && <p>Đang tải cơ cấu…</p>}{revenue.isError && <p role="alert">Không tải được cơ cấu doanh thu.</p>}{revenue.isSuccess && (revenue.data.length && totals.product + totals.time > 0 ? <><DonutChart currency rows={[{ name: 'Tiền món', value: totals.product }, { name: 'Tiền giờ', value: totals.time }]} /><p className="muted text-sm">Tiền món {formatMoney(totals.product)} · Tiền giờ {formatMoney(totals.time)}</p><RevenueBreakdownNotice total={totals.revenue} product={totals.product} time={totals.time} /></> : <p className="muted mt-4">Chưa có dữ liệu cơ cấu doanh thu.</p>)}</section>}
        <section className="panel p-6 min-w-0"><h3 className="panel-title">Top 5 sản phẩm</h3><p className="muted text-sm">Theo doanh thu · báo cáo tổng hợp</p>{products.isPending && <p>Đang tải sản phẩm…</p>}{products.isError && <p role="alert">Không tải được sản phẩm. <Button variant="secondary" size="sm" onClick={() => void products.refetch()}>Thử lại</Button></p>}{products.isSuccess && (products.data.length ? <BarChartPanel currency valueLabel="Doanh thu" rows={products.data.map(item => ({ name: item.productName, value: Number(item.totalRevenue) }))} /> : <p className="muted mt-4">Chưa có sản phẩm bán trong khoảng ngày này.</p>)}</section>
      </div>
      </section>
      <section className="panel p-6"><h2 className="panel-title">Truy cập nhanh</h2><div className="flex flex-wrap gap-3 mt-4"><Link className="button button-secondary" to="/resources">Quản lý bàn / phòng</Link><Link className="button button-secondary" to="/orders">Bán hàng & đơn hàng</Link>{industry.isSuccess && industry.data !== 'TABLE_FNB' && <Link className="button button-secondary" to="/sessions">Phiên sử dụng</Link>}<Link className="button button-secondary" to="/reports">Xem báo cáo</Link></div></section>
    </>}
  </div>;
}
