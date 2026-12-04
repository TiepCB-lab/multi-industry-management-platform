import { useEffect, useState, type SubmitEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useReducer, useState, type SyntheticEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/modules/auth/AuthContext';
import { getAllowedResourceType, listResources } from '@/modules/resources/resourcesApi';
import { getProfile, listTimePricingPolicies } from '@/shared/api/managementApi';
import { Button, EmptyState, Modal, PageHeader } from '@/shared/components/ui';
import { cancelSession, endSession, listSessions, parsePricingSnapshot, startSession, type SessionDto } from './sessionsApi';

const statusLabel = { ACTIVE: 'Đang sử dụng', COMPLETED: 'Đã kết thúc', CANCELLED: 'Đã hủy' } as const;
export function SessionsPage() {
  const { session } = useAuth();
  const branchId = session?.activeBranchId;
  if (!session || !branchId) return <EmptyState title="Chưa chọn chi nhánh" description="Chọn chi nhánh để xem phiên sử dụng." />;
  return <SessionWorkspace key={`${session.tenantId}:${branchId}`} tenantId={session.tenantId} branchId={branchId} username={session.username} />;
}

function SessionWorkspace({ tenantId, branchId, username }: Readonly<{ tenantId: string; branchId: string; username: string }>) {
  const client = useQueryClient();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const industry = useQuery({ queryKey: ['allowed-resource-type', tenantId], queryFn: getAllowedResourceType, retry: false });
  const entertainment = industry.data === 'TABLE_BILLIARDS' || industry.data === 'ROOM_KARAOKE';
  const sessions = useQuery({ queryKey: ['sessions', tenantId, branchId], queryFn: () => listSessions(branchId), retry: false, enabled: entertainment });
  const resources = useQuery({ queryKey: ['resources', tenantId, branchId], queryFn: () => listResources(branchId), retry: false, enabled: entertainment });
  const policies = useQuery({ queryKey: ['time-pricing-policies', tenantId], queryFn: listTimePricingPolicies, retry: false, enabled: entertainment });
  const profile = useQuery({ queryKey: ['profile', tenantId, username], queryFn: getProfile });
  const canCancel = profile.data?.roles?.some(role => ['ROLE_BUSINESS_OWNER', 'ROLE_BRANCH_MANAGER'].includes(role)) ?? false;
  const [selectedId, setSelectedId] = useState(searchParams.get('session') ?? '');
  const [creating, setCreating] = useState(false);
  const [resourceId, setResourceId] = useState('');
  const [policyId, setPolicyId] = useState('');
  const [confirm, setConfirm] = useState<'end' | 'cancel' | null>(null);
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(timer); }, []);
  const selected = sessions.data?.find(item => item.id === selectedId);
  const selectedPrice = parsePricingSnapshot(selected?.pricingSnapshot);
  const noun = industry.data === 'ROOM_KARAOKE' ? 'phòng' : 'bàn';
  const refresh = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: ['sessions', tenantId, branchId] }),
      client.invalidateQueries({ queryKey: ['order-session', tenantId, branchId] }),
      client.invalidateQueries({ queryKey: ['resources', tenantId, branchId] }),
      client.invalidateQueries({ queryKey: ['orders', tenantId, branchId] }),
      client.invalidateQueries({ queryKey: ['dashboard', tenantId, branchId] }),
    ]);
  };
  const start = useMutation({
    mutationFn: () => startSession({ branchId, resourceId, pricingPolicyId: policyId }),
    onSuccess: async value => { setCreating(false); setResourceId(''); setPolicyId(''); setSelectedId(value.id); await refresh(); },
    onError: () => { void refresh(); },
  });
  const change = useMutation({
    mutationFn: (kind: 'end' | 'cancel') => kind === 'end' ? endSession(selected!.id) : cancelSession(selected!.id),
    onSuccess: async () => { setConfirm(null); await refresh(); },
    onError: () => { void refresh(); },
  });
  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (resourceId && policyId && policies.data?.some(policy => policy.id === policyId && policy.active) && !start.isPending) start.mutate();
  }
  function duration(item: SessionDto) {
    const end = item.status === 'ACTIVE' ? now : item.endTime ? new Date(item.endTime).getTime() : null;
    if (end === null) return `${item.durationMinutes ?? 0} phút`;
    const seconds = Math.max(0, Math.floor((end - new Date(item.startTime).getTime()) / 1000));
    return `${String(Math.floor(seconds / 3600)).padStart(2, '0')}:${String(Math.floor(seconds % 3600 / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  }
  const available = resources.data?.filter(item => item.resourceType === industry.data && item.status === 'AVAILABLE') ?? [];
  if (industry.isSuccess && !entertainment) return <EmptyState title="Không sử dụng phiên tính giờ" description="Doanh nghiệp F&B quản lý hoạt động tại Bán hàng và đơn hàng." />;
  return <div className="stack">
    <PageHeader title="Phiên sử dụng" description="Theo dõi phiên của chi nhánh đang chọn." actions={entertainment ? <Button onClick={() => { start.reset(); setResourceId(''); setPolicyId(''); void policies.refetch(); setCreating(true); }}>+ Mở phiên</Button> : undefined} />
    {industry.isError && <div role="alert" className="panel p-5">Không xác định được ngành: {industry.error.message} <Button variant="secondary" onClick={() => void industry.refetch()}>Thử lại</Button></div>}
    {industry.isSuccess && !entertainment && <p className="panel p-5">Ngành này không sử dụng phiên tính giờ.</p>}
    <div className="order-workspace">
      <section className="panel"><div className="panel-header"><h2 className="panel-title">Danh sách phiên</h2><Button variant="secondary" size="sm" onClick={() => void sessions.refetch()} disabled={sessions.isFetching}>Làm mới</Button></div>
        {sessions.isPending && <output className="block p-5">Đang tải phiên...</output>}
        {sessions.isError && <div role="alert" className="p-5">Không tải được phiên: {sessions.error.message} <Button variant="secondary" onClick={() => void sessions.refetch()}>Thử lại</Button></div>}
        {sessions.isSuccess && (sessions.data.length ? <div className="order-list">{[
          { title: 'Đang sử dụng', active: true },
          { title: 'Đã kết thúc', active: false },
        ].map(group => {
          const items = sessions.data.filter(item => (item.status === 'ACTIVE') === group.active);
          return items.length > 0 && <section key={group.title} aria-label={group.title}><h3 className="order-list-group-title">{group.title} <span>{items.length}</span></h3>{items.map(item => <button className={`order-list-row ${item.id === selectedId ? 'is-selected' : ''}`} aria-pressed={item.id === selectedId} type="button" key={item.id} onClick={() => { change.reset(); setSelectedId(item.id); }}><span><strong>{resources.data?.find(resource => resource.id === item.resourceId)?.name ?? 'Bàn / phòng'}</strong><small>{new Date(item.startTime).toLocaleString('vi-VN')}</small></span><span className="order-list-meta"><strong>{statusLabel[item.status]}</strong><small>{duration(item)}</small></span></button>)}</section>;
        })}</div> : <EmptyState title="Chưa có phiên" description="Mở phiên khi khách bắt đầu sử dụng." />)}
      </section>
      <section className="panel order-detail">{!selected || !sessions.isSuccess ? <EmptyState title="Chọn phiên" description="Chọn một phiên để xem chi tiết." /> : <>
        <div className="panel-header"><div><h2 className="panel-title">{resources.data?.find(resource => resource.id === selected.resourceId)?.name ?? 'Bàn / phòng'}</h2><p className="muted">{statusLabel[selected.status]} · Bắt đầu {new Date(selected.startTime).toLocaleString('vi-VN')}</p></div></div>
        <div className="order-total"><span>Thời gian sử dụng</span><strong>{duration(selected)}</strong></div>
        {selectedPrice && <div className="order-total"><span>Bảng giá · {selectedPrice.name ?? 'Giá phiên'}</span><strong>{Number(selectedPrice.ratePerUnit).toLocaleString('vi-VN')} đ / {selectedPrice.unitMinutes === 60 ? 'giờ' : `${selectedPrice.unitMinutes} phút`}</strong></div>}
        {selected.status === 'ACTIVE' ? <p className="order-hint">Thời gian hiển thị chỉ để theo dõi. Tiền giờ được máy chủ tính khi kết thúc phiên.</p> : <div className="order-total"><span>Tiền giờ</span><strong>{Number(selected.timeCharge ?? 0).toLocaleString('vi-VN')} đ</strong></div>}
        <div className="order-settlement"><Button variant="secondary" onClick={() => navigate(`/orders?order=${selected.orderId}`)}>Xem đơn và gọi món</Button>{selected.status === 'ACTIVE' && <Button onClick={() => { change.reset(); setConfirm('end'); }}>Kết thúc phiên</Button>}{selected.status === 'ACTIVE' && canCancel && <Button variant="danger" onClick={() => { change.reset(); setConfirm('cancel'); }}>Hủy phiên</Button>}</div>
      </>}</section>
import * as catalogApi from '@/modules/catalog/catalogApi';
import * as ordersApi from '@/modules/orders/ordersApi';
import * as resourcesApi from '@/modules/resources/resourcesApi';
import { getProfile } from '@/shared/api/managementApi';
import { Badge, Button, EmptyState, Modal, PageHeader, SearchInput, StatCard } from '@/shared/components/ui';
import { duration, money, shortTime } from '@/shared/store/workspace';
import * as sessionsApi from './sessionsApi';
import type { PricingSnapshot, SessionDto, SessionStatus } from './sessionsApi';

type SessionResourceKind = 'BILLIARDS' | 'KARAOKE' | 'TABLE';
type SessionTab = 'ACTIVE' | 'COMPLETED' | 'ALL';
type SessionTypeFilter = 'ALL' | 'BILLIARDS' | 'KARAOKE';
type ConnectionState = 'ONLINE' | 'OFFLINE' | 'UNKNOWN';

function getResourceType(r: resourcesApi.OperationalResourceDto | undefined): SessionResourceKind {
  if (!r) return 'TABLE';
  if (r.resourceType === 'ROOM_KARAOKE') return 'KARAOKE';
  if (r.resourceType === 'TABLE_BILLIARDS') return 'BILLIARDS';
  return 'TABLE';
}

function estimateFallbackCharge(startedAt: string, hourlyRate: number, blockMinutes: number, minimumMinutes: number): number {
  const startMs = new Date(startedAt).getTime();
  if (Number.isNaN(startMs)) return 0;
  const elapsedMinutes = Math.max(0, Math.ceil((Date.now() - startMs) / 60_000));
  const billableMinutes = Math.max(minimumMinutes, Math.ceil(elapsedMinutes / blockMinutes) * blockMinutes);
  return Math.round((billableMinutes / 60) * hourlyRate);
}

interface CombinedSession {
  id: string;
  tenantId?: string;
  branchId: string;
  resourceId: string;
  orderId: string;
  resourceName: string;
  resourceCode?: string;
  resourceType: SessionResourceKind;
  startedAt: string;
  endedAt?: string | null;
  durationMinutes?: number;
  timeCharge?: number;
  status: SessionStatus;
  hourlyRate: number;
  blockMinutes: number;
  minimumMinutes: number;
  pricingSnapshot?: PricingSnapshot | null;
  isServerBacked: boolean;
  orderCode?: string;
}

const sessionStatusLabels: Record<SessionStatus, string> = {
  ACTIVE: 'Đang chơi',
  COMPLETED: 'Đã chốt',
  CANCELLED: 'Đã hủy',
};
const sessionStatusTones = { ACTIVE: 'green', COMPLETED: 'neutral', CANCELLED: 'red' } as const;

function sessionDuration(session: CombinedSession): string {
  if (session.status === 'ACTIVE') return duration(session.startedAt);
  if (session.durationMinutes !== undefined) return `${session.durationMinutes} phút`;
  return duration(session.startedAt, session.endedAt || undefined);
}

function estimateActiveCharge(session: CombinedSession): number {
  if (session.pricingSnapshot) {
    return sessionsApi.calculateUiTimeCharge(session.startedAt, null, session.pricingSnapshot).estimatedCharge;
  }
  return estimateFallbackCharge(
    session.startedAt,
    session.hourlyRate,
    session.blockMinutes,
    session.minimumMinutes
  );
}

function computeDisplayCharge(session: CombinedSession): { displayCharge: number; isOfficialCharge: boolean } {
  if (session.status !== 'ACTIVE') {
    return { displayCharge: session.timeCharge ?? 0, isOfficialCharge: true };
  }
  return { displayCharge: estimateActiveCharge(session), isOfficialCharge: false };
}

function ConnectionStatus({ online }: Readonly<{ online: boolean }>) {
  if (online) {
    return (
      <span className="flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-700">
        <Wifi size={14} /> Đã kết nối
      </span>
    );
  }
  return (
    <span className="flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs text-amber-700">
      <WifiOff size={14} /> Chưa đồng bộ
    </span>
  );
}

interface SessionRowProps {
  readonly session: CombinedSession;
  readonly isHighlighted: boolean;
  readonly canCancelSession: boolean;
  readonly onOpenOrdering: (session: CombinedSession) => void;
  readonly onOpenEnding: (sessionId: string) => void;
  readonly onOpenCancelling: (sessionId: string) => void;
  readonly onNavigateOrder: (orderId: string) => void;
}

function SessionRow({
  session,
  isHighlighted,
  canCancelSession,
  onOpenOrdering,
  onOpenEnding,
  onOpenCancelling,
  onNavigateOrder,
}: Readonly<SessionRowProps>) {
  const Icon = session.resourceType === 'KARAOKE' ? Mic2 : CircleDot;
  const isActive = session.status === 'ACTIVE';
  const { displayCharge, isOfficialCharge } = computeDisplayCharge(session);
  const iconToneClass =
    session.resourceType === 'KARAOKE' ? 'bg-violet-100 text-violet-700' : 'bg-teal-100 text-teal-700';

  return (
    <tr className={isHighlighted ? 'bg-teal-50/50' : ''}>
      <td>
        <div className="flex items-center gap-3">
          <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${iconToneClass}`}>
            <Icon size={19} />
          </span>
          <div>
            <div className="cell-main font-semibold">{session.resourceName}</div>
            <div className="cell-sub flex items-center gap-1.5">
              <span>{session.resourceCode || 'Tài nguyên'}</span>
              <span className="text-slate-300">·</span>
              <span className="text-[11px] text-slate-500">
                {session.resourceType === 'KARAOKE' ? 'Karaoke' : 'Bi-a'}
              </span>
            </div>
          </div>
        </div>
      </td>

      <td>
        <div className="cell-main flex items-center gap-1.5 font-mono text-xs">
          <ReceiptText size={13} className="text-slate-400" />
          <span>{session.orderCode || session.orderId.slice(0, 8)}</span>
        </div>
        <div className="cell-sub flex items-center gap-1">
          <button
            type="button"
            onClick={() => onNavigateOrder(session.orderId)}
            className="text-[11px] text-teal-600 hover:underline flex items-center gap-0.5"
          >
            Xem POS <ExternalLink size={10} />
          </button>
        </div>
      </td>

      <td>
        <span className="font-medium text-slate-800">{shortTime(session.startedAt)}</span>
        <div className="cell-sub">
          {new Date(session.startedAt).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })}
        </div>
      </td>

      <td>
        <div className="flex items-center gap-1.5">
          <span className={`font-mono text-sm font-semibold ${isActive ? 'text-teal-700' : 'text-slate-600'}`}>
            {sessionDuration(session)}
          </span>
        </div>
        <div className="cell-sub">
          {isActive ? 'Đồng hồ đếm' : `Chốt lúc ${shortTime(session.endedAt || session.startedAt)}`}
        </div>
      </td>

      <td>
        <span className="text-sm font-medium">{money(session.hourlyRate)}/h</span>
        <div className="cell-sub">
          Block {session.blockMinutes}p · Tối thiểu {session.minimumMinutes}p
        </div>
      </td>

      <td>
        <div className="font-semibold text-sm text-slate-900">{money(displayCharge)}</div>
        <div className="cell-sub text-[11px]">
          {isOfficialCharge ? (
            <span className="text-emerald-600 font-medium">Chính thức (Server)</span>
          ) : (
            <span className="text-slate-400">Tạm tính UI</span>
          )}
        </div>
      </td>

      <td>
        <Badge tone={sessionStatusTones[session.status]}>{sessionStatusLabels[session.status]}</Badge>
      </td>

      <td>
        <div className="flex items-center justify-end gap-1.5">
          {isActive ? (
            <>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onOpenOrdering(session)}
                title="Gọi thêm món vào đơn của phiên"
              >
                <Utensils size={13} /> Gọi món
              </Button>
              <Button
                size="sm"
                onClick={() => onOpenEnding(session.id)}
                title="Dừng phiên và chốt cước giờ qua máy chủ"
              >
                <Square size={13} /> Chốt phiên
              </Button>
              {canCancelSession && (
                <button
                  type="button"
                  aria-label={`Hủy phiên ${session.resourceName}`}
                  onClick={() => onOpenCancelling(session.id)}
                  title="Hủy phiên (chỉ khi chưa có món)"
                  className="icon-button text-slate-400 hover:text-rose-600"
                >
                  <XCircle size={16} />
                </button>
              )}
            </>
          ) : (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => onNavigateOrder(session.orderId)}
              title="Xem chi tiết đơn hàng và hóa đơn"
            >
              <ArrowUpRight size={13} /> Xem đơn
            </Button>
          )}
        </div>
      </td>
    </tr>
  );
}

interface SessionsTablePanelProps {
  readonly tab: SessionTab;
  readonly typeFilter: SessionTypeFilter;
  readonly query: string;
  readonly activeCount: number;
  readonly filtered: readonly CombinedSession[];
  readonly visibleSessions: readonly CombinedSession[];
  readonly currentPage: number;
  readonly pageCount: number;
  readonly highlightedSessionId: string | null;
  readonly canCancelSession: boolean;
  readonly onTabChange: (tab: SessionTab) => void;
  readonly onTypeFilterChange: (filter: SessionTypeFilter) => void;
  readonly onQueryChange: (query: string) => void;
  readonly onPageChange: (page: number) => void;
  readonly onOpenStartModal: () => void;
  readonly onOpenOrdering: (session: CombinedSession) => void;
  readonly onOpenEnding: (sessionId: string) => void;
  readonly onOpenCancelling: (sessionId: string) => void;
  readonly onNavigateOrder: (orderId: string) => void;
}

function SessionsTablePanel({
  tab,
  typeFilter,
  query,
  activeCount,
  filtered,
  visibleSessions,
  currentPage,
  pageCount,
  highlightedSessionId,
  canCancelSession,
  onTabChange,
  onTypeFilterChange,
  onQueryChange,
  onPageChange,
  onOpenStartModal,
  onOpenOrdering,
  onOpenEnding,
  onOpenCancelling,
  onNavigateOrder,
}: Readonly<SessionsTablePanelProps>) {
  const emptyTitle = tab === 'ACTIVE' ? 'Chưa có phiên đang hoạt động' : 'Chưa tìm thấy phiên phù hợp';
  const emptyDescription =
    tab === 'ACTIVE'
      ? 'Mở một bàn bi-a hoặc phòng karaoke để bắt đầu phục vụ khách hàng.'
      : 'Các phiên đã hoàn thành sẽ xuất hiện tại đây sau khi chốt phiên.';

  return (
    <section className="panel">
      <div className="toolbar flex-wrap gap-3">
        <div className="tabs">
          {(
            [
              ['ACTIVE', 'Đang hoạt động'],
              ['COMPLETED', 'Đã kết thúc'],
              ['ALL', 'Tất cả phiên'],
            ] as const
          ).map(([value, label]) => (
            <button
              type="button"
              key={value}
              onClick={() => onTabChange(value)}
              className={`tab ${tab === value ? 'active' : ''}`}
            >
              {value === 'ACTIVE' && <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />}
              {label}
              {value === 'ACTIVE' && (
                <span className="rounded-md bg-emerald-100 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                  {activeCount}
                </span>
              )}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <select
            className="select text-xs py-1.5 h-9"
            aria-label="Lọc loại dịch vụ"
            value={typeFilter}
            onChange={(e) => onTypeFilterChange(e.target.value as SessionTypeFilter)}
          >
            <option value="ALL">Tất cả loại dịch vụ</option>
            <option value="BILLIARDS">Bàn bi-a</option>
            <option value="KARAOKE">Phòng karaoke</option>
          </select>

          <SearchInput value={query} onChange={onQueryChange} placeholder="Tìm bàn, phòng, mã đơn..." />
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title={emptyTitle}
          description={emptyDescription}
          action={
            <Button variant="secondary" onClick={onOpenStartModal}>
              <Plus size={15} /> Mở phiên mới
            </Button>
          }
        />
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Không gian &amp; Dịch vụ</th>
                <th>Đơn hàng</th>
                <th>Bắt đầu</th>
                <th>Thời lượng</th>
                <th>Đơn giá</th>
                <th>Cước giờ</th>
                <th>Trạng thái</th>
                <th className="text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {visibleSessions.map((session) => (
                <SessionRow
                  key={session.id}
                  session={session}
                  isHighlighted={session.id === highlightedSessionId}
                  canCancelSession={canCancelSession}
                  onOpenOrdering={onOpenOrdering}
                  onOpenEnding={onOpenEnding}
                  onOpenCancelling={onOpenCancelling}
                  onNavigateOrder={onNavigateOrder}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}

      {filtered.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-4">
          <span className="text-xs text-slate-500">
            Hiển thị {(currentPage - 1) * 10 + 1}–{Math.min(currentPage * 10, filtered.length)} / {filtered.length}{' '}
            phiên sử dụng
          </span>
          <div className="flex items-center gap-3">
            <Button
              variant="secondary"
              size="sm"
              disabled={currentPage === 1}
              onClick={() => onPageChange(currentPage - 1)}
              aria-label="Trang phiên trước"
            >
              <ChevronLeft size={15} />
            </Button>
            <span className="text-xs text-slate-500">
              Trang {currentPage} / {pageCount}
            </span>
            <Button
              variant="secondary"
              size="sm"
              disabled={currentPage === pageCount}
              onClick={() => onPageChange(currentPage + 1)}
              aria-label="Trang phiên tiếp theo"
            >
              <ChevronRight size={15} />
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}

interface StartSessionModalProps {
  readonly isOpen: boolean;
  readonly isPendingIndustry: boolean;
  readonly industryError: Error | null;
  readonly isSuccessIndustry: boolean;
  readonly availableResources: readonly resourcesApi.OperationalResourceDto[];
  readonly selectedResourceId: string;
  readonly submitting: boolean;
  readonly startError: string;
  readonly onSelectResource: (id: string) => void;
  readonly onRetryIndustry: () => void;
  readonly onNavigateResources: () => void;
  readonly onClose: () => void;
  readonly onSubmit: (e: SyntheticEvent) => Promise<void>;
}

function StartSessionModal({
  isOpen,
  isPendingIndustry,
  industryError,
  isSuccessIndustry,
  availableResources,
  selectedResourceId,
  submitting,
  startError,
  onSelectResource,
  onRetryIndustry,
  onNavigateResources,
  onClose,
  onSubmit,
}: Readonly<StartSessionModalProps>) {
  if (!isOpen) return null;

  return (
    <Modal
      title="Mở phiên sử dụng mới"
      description="Chọn bàn bi-a hoặc phòng karaoke để bắt đầu tính giờ phục vụ."
      onClose={() => {
        if (!submitting) onClose();
      }}
    >
      {isPendingIndustry && <p>Đang kiểm tra ngành doanh nghiệp…</p>}
      {industryError && (
        <div role="alert">
          <p>Không xác định được ngành: {industryError.message}</p>
          <Button variant="secondary" onClick={onRetryIndustry}>
            Thử lại
          </Button>
        </div>
      )}
      {isSuccessIndustry && availableResources.length === 0 && (
        <EmptyState
          title="Không còn bàn / phòng trống"
          description="Tất cả bàn bi-a và phòng karaoke đang có khách hoặc đang bảo trì."
          action={<Button onClick={onNavigateResources}>Quản lý bàn &amp; phòng</Button>}
        />
      )}
      {isSuccessIndustry && availableResources.length > 0 && (
        <form className="stack" onSubmit={onSubmit}>
          <label className="field">
            <span className="label">Chọn bàn / phòng sẵn sàng *</span>
            <select
              className="select"
              required
              value={selectedResourceId}
              onChange={(e) => onSelectResource(e.target.value)}
              disabled={submitting}
            >
              {availableResources.map((res) => {
                const prefix = getResourceType(res) === 'KARAOKE' ? '🎤' : '🎱';
                const reservedSuffix = res.status === 'RESERVED' ? ' (Đã đặt trước)' : '';
                return (
                  <option key={res.id} value={res.id}>
                    {prefix} {res.name} {res.code ? `(${res.code})` : ''} · Sức chứa: {res.capacity} người
                    {reservedSuffix}
                  </option>
                );
              })}
            </select>
          </label>

          <div className="rounded-xl border border-teal-100 bg-teal-50/70 p-4 text-xs text-teal-800 leading-relaxed">
            <strong>Quy tắc hệ thống:</strong> Ngay khi nhấn bắt đầu, máy chủ sẽ ghi nhận thời điểm mở phiên chuẩn
            UTC và tự động khởi tạo đơn hàng liên kết 1-1 để bạn có thể gọi thêm đồ ăn, nước uống.
          </div>
          {startError && <p role="alert" className="text-rose-700">{startError}</p>}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" disabled={submitting} onClick={onClose}>
              Hủy
            </Button>
            <Button type="submit" disabled={submitting || !selectedResourceId}>
              {submitting ? (
                <span className="flex items-center gap-1.5">
                  <Loader2 size={16} className="animate-spin" /> Đang mở phiên...
                </span>
              ) : (
                <span className="flex items-center gap-1.5">
                  <Play size={16} /> Bắt đầu tính giờ
                </span>
              )}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}

interface EndSessionModalProps {
  readonly session: CombinedSession | undefined;
  readonly submitting: boolean;
  readonly endError: string;
  readonly onClose: () => void;
  readonly onConfirm: (session: CombinedSession) => Promise<void>;
}

function EndSessionModal({
  session,
  submitting,
  endError,
  onClose,
  onConfirm,
}: Readonly<EndSessionModalProps>) {
  if (!session) return null;

  return (
    <Modal
      title={`Chốt phiên · ${session.resourceName}`}
      description="Dừng tính giờ và cập nhật cước giờ chính thức vào đơn hàng."
      onClose={() => {
        if (!submitting) onClose();
      }}
    >
      <div className="stack">
        <div className="rounded-xl bg-slate-50 p-4 border border-slate-100 text-sm">
          <div className="flex justify-between py-1">
            <span className="text-slate-500">Bắt đầu lúc:</span>
            <span className="font-medium text-slate-700">{shortTime(session.startedAt)}</span>
          </div>
          <div className="flex justify-between py-1">
            <span className="text-slate-500">Thời gian sử dụng tạm tính:</span>
            <span className="font-mono font-semibold text-teal-700">{duration(session.startedAt)}</span>
          </div>
          <div className="flex justify-between py-1">
            <span className="text-slate-500">Đơn giá:</span>
            <span className="font-medium">{money(session.hourlyRate)}/giờ</span>
          </div>
          <div className="mt-3 pt-3 border-t border-slate-200 flex justify-between items-baseline">
            <span className="text-slate-600 font-medium">Cước giờ dự kiến:</span>
            <strong className="text-xl text-teal-700">{money(estimateActiveCharge(session))}</strong>
          </div>
        </div>

        <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 leading-relaxed">
          <AlertCircle size={15} className="mt-0.5 shrink-0 text-amber-600" />
          <span>
            Thời lượng và cước giờ chính thức được máy chủ quyết định tại thời điểm nhận lệnh chốt phiên theo quy tắc
            block {session.blockMinutes} phút (tối thiểu {session.minimumMinutes} phút).
          </span>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          {endError && <p role="alert" className="text-rose-700">{endError}</p>}
          <Button variant="secondary" disabled={submitting} onClick={onClose}>
            Tiếp tục sử dụng
          </Button>
          <Button disabled={submitting} onClick={() => void onConfirm(session)}>
            {submitting ? (
              <span className="flex items-center gap-1.5">
                <Loader2 size={16} className="animate-spin" /> Đang chốt phiên...
              </span>
            ) : (
              <span className="flex items-center gap-1.5">
                <Square size={16} /> Xác nhận chốt phiên
              </span>
            )}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

interface EndedSummaryModalProps {
  readonly summary: { session: CombinedSession; durationMinutes: number; officialTimeCharge: number } | null;
  readonly canCollectPayment: boolean;
  readonly onClose: () => void;
  readonly onNavigateOrder: (orderId: string) => void;
}

function EndedSummaryModal({
  summary,
  canCollectPayment,
  onClose,
  onNavigateOrder,
}: Readonly<EndedSummaryModalProps>) {
  if (!summary) return null;

  return (
    <Modal
      title="Chốt phiên thành công"
      description={`Máy chủ đã xác nhận cước giờ cho ${summary.session.resourceName}.`}
      onClose={onClose}
    >
      <div className="stack">
        <div className="flex flex-col items-center justify-center p-4 text-center">
          <div className="h-12 w-12 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mb-2">
            <CheckCircle2 size={28} />
          </div>
          <h3 className="font-semibold text-slate-800 text-base">Cước giờ chính thức từ máy chủ</h3>
          <div className="mt-1 text-2xl font-bold text-teal-700">{money(summary.officialTimeCharge)}</div>
          <div className="text-xs text-slate-500 mt-1">
            Thời gian tính tiền: <strong>{summary.durationMinutes} phút</strong>
          </div>
        </div>

        <div className="rounded-xl bg-slate-50 p-3.5 text-xs text-slate-600 leading-relaxed border border-slate-100">
          Đơn hàng <strong>{summary.session.orderCode || summary.session.orderId.slice(0, 8)}</strong> đã được chuyển
          sang trạng thái <strong>Chờ thanh toán</strong>. Bạn có thể tiến hành thu tiền ngay để giải phóng bàn/phòng.
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose}>
            Đóng
          </Button>
          <Button onClick={() => onNavigateOrder(summary.session.orderId)}>
            <ReceiptText size={16} /> {canCollectPayment ? 'Chuyển sang thanh toán' : 'Xem đơn hàng'}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

interface CancelSessionModalProps {
  readonly session: CombinedSession | undefined;
  readonly submitting: boolean;
  readonly cancelError: string;
  readonly onClose: () => void;
  readonly onConfirm: (session: CombinedSession) => Promise<void>;
}

function CancelSessionModal({
  session,
  submitting,
  cancelError,
  onClose,
  onConfirm,
}: Readonly<CancelSessionModalProps>) {
  if (!session) return null;

  return (
    <Modal
      title={`Hủy phiên · ${session.resourceName}`}
      description="Hủy phiên sẽ giải phóng bàn/phòng và hủy đơn hàng liên kết."
      onClose={() => {
        if (!submitting) onClose();
      }}
    >
      <div className="stack">
        <p className="text-sm text-slate-600 leading-relaxed">
          Bạn có chắc chắn muốn hủy phiên của <strong>{session.resourceName}</strong>?
        </p>
        <div className="rounded-xl border border-rose-100 bg-rose-50 p-3.5 text-xs text-rose-800 leading-relaxed">
          <strong>Lưu ý:</strong> Theo quy tắc an toàn (Invariants), phiên chỉ có thể hủy khi đơn hàng chưa có bất kỳ
          món ăn nào hoặc đã xóa hết món. Cước giờ sẽ trở về 0 và bàn sẽ lập tức sẵn sàng đón khách mới.
        </div>
        {cancelError && <p role="alert" className="text-xs font-medium text-rose-700">{cancelError}</p>}

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" disabled={submitting} onClick={onClose}>
            Quay lại
          </Button>
          <Button variant="danger" disabled={submitting} onClick={() => void onConfirm(session)}>
            {submitting ? (
              <span className="flex items-center gap-1.5">
                <Loader2 size={16} className="animate-spin" /> Đang hủy...
              </span>
            ) : (
              <span className="flex items-center gap-1.5">
                <XCircle size={16} /> Xác nhận hủy phiên
              </span>
            )}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

interface SessionOrderingModalProps {
  readonly session: CombinedSession | undefined;
  readonly orderDetail: ordersApi.OrderDto | null;
  readonly loading: boolean;
  readonly orderDetailError: string;
  readonly catalogItems: readonly catalogApi.CatalogItemDto[];
  readonly selectedCatalogId: string;
  readonly orderQuantity: number;
  readonly submittingAddItem: boolean;
  readonly addItemError: string;
  readonly onSelectCatalogId: (id: string) => void;
  readonly onQuantityChange: (qty: number) => void;
  readonly onAddItem: (e: SyntheticEvent) => Promise<void>;
  readonly onClose: () => void;
  readonly onNavigateOrder: (orderId: string) => void;
}

function SessionOrderingModal({
  session,
  orderDetail,
  loading,
  orderDetailError,
  catalogItems,
  selectedCatalogId,
  orderQuantity,
  submittingAddItem,
  addItemError,
  onSelectCatalogId,
  onQuantityChange,
  onAddItem,
  onClose,
  onNavigateOrder,
}: Readonly<SessionOrderingModalProps>) {
  if (!session) return null;

  const renderBody = () => {
    if (loading) {
      return (
        <div className="flex items-center justify-center p-8 text-slate-500 text-sm gap-2">
          <Loader2 size={18} className="animate-spin" /> Đang tải thông tin đơn hàng...
        </div>
      );
    }
    if (orderDetailError) {
      return (
        <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-xs text-rose-700">
          Không thể tải đơn hàng: {orderDetailError}
        </div>
      );
    }

    const items = orderDetail?.items ?? [];

    return (
      <>
        <form onSubmit={onAddItem} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 stack">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-600">Thêm món mới</div>
          {addItemError && <p role="alert" className="text-xs font-medium text-rose-700">{addItemError}</p>}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="md:col-span-2">
              <select
                className="select w-full"
                aria-label="Chọn món hoặc đồ uống"
                value={selectedCatalogId}
                onChange={(e) => onSelectCatalogId(e.target.value)}
                disabled={submittingAddItem}
                required
              >
                <option value="">-- Chọn món / đồ uống --</option>
                {catalogItems.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} · {money(item.basePrice)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <input
                type="number"
                aria-label="Số lượng món"
                min="1"
                max="99"
                className="input w-full"
                value={orderQuantity}
                onChange={(e) => onQuantityChange(Number(e.target.value))}
                disabled={submittingAddItem}
                placeholder="SL"
                required
              />
            </div>
          </div>
          <div className="flex justify-end pt-1">
            <Button type="submit" size="sm" disabled={!selectedCatalogId || submittingAddItem}>
              {submittingAddItem ? (
                <span className="flex items-center gap-1.5">
                  <Loader2 size={14} className="animate-spin" /> Đang thêm...
                </span>
              ) : (
                <span className="flex items-center gap-1.5">
                  <Plus size={14} /> Thêm vào đơn
                </span>
              )}
            </Button>
          </div>
        </form>

        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
            Các món đã gọi ({items.length} món)
          </div>
          {items.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 p-5 text-center text-xs text-slate-400">
              Chưa có món ăn hay đồ uống nào được gọi cho phiên này.
            </div>
          ) : (
            <div className="max-h-52 overflow-y-auto divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
              {items.map((item) => (
                <div key={item.id} className="flex items-center justify-between p-3 text-xs">
                  <div>
                    <span className="font-medium text-slate-800">{item.itemName}</span>
                    <div className="text-slate-400">
                      {money(item.unitPrice)} x {item.quantity}
                    </div>
                  </div>
                  <strong className="text-slate-700">{money(item.totalPrice)}</strong>
                </div>
              ))}
            </div>
          )}
        </div>

        {orderDetail && (
          <div className="flex justify-between items-center border-t border-slate-100 pt-3 text-sm">
            <span className="text-slate-500">Tổng tiền món:</span>
            <strong className="text-slate-800">{money(orderDetail.subtotal)}</strong>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
          <Button variant="secondary" onClick={onClose}>
            Đóng
          </Button>
          <Button onClick={() => onNavigateOrder(session.orderId)}>
            Xem toàn bộ đơn trong POS <ArrowUpRight size={14} />
          </Button>
        </div>
      </>
    );
  };

  return (
    <Modal
      title={`Gọi món cho ${session.resourceName}`}
      description={`Thêm món ăn / nước uống trực tiếp vào đơn hàng ${session.orderCode || session.orderId.slice(0, 8)}.`}
      onClose={onClose}
    >
      <div className="stack">{renderBody()}</div>
    </Modal>
  );
}

export function SessionsPage() {
  const { session: authSession } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const profile = useQuery({
    queryKey: ['profile', authSession?.tenantId, authSession?.username],
    queryFn: getProfile,
    enabled: !!authSession,
  });
  const roles = profile.data?.roles ?? [];
  const canOperate = roles.some((role) =>
    ['ROLE_BUSINESS_OWNER', 'ROLE_BRANCH_MANAGER', 'ROLE_CASHIER', 'ROLE_STAFF'].includes(role)
  );
  const canCancelSession = roles.some((role) =>
    ['ROLE_BUSINESS_OWNER', 'ROLE_BRANCH_MANAGER'].includes(role)
  );
  const canCollectPayment = roles.some((role) =>
    ['ROLE_BUSINESS_OWNER', 'ROLE_BRANCH_MANAGER', 'ROLE_CASHIER'].includes(role)
  );

  const activeBranchId = authSession?.activeBranchId ?? '';
  const industry = useQuery({
    queryKey: ['allowed-resource-type', authSession?.tenantId],
    queryFn: resourcesApi.getAllowedResourceType,
    enabled: !!authSession && canOperate,
  });
  const isFnbOnly = industry.data === 'TABLE_FNB';

  const [tab, setTab] = useState<SessionTab>('ACTIVE');
  const [typeFilter, setTypeFilter] = useState<SessionTypeFilter>('ALL');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);

  const [onlineStatus, setOnlineStatus] = useState<ConnectionState>('UNKNOWN');
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [serverSessions, setServerSessions] = useState<SessionDto[]>([]);
  const [serverResources, setServerResources] = useState<resourcesApi.OperationalResourceDto[]>([]);
  const [serverOrdersMap, setServerOrdersMap] = useState<Record<string, ordersApi.OrderDto>>({});
  const [catalogItems, setCatalogItems] = useState<catalogApi.CatalogItemDto[]>([]);

  const [startingModalOpen, setStartingModalOpen] = useState(false);
  const [selectedResourceId, setSelectedResourceId] = useState('');
  const [submittingStart, setSubmittingStart] = useState(false);
  const [startError, setStartError] = useState('');

  const [endingSessionId, setEndingSessionId] = useState<string>();
  const [submittingEnd, setSubmittingEnd] = useState(false);
  const [endError, setEndError] = useState('');
  const [endedSummary, setEndedSummary] = useState<{
    session: CombinedSession;
    durationMinutes: number;
    officialTimeCharge: number;
  } | null>(null);

  const [cancellingSessionId, setCancellingSessionId] = useState<string>();
  const [submittingCancel, setSubmittingCancel] = useState(false);
  const [cancelError, setCancelError] = useState('');

  const [orderingSessionId, setOrderingSessionId] = useState<string>();
  const [orderDetail, setOrderDetail] = useState<ordersApi.OrderDto | null>(null);
  const [loadingOrderDetail, setLoadingOrderDetail] = useState(false);
  const [orderDetailError, setOrderDetailError] = useState('');
  const [selectedCatalogId, setSelectedCatalogId] = useState('');
  const [orderQuantity, setOrderQuantity] = useState(1);
  const [submittingAddItem, setSubmittingAddItem] = useState(false);
  const [addItemError, setAddItemError] = useState('');

  const [, tick] = useReducer((value: number) => value + 1, 0);
  useEffect(() => {
    const timer = window.setInterval(tick, 15_000);
    return () => window.clearInterval(timer);
  }, []);

  const loadServerData = useCallback(
    async (silent = false) => {
      if (!canOperate || !activeBranchId) {
        setLoading(false);
        setRefreshing(false);
        return;
      }
      if (silent) {
        setLoading(serverSessions.length === 0);
      } else {
        setRefreshing(true);
      }
      setLoadError(null);

      try {
        const [resList, sessList, ordList, items] = await Promise.all([
          resourcesApi.listResources(activeBranchId),
          sessionsApi.listSessions(activeBranchId),
          ordersApi.listOrders(activeBranchId).catch(() => []),
          catalogApi.listCatalogItems().catch(() => []),
        ]);

        setServerResources(resList);
        setServerSessions(sessList);

        const map: Record<string, ordersApi.OrderDto> = {};
        ordList.forEach((o) => {
          map[o.id] = o;
        });
        setServerOrdersMap(map);
        setCatalogItems(items.filter((i) => i.isActive));

        setOnlineStatus('ONLINE');
        if (!silent) setNotice(`Đã đồng bộ ${sessList.length} phiên từ máy chủ.`);
      } catch (err) {
        setOnlineStatus('OFFLINE');
        setLoadError(err instanceof Error ? err.message : 'Không thể kết nối máy chủ.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [activeBranchId, canOperate, serverSessions.length]
  );

  useEffect(() => {
    void loadServerData(true);
  }, [activeBranchId, canOperate]);

  const combinedSessions: CombinedSession[] = serverSessions.map((ss) => {
    const res = serverResources.find((r) => r.id === ss.resourceId);
    const snapshot = sessionsApi.parsePricingSnapshot(ss.pricingSnapshot);
    const order = serverOrdersMap[ss.orderId];

    return {
      id: ss.id,
      tenantId: ss.tenantId,
      branchId: ss.branchId,
      resourceId: ss.resourceId,
      orderId: ss.orderId,
      resourceName: res?.name || 'Bàn/Phòng',
      resourceCode: res?.code,
      resourceType: getResourceType(res),
      startedAt: ss.startTime,
      endedAt: ss.endTime,
      durationMinutes: ss.durationMinutes,
      timeCharge: ss.timeCharge,
      status: ss.status,
      hourlyRate: snapshot?.ratePerUnit ?? 60_000,
      blockMinutes: snapshot?.unitMinutes ?? 15,
      minimumMinutes: snapshot?.minimumMinutes ?? 15,
      pricingSnapshot: snapshot,
      isServerBacked: true,
      orderCode: order?.orderNumber,
    };
  });

  const availableBilliardsAndKaraoke = serverResources.filter(
    (r) =>
      r.resourceType === industry.data &&
      r.resourceType !== 'TABLE_FNB' &&
      (r.status === 'AVAILABLE' || r.status === 'RESERVED')
  );

  const filtered = combinedSessions
    .filter((s) => tab === 'ALL' || s.status === tab)
    .filter((s) => typeFilter === 'ALL' || s.resourceType === typeFilter)
    .filter((s) => {
      const target = `${s.resourceName} ${s.resourceCode || ''} ${s.orderCode || ''}`.toLocaleLowerCase('vi');
      return target.includes(query.toLocaleLowerCase('vi'));
    })
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt));

  const pageCount = Math.max(1, Math.ceil(filtered.length / 10));
  const currentPage = Math.min(page, pageCount);
  const visibleSessions = filtered.slice((currentPage - 1) * 10, currentPage * 10);

  const activeSessions = combinedSessions.filter((s) => s.status === 'ACTIVE');
  const completedSessions = combinedSessions.filter((s) => s.status === 'COMPLETED');
  const totalRunningEstimate = activeSessions.reduce((sum, s) => sum + estimateActiveCharge(s), 0);

  useEffect(() => {
    const targetSessionId = searchParams.get('session');
    const match = combinedSessions.find((s) => s.id === targetSessionId);
    if (!match || match.status === tab || tab === 'ALL') return;
    setTab(match.status === 'CANCELLED' ? 'ALL' : match.status);
  }, [searchParams, combinedSessions, tab]);

  const handleStartSession = async (e: SyntheticEvent) => {
    e.preventDefault();
    if (!selectedResourceId || submittingStart || !activeBranchId) return;

    setSubmittingStart(true);
    setStartError('');
    try {
      const created = await sessionsApi.startSession({
        resourceId: selectedResourceId,
        branchId: activeBranchId,
      });
      setStartingModalOpen(false);
      setSelectedResourceId('');
      setNotice(`Đã mở phiên thành công trên máy chủ (${created.id.slice(0, 8)}).`);
      await loadServerData(true);
      setTab('ACTIVE');
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Lỗi kết nối';
      setStartError(`Không thể mở phiên: ${errMsg}.`);
    } finally {
      setSubmittingStart(false);
    }
  };

  const handleEndSession = async (session: CombinedSession) => {
    setSubmittingEnd(true);
    setEndError('');
    try {
      const endedDto = await sessionsApi.endSession(session.id);
      setEndingSessionId(undefined);
      setEndedSummary({
        session,
        durationMinutes: endedDto.durationMinutes,
        officialTimeCharge: endedDto.timeCharge,
      });
      setNotice('Máy chủ đã chốt phiên và cập nhật cước giờ vào đơn hàng.');
      await loadServerData(true);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Không thể kết nối';
      setEndError(`Không thể chốt phiên: ${errMsg}.`);
    } finally {
      setSubmittingEnd(false);
    }
  };

  const handleCancelSession = async (session: CombinedSession) => {
    if (!canCancelSession) return;
    setSubmittingCancel(true);
    setCancelError('');
    try {
      await sessionsApi.cancelSession(session.id);
      setCancellingSessionId(undefined);
      setNotice('Đã hủy phiên và giải phóng bàn/phòng thành công trên máy chủ.');
      await loadServerData(true);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Lỗi từ máy chủ';
      setCancelError(`Không thể hủy phiên: ${errMsg}. Lưu ý: Đơn hàng có món ăn không thể hủy.`);
    } finally {
      setSubmittingCancel(false);
    }
  };

  const handleOpenOrdering = async (session: CombinedSession) => {
    setOrderingSessionId(session.id);
    setLoadingOrderDetail(true);
    setOrderDetailError('');
    setAddItemError('');
    try {
      const ord = await ordersApi.getOrder(session.orderId);
      setOrderDetail(ord);
    } catch (err) {
      setOrderDetail(null);
      setOrderDetailError(err instanceof Error ? err.message : 'Không thể tải thông tin đơn hàng từ máy chủ.');
    } finally {
      setLoadingOrderDetail(false);
    }
  };

  const handleAddItemToSessionOrder = async (e: SyntheticEvent) => {
    e.preventDefault();
    if (!orderDetail || !selectedCatalogId || submittingAddItem) return;

    setSubmittingAddItem(true);
    setAddItemError('');
    try {
      const updated = await ordersApi.addItemToOrder(orderDetail.id, {
        catalogItemId: selectedCatalogId,
        quantity: orderQuantity,
      });
      setOrderDetail(updated);
      setSelectedCatalogId('');
      setOrderQuantity(1);
      setNotice('Đã thêm món vào đơn của phiên.');
      void loadServerData(true);
    } catch (err) {
      setAddItemError(err instanceof Error ? err.message : 'Không thể thêm món vào đơn hàng');
    } finally {
      setSubmittingAddItem(false);
    }
  };

  const openStartModal = () => {
    setSelectedResourceId(availableBilliardsAndKaraoke[0]?.id || '');
    setStartError('');
    setStartingModalOpen(true);
  };

  const navigateToOrder = (orderId: string) => {
    setOrderingSessionId(undefined);
    setEndedSummary(null);
    void navigate(`/orders?order=${orderId}`);
  };

  const endingSession = combinedSessions.find((s) => s.id === endingSessionId);
  const cancellingSession = combinedSessions.find((s) => s.id === cancellingSessionId);
  const orderingSession = combinedSessions.find((s) => s.id === orderingSessionId);
  const canShowOperationalContent = canOperate && Boolean(activeBranchId) && !isFnbOnly;

  const renderOperationalBody = () => {
    if (loading && serverSessions.length === 0) {
      return (
        <output className="panel block p-8 text-center text-sm text-slate-500">
          Đang tải danh sách phiên sử dụng…
        </output>
      );
    }
    return (
      <>
        <div className="metric-grid">
          <StatCard
            label="Phiên đang hoạt động"
            value={activeSessions.length.toString().padStart(2, '0')}
            detail="Đồng hồ cập nhật tự động mỗi 15s"
            icon={Play}
            tone="green"
          />
          <StatCard
            label="Cước giờ đang chạy"
            value={money(totalRunningEstimate)}
            detail="Tạm tính theo snapshot giá mở phiên"
            icon={Clock3}
            tone="blue"
          />
          <StatCard
            label="Đã kết thúc"
            value={completedSessions.length.toString().padStart(2, '0')}
            detail="Cước giờ chính thức chốt vào đơn"
            icon={History}
          />
          <StatCard
            label="Sẵn sàng mở phiên"
            value={availableBilliardsAndKaraoke.length.toString().padStart(2, '0')}
            detail="Bàn bi-a và phòng karaoke khả dụng"
            icon={CircleDot}
            tone="amber"
          />
        </div>

        <SessionsTablePanel
          tab={tab}
          typeFilter={typeFilter}
          query={query}
          activeCount={activeSessions.length}
          filtered={filtered}
          visibleSessions={visibleSessions}
          currentPage={currentPage}
          pageCount={pageCount}
          highlightedSessionId={searchParams.get('session')}
          canCancelSession={canCancelSession}
          onTabChange={(nextTab) => {
            setTab(nextTab);
            setPage(1);
          }}
          onTypeFilterChange={(nextFilter) => {
            setTypeFilter(nextFilter);
            setPage(1);
          }}
          onQueryChange={(nextQuery) => {
            setQuery(nextQuery);
            setPage(1);
          }}
          onPageChange={setPage}
          onOpenStartModal={openStartModal}
          onOpenOrdering={(session) => void handleOpenOrdering(session)}
          onOpenEnding={(sessionId) => {
            setEndError('');
            setEndingSessionId(sessionId);
          }}
          onOpenCancelling={(sessionId) => {
            setCancelError('');
            setCancellingSessionId(sessionId);
          }}
          onNavigateOrder={navigateToOrder}
        />
      </>
    );
  };

  return (
    <div className="stack">
      <PageHeader
        eyebrow="DỊCH VỤ THEO GIỜ · BI-A & KARAOKE"
        title="Phiên sử dụng"
        description="Theo dõi thời gian thực tế, gọi thêm món ăn đồ uống, và chốt cước giờ chính xác từ máy chủ."
        actions={
          canShowOperationalContent ? (
            <div className="flex items-center gap-3">
              <ConnectionStatus online={onlineStatus === 'ONLINE'} />
              <Button
                variant="secondary"
                onClick={() => void loadServerData()}
                disabled={refreshing}
                title="Làm mới dữ liệu từ máy chủ"
              >
                <RefreshCw size={15} className={refreshing ? 'animate-spin' : ''} /> Làm mới
              </Button>
              <Button onClick={openStartModal}>
                <Plus size={17} /> Mở phiên mới
              </Button>
            </div>
          ) : undefined
        }
      />

      {profile.isPending && <output className="panel block p-6">Đang kiểm tra quyền truy cập…</output>}
      {profile.isError && (
        <div role="alert" className="panel flex items-center justify-between gap-3 p-6">
          <span>Không thể kiểm tra quyền: {profile.error.message}</span>
          <Button variant="secondary" onClick={() => void profile.refetch()}>
            Thử lại
          </Button>
        </div>
      )}
      {profile.isSuccess && !canOperate && (
        <p className="panel p-6">Tài khoản không có quyền vận hành phiên sử dụng tại chi nhánh.</p>
      )}
      {canOperate && !activeBranchId && (
        <p className="panel p-6">Tài khoản chưa được cấp quyền cho chi nhánh nào.</p>
      )}
      {canOperate && activeBranchId && isFnbOnly && (
        <div className="panel p-6">
          <p className="text-sm text-slate-700">
            Doanh nghiệp đang cấu hình mô hình <strong>F&amp;B / Nhà hàng</strong>. Vui lòng tạo và phục vụ đơn theo bàn tại{' '}
            <button type="button" className="font-semibold text-teal-700 underline" onClick={() => navigate('/orders')}>
              Bán hàng &amp; đơn hàng
            </button>{' '}
            hoặc{' '}
            <button type="button" className="font-semibold text-teal-700 underline" onClick={() => navigate('/resources')}>
              Quản lý bàn
            </button>
            .
          </p>
        </div>
      )}

      {notice && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800">
          <span>{notice}</span>
          <button type="button" className="font-medium underline" onClick={() => setNotice(null)}>
            Đóng
          </button>
        </div>
      )}

      {canOperate && activeBranchId && loadError && (
        <div role="alert" className="panel flex items-center justify-between gap-3 border-rose-200 bg-rose-50/70 p-4 text-xs text-rose-700">
          <span>Không thể đồng bộ phiên sử dụng từ máy chủ: {loadError}</span>
          <Button variant="secondary" size="sm" onClick={() => void loadServerData()}>
            Thử lại
          </Button>
        </div>
      )}

      {canShowOperationalContent && renderOperationalBody()}

      <StartSessionModal
        isOpen={startingModalOpen}
        isPendingIndustry={industry.isPending}
        industryError={industry.error}
        isSuccessIndustry={industry.isSuccess}
        availableResources={availableBilliardsAndKaraoke}
        selectedResourceId={selectedResourceId}
        submitting={submittingStart}
        startError={startError}
        onSelectResource={setSelectedResourceId}
        onRetryIndustry={() => void industry.refetch()}
        onNavigateResources={() => void navigate('/resources')}
        onClose={() => setStartingModalOpen(false)}
        onSubmit={handleStartSession}
      />

      <EndSessionModal
        session={endingSession}
        submitting={submittingEnd}
        endError={endError}
        onClose={() => setEndingSessionId(undefined)}
        onConfirm={handleEndSession}
      />

      <EndedSummaryModal
        summary={endedSummary}
        canCollectPayment={canCollectPayment}
        onClose={() => setEndedSummary(null)}
        onNavigateOrder={navigateToOrder}
      />

      <CancelSessionModal
        session={canCancelSession ? cancellingSession : undefined}
        submitting={submittingCancel}
        cancelError={cancelError}
        onClose={() => setCancellingSessionId(undefined)}
        onConfirm={handleCancelSession}
      />

      <SessionOrderingModal
        session={orderingSession}
        orderDetail={orderDetail}
        loading={loadingOrderDetail}
        orderDetailError={orderDetailError}
        catalogItems={catalogItems}
        selectedCatalogId={selectedCatalogId}
        orderQuantity={orderQuantity}
        submittingAddItem={submittingAddItem}
        addItemError={addItemError}
        onSelectCatalogId={setSelectedCatalogId}
        onQuantityChange={setOrderQuantity}
        onAddItem={handleAddItemToSessionOrder}
        onClose={() => setOrderingSessionId(undefined)}
        onNavigateOrder={navigateToOrder}
      />
    </div>
    {creating && <Modal title="Mở phiên sử dụng" closeOnBackdrop={false} onClose={() => { if (!start.isPending) setCreating(false); }}><form className="stack" onSubmit={submit}>
      <label className="field"><span className="label">Chọn {noun} đang sẵn sàng</span><select className="select" required value={resourceId} disabled={!resources.isSuccess || start.isPending} onChange={event => setResourceId(event.target.value)}><option value="">Chọn {noun}</option>{available.map(item => <option key={item.id} value={item.id}>{item.name} ({item.code})</option>)}</select></label>
      <label className="field"><span className="label">Bảng giá áp dụng *</span><select className="select" required value={policyId} disabled={!policies.isSuccess || policies.isFetching || start.isPending} onChange={event => setPolicyId(event.target.value)}><option value="">{policies.isFetching ? 'Đang tải bảng giá…' : 'Chọn bảng giá'}</option>{policies.data?.filter(policy => policy.active).map(policy => <option key={policy.id} value={policy.id}>{policy.name} · {policy.ratePerUnit.toLocaleString('vi-VN')} đ / {policy.unitDurationMinutes === 60 ? 'giờ' : `${policy.unitDurationMinutes} phút`}</option>)}</select></label>
      {policies.isError && <p role="alert">Không tải được bảng giá: {policies.error.message} <Button variant="secondary" size="sm" onClick={() => void policies.refetch()}>Thử lại</Button></p>}
      {policies.isSuccess && !policies.data.some(policy => policy.active) && <p>Chưa có bảng giá hoạt động. Hãy liên hệ chủ doanh nghiệp để thêm bảng giá.</p>}
      {resources.isError && <p role="alert">Không tải được danh sách: {resources.error.message} <Button variant="secondary" size="sm" onClick={() => void resources.refetch()}>Thử lại</Button></p>}
      {start.isError && <p role="alert">Chưa xác nhận được phiên: {start.error.message}. Kiểm tra danh sách trước khi thử lại.</p>}
      <div className="flex justify-end gap-2"><Button variant="secondary" disabled={start.isPending} onClick={() => setCreating(false)}>Quay lại</Button><Button type="submit" disabled={!resourceId || !policyId || !policies.isSuccess || policies.isFetching || start.isPending}>Mở phiên</Button></div>
    </form></Modal>}
    {confirm && selected && <Modal title={confirm === 'end' ? 'Kết thúc phiên' : 'Hủy phiên'} closeOnBackdrop={false} onClose={() => { if (!change.isPending) setConfirm(null); }}><div className="stack">
      <p>{confirm === 'end' ? 'Máy chủ sẽ chốt thời gian, tính tiền giờ và chuyển đơn sang chờ thanh toán.' : 'Chỉ hủy được phiên khi đơn chưa có món; bàn/phòng sẽ được trả trống.'}</p>
      {change.isError && <p role="alert">Chưa xác nhận được kết quả: {change.error.message}. Kiểm tra lại trạng thái phiên.</p>}
      <div className="flex justify-end gap-2"><Button variant="secondary" disabled={change.isPending} onClick={() => setConfirm(null)}>Quay lại</Button><Button variant={confirm === 'cancel' ? 'danger' : 'primary'} disabled={change.isPending} onClick={() => change.mutate(confirm)}>Xác nhận</Button></div>
    </div></Modal>}
  </div>;
}

export default SessionsPage;
