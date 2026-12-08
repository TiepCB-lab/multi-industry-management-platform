import { useQuery } from '@tanstack/react-query';
import { Activity, Clock, Database, Layers, RefreshCw } from 'lucide-react';
import { Badge, Button, PageHeader, StatCard } from '@/shared/components/ui';
import { formatAdminDate, getAdminHealth } from './adminApi';

function formatUptime(seconds: number): string {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m ${seconds % 60}s`;
}

export function AdminHealthPage() {
  const query = useQuery({
    queryKey: ['admin-health'],
    queryFn: getAdminHealth,
  });

  const data = query.data;

  return (
    <div className="stack">
      <PageHeader
        eyebrow="VẬN HÀNH NỀN TẢNG"
        title="Tình trạng hệ thống"
        description="Kiểm tra nhanh khả năng kết nối cơ sở dữ liệu, phiên bản migration và thời gian hoạt động (không hiển thị thông tin nhạy cảm)."
        actions={
          <Button variant="secondary" onClick={() => { void query.refetch(); }} disabled={query.isFetching}>
            <RefreshCw size={15} /> {query.isFetching ? 'Đang kiểm tra…' : 'Kiểm tra lại'}
          </Button>
        }
      />

      {query.isPending && <div className="panel p-6 muted">Đang kiểm tra tình trạng hệ thống…</div>}

      {query.isError && (
        <div className="panel p-6 stack" role="alert">
          <p className="text-rose-700 m-0">
            {query.error instanceof Error ? query.error.message : 'Không thể kiểm tra tình trạng hệ thống.'}
          </p>
          <div><Button variant="secondary" onClick={() => { void query.refetch(); }}>Thử lại</Button></div>
        </div>
      )}

      {data && (
        <section className="metric-grid" aria-label="Tình trạng dịch vụ">
          <StatCard
            label="Trạng thái nền tảng"
            value={<Badge tone={data.status === 'UP' ? 'green' : 'red'}>{data.status}</Badge>}
            detail={`Kiểm tra lúc ${formatAdminDate(data.checkedAt)}`}
            icon={Activity}
            tone="green"
          />
          <StatCard
            label="Cơ sở dữ liệu PostgreSQL"
            value={<Badge tone={data.databaseStatus === 'UP' ? 'green' : 'red'}>{data.databaseStatus}</Badge>}
            detail="Kết nối kiểm tra trực tiếp"
            icon={Database}
            tone="blue"
          />
          <StatCard
            label="Phiên bản schema (Flyway)"
            value={data.latestMigrationVersion}
            detail={`${data.appliedMigrations} migration đã áp dụng thành công`}
            icon={Layers}
            tone="green"
          />
          <StatCard
            label="Thời gian hoạt động"
            value={formatUptime(data.uptimeSeconds)}
            detail="Tính từ lần khởi động backend gần nhất"
            icon={Clock}
            tone="amber"
          />
        </section>
      )}
    </div>
  );
}
