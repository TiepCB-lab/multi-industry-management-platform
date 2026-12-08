import { useQuery } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { Badge, Button, EmptyState, PageHeader } from '@/shared/components/ui';
import { AUDIT_ACTION_LABELS, formatAdminDate, listAdminAudit } from './adminApi';

const PAGE_SIZE = 20;

const OUTCOME_BADGE: Record<string, { label: string; tone: 'green' | 'red' | 'amber' | 'neutral' }> = {
  SUCCESS: { label: 'Thành công', tone: 'green' },
  FAILURE: { label: 'Thất bại', tone: 'amber' },
  DENIED: { label: 'Từ chối quyền', tone: 'red' },
};

function formatMetaValue(value: unknown): string {
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  return JSON.stringify(value);
}

export function AdminAuditPage() {
  const [action, setAction] = useState('');
  const [outcome, setOutcome] = useState('');
  const [page, setPage] = useState(0);

  const query = useQuery({
    queryKey: ['admin-audit', action, outcome, page],
    queryFn: () => listAdminAudit({ action, outcome, page, size: PAGE_SIZE }),
  });

  const data = query.data;
  const items = data?.items ?? [];

  return (
    <div className="stack">
      <PageHeader
        eyebrow="KIỂM TOÁN HỆ THỐNG"
        title="Nhật ký quản trị"
        description="Ghi nhận các thao tác quản trị nền tảng và truy cập bị từ chối. Không lưu mật khẩu, token hoặc dữ liệu kinh doanh."
        actions={
          <Button variant="secondary" onClick={() => { void query.refetch(); }} disabled={query.isFetching}>
            <RefreshCw size={15} /> {query.isFetching ? 'Đang tải…' : 'Làm mới'}
          </Button>
        }
      />

      <section className="panel">
        <div className="toolbar flex-wrap">
          <div className="filters">
            <select
              aria-label="Lọc theo hành động"
              className="select"
              style={{ width: 230 }}
              value={action}
              onChange={(e) => { setAction(e.target.value); setPage(0); }}
            >
              <option value="">Tất cả hành động</option>
              {Object.entries(AUDIT_ACTION_LABELS).map(([key, label]) => (
                <option key={key} value={key}>{label}</option>
              ))}
            </select>
            <select
              aria-label="Lọc theo kết quả"
              className="select"
              style={{ width: 170 }}
              value={outcome}
              onChange={(e) => { setOutcome(e.target.value); setPage(0); }}
            >
              <option value="">Tất cả kết quả</option>
              <option value="SUCCESS">Thành công</option>
              <option value="FAILURE">Thất bại</option>
              <option value="DENIED">Từ chối quyền</option>
            </select>
          </div>
        </div>

        {query.isPending && <p className="p-6 muted">Đang tải nhật ký quản trị…</p>}

        {query.isError && (
          <div className="p-6 stack" role="alert">
            <p className="text-rose-700 m-0">
              {query.error instanceof Error ? query.error.message : 'Không thể tải nhật ký quản trị.'}
            </p>
            <div><Button variant="secondary" onClick={() => { void query.refetch(); }}>Thử lại</Button></div>
          </div>
        )}

        {data && items.length === 0 && (
          <EmptyState
            title="Chưa có bản ghi nhật ký"
            description="Các thao tác tạo doanh nghiệp, quản lý Owner và thay đổi trạng thái sẽ được ghi nhận tại đây."
          />
        )}

        {data && items.length > 0 && (
          <>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Thời gian</th>
                    <th>Người thực hiện</th>
                    <th>Hành động</th>
                    <th>Đối tượng</th>
                    <th>Kết quả</th>
                    <th>Chi tiết an toàn</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((entry) => {
                    const metaEntries = Object.entries(entry.metadata ?? {});
                    const outcomeMeta = OUTCOME_BADGE[entry.outcome] ?? { label: entry.outcome, tone: 'neutral' as const };
                    return (
                      <tr key={entry.id}>
                        <td>{formatAdminDate(entry.createdAt)}</td>
                        <td>{entry.actorUsername ? `@${entry.actorUsername}` : 'Hệ thống'}</td>
                        <td>{AUDIT_ACTION_LABELS[entry.action] ?? entry.action}</td>
                        <td>
                          <span className="cell-main">{entry.targetType}</span>
                          {entry.targetId && <span className="cell-sub">{entry.targetId.slice(0, 8)}…</span>}
                        </td>
                        <td><Badge tone={outcomeMeta.tone}>{outcomeMeta.label}</Badge></td>
                        <td style={{ whiteSpace: 'normal', maxWidth: 320 }}>
                          {metaEntries.length > 0
                            ? metaEntries.map(([k, v]) => `${k}: ${formatMetaValue(v)}`).join(' · ')
                            : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between px-5 py-4 border-t" style={{ borderColor: 'var(--rule)' }}>
              <span className="muted text-xs">
                Trang {data.page + 1} / {Math.max(1, data.totalPages)} ({data.totalElements} bản ghi)
              </span>
              <div className="flex gap-2">
                <Button variant="secondary" size="sm" disabled={page <= 0} onClick={() => setPage((p) => Math.max(0, p - 1))}>Trước</Button>
                <Button variant="secondary" size="sm" disabled={page + 1 >= data.totalPages} onClick={() => setPage((p) => p + 1)}>Sau</Button>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
