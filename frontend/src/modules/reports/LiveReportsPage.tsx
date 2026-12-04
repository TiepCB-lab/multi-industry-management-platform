import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/modules/auth/AuthContext';
import { getProfile } from '@/shared/api/managementApi';
import { Button, PageHeader } from '@/shared/components/ui';
import { reportsApi } from './reportsApi';

const localDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const money = (n: number) => `${Number(n).toLocaleString('vi-VN')} đ`;

export function LiveReportsPage() {
  const { session } = useAuth();
  const branch = session?.activeBranchId;
  const [end, setEnd] = useState(() => localDate(new Date()));
  const [start, setStart] = useState(() => { const day = new Date(); day.setDate(day.getDate() - 29); return localDate(day); });
  const profile = useQuery({ queryKey: ['profile', session?.tenantId, session?.username], queryFn: getProfile, enabled: !!session });
  const allowed = profile.data?.roles?.some(role => ['ROLE_BUSINESS_OWNER', 'ROLE_BRANCH_MANAGER'].includes(role)) ?? false;
  const valid = !!start && !!end && start <= end;
  const revenue = useQuery({ queryKey: ['report-revenue', session?.tenantId, branch, start, end], queryFn: () => reportsApi.getDailyRevenue(branch!, start, end), enabled: !!branch && allowed && valid, retry: false });
  const products = useQuery({ queryKey: ['report-products', session?.tenantId, branch, start, end], queryFn: () => reportsApi.getTopProducts(branch!, start, end), enabled: !!branch && allowed && valid, retry: false });
  const resources = useQuery({ queryKey: ['report-resources', session?.tenantId, branch, start, end], queryFn: () => reportsApi.getResourceUtilization(branch!, start, end), enabled: !!branch && allowed && valid, retry: false });
  return <div className="stack">
    <PageHeader title="Báo cáo & phân tích" description="Báo cáo của chi nhánh đang chọn." />
    {profile.isPending && <p>Đang kiểm tra quyền…</p>}
    {profile.isError && <p role="alert">Không kiểm tra được quyền. <Button variant="secondary" onClick={() => void profile.refetch()}>Thử lại</Button></p>}
    {profile.isSuccess && !allowed && <p className="panel p-6">Báo cáo dành cho chủ doanh nghiệp và quản lý chi nhánh.</p>}
    {allowed && !branch && <p className="panel p-6">Chọn chi nhánh để xem báo cáo.</p>}
    {allowed && branch && <>
      <div className="panel p-6"><p>Dữ liệu báo cáo được cập nhật theo từng đợt và có thể chưa bao gồm giao dịch mới nhất.</p><div className="flex flex-wrap gap-3 mt-4"><label className="field"><span className="label">Từ ngày</span><input type="date" className="input" value={start} onChange={e => setStart(e.target.value)} /></label><label className="field"><span className="label">Đến ngày</span><input type="date" className="input" value={end} onChange={e => setEnd(e.target.value)} /></label></div>{!valid && <p role="alert">Chọn khoảng ngày hợp lệ.</p>}</div>
      {valid && <>
        <section className="panel p-6"><h2 className="panel-title">Doanh thu theo ngày</h2>{revenue.isPending && <p>Đang tải doanh thu…</p>}{revenue.isError && <p role="alert">Không tải được doanh thu. <Button variant="secondary" size="sm" onClick={() => void revenue.refetch()}>Thử lại</Button></p>}{revenue.isSuccess && (revenue.data.length ? <div className="table-wrap"><table className="data-table"><thead><tr><th>Ngày</th><th>Doanh thu</th><th>Đơn hoàn tất</th><th>Đơn hủy</th></tr></thead><tbody>{revenue.data.map(row => <tr key={row.date}><td>{row.date}</td><td>{money(row.totalRevenue)}</td><td>{row.completedOrdersCount}</td><td>{row.cancelledOrdersCount}</td></tr>)}</tbody></table></div> : <p>Chưa có số liệu trong khoảng ngày này.</p>)}</section>
        <section className="panel p-6"><h2 className="panel-title">Sản phẩm bán chạy</h2>{products.isPending && <p>Đang tải sản phẩm…</p>}{products.isError && <p role="alert">Không tải được sản phẩm. <Button variant="secondary" size="sm" onClick={() => void products.refetch()}>Thử lại</Button></p>}{products.isSuccess && (products.data.length ? <div className="table-wrap"><table className="data-table"><thead><tr><th>Sản phẩm</th><th>Số lượng</th><th>Doanh thu</th></tr></thead><tbody>{products.data.map(row => <tr key={row.productId}><td>{row.productName}</td><td>{row.quantitySold}</td><td>{money(row.totalRevenue)}</td></tr>)}</tbody></table></div> : <p>Chưa có số liệu sản phẩm trong khoảng ngày này.</p>)}</section>
        <section className="panel p-6"><h2 className="panel-title">Sử dụng bàn / phòng</h2>{resources.isPending && <p>Đang tải số liệu…</p>}{resources.isError && <p role="alert">Không tải được số liệu sử dụng. <Button variant="secondary" size="sm" onClick={() => void resources.refetch()}>Thử lại</Button></p>}{resources.isSuccess && (resources.data.length ? <div className="table-wrap"><table className="data-table"><thead><tr><th>Bàn / phòng</th><th>Giờ sử dụng</th><th>Tỷ lệ sử dụng</th><th>Số phiên</th></tr></thead><tbody>{resources.data.map(row => <tr key={row.resourceId}><td>{row.resourceName}</td><td>{Number(row.totalOccupiedHours).toLocaleString('vi-VN')}</td><td>{Number(row.occupancyRatePercentage).toLocaleString('vi-VN')}%</td><td>{row.sessionCount}</td></tr>)}</tbody></table></div> : <p>Chưa có số liệu sử dụng trong khoảng ngày này.</p>)}</section>
      </>}
    </>}
  </div>;
}
