import { useQuery } from '@tanstack/react-query';
import { Activity, Building2, GitBranch, RefreshCw, ShieldCheck, UserCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Button, PageHeader, StatCard } from '@/shared/components/ui';
import { getAdminDashboard, INDUSTRY_LABELS } from './adminApi';

export function AdminDashboardPage() {
  const query = useQuery({
    queryKey: ['admin-dashboard'],
    queryFn: getAdminDashboard,
  });

  const data = query.data;
  const industryRows = data
    ? Object.entries(data.tenantsByIndustry).map(([key, count]) => ({
        key,
        name: INDUSTRY_LABELS[key] ?? key,
        count,
      }))
    : [];

  return (
    <div className="dashboard-page">
      <PageHeader
        eyebrow="QUẢN TRỊ NỀN TẢNG"
        title="Tổng quan hệ thống"
        description="Theo dõi quy mô doanh nghiệp khách hàng, tài khoản chủ doanh nghiệp và hoạt động quản trị nền tảng."
        actions={
          <div className="flex items-center gap-2">
            <Button variant="secondary" onClick={() => { void query.refetch(); }} disabled={query.isFetching}>
              <RefreshCw size={15} /> {query.isFetching ? 'Đang tải…' : 'Làm mới'}
            </Button>
            <Link to="/admin/tenants" className="button button-primary">
              Quản lý doanh nghiệp
            </Link>
          </div>
        }
      />

      {query.isPending && <div className="panel p-6 muted">Đang tải dữ liệu tổng quan nền tảng…</div>}

      {query.isError && (
        <div className="panel p-6 stack" role="alert">
          <p className="text-rose-700 m-0">
            {query.error instanceof Error ? query.error.message : 'Không thể tải dữ liệu tổng quan.'}
          </p>
          <div>
            <Button variant="secondary" onClick={() => { void query.refetch(); }}>Thử lại</Button>
          </div>
        </div>
      )}

      {data && (
        <>
          <section className="metric-grid" aria-label="Chỉ số nền tảng">
            <StatCard
              label="Doanh nghiệp khách hàng"
              value={data.totalTenants}
              detail={`${data.activeTenants} hoạt động · ${data.suspendedTenants} đình chỉ · ${data.closedTenants} đã đóng`}
              icon={Building2}
              tone="green"
            />
            <StatCard
              label="Chủ doanh nghiệp (Owner)"
              value={data.totalOwners}
              detail={`${data.activeOwners} hoạt động · ${data.inactiveOwners} ngừng · ${data.lockedOwners} tạm khóa`}
              icon={UserCheck}
              tone="blue"
            />
            <StatCard
              label="Chi nhánh trên nền tảng"
              value={data.totalBranches}
              detail={`${data.activeBranches} chi nhánh đang hoạt động`}
              icon={GitBranch}
              tone="green"
            />
            <StatCard
              label="Sự kiện quản trị (24 giờ)"
              value={data.recentAuditCount24h}
              detail={<Link to="/admin/audit" className="text-link">Xem nhật ký quản trị →</Link>}
              icon={ShieldCheck}
              tone="amber"
            />
          </section>

          <div className="dashboard-middle">
            <section className="panel">
              <div className="panel-header">
                <div>
                  <h2 className="panel-title">Phân bổ doanh nghiệp theo ngành</h2>
                  <p className="muted">Chỉ tính doanh nghiệp khách hàng, không bao gồm không gian hệ thống.</p>
                </div>
              </div>
              <div className="px-5 pb-5" style={{ height: 260 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={industryRows} margin={{ top: 10, right: 16, left: 0, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#edf1ee" />
                    <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#4d6255' }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#4d6255' }} />
                    <Tooltip formatter={(val) => [`${Number(val ?? 0)} doanh nghiệp`, 'Số lượng']} />
                    <Bar dataKey="count" fill="#13795b" radius={[6, 6, 0, 0]} maxBarSize={64} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="panel">
              <div className="panel-header">
                <div>
                  <h2 className="panel-title">Trạng thái vòng đời & lối tắt</h2>
                  <p className="muted">Phạm vi quản trị độc lập dữ liệu kinh doanh của khách hàng.</p>
                </div>
              </div>
              <div className="px-5 pb-5 stack" style={{ gap: 12 }}>
                <div className="summary-line"><span>Đang hoạt động</span><strong>{data.activeTenants}</strong></div>
                <div className="summary-line"><span>Tạm đình chỉ</span><strong>{data.suspendedTenants}</strong></div>
                <div className="summary-line"><span>Đã đóng</span><strong>{data.closedTenants}</strong></div>
                <div className="divider my-1" />
                <div className="flex flex-wrap gap-2">
                  <Link to="/admin/tenants" className="button button-secondary button-sm">Danh sách doanh nghiệp</Link>
                  <Link to="/admin/owners" className="button button-secondary button-sm">Quản lý Owner</Link>
                  <Link to="/admin/health" className="button button-secondary button-sm"><Activity size={14} /> Tình trạng hệ thống</Link>
                </div>
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
