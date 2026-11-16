import { useEffect, useReducer, useState, type SyntheticEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowUpRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleDot,
  Clock3,
  ExternalLink,
  History,
  Loader2,
  Mic2,
  Play,
  Plus,
  ReceiptText,
  RefreshCw,
  Square,
  Utensils,
  Wifi,
  WifiOff,
  XCircle,
} from 'lucide-react';
import { useAuth } from '@/modules/auth/AuthContext';
import * as catalogApi from '@/modules/catalog/catalogApi';
import * as ordersApi from '@/modules/orders/ordersApi';
import * as resourcesApi from '@/modules/resources/resourcesApi';
import { Badge, Button, EmptyState, Modal, PageHeader, SearchInput, StatCard } from '@/shared/components/ui';
import {
  duration,
  money,
  sessionCharge,
  shortTime,
  useWorkspace,
  type Resource,
  type Session as WorkspaceSession,
} from '@/shared/store/workspace';
import * as sessionsApi from './sessionsApi';
import type { PricingSnapshot, SessionDto, SessionStatus } from './sessionsApi';

function getResourceType(r: resourcesApi.OperationalResourceDto | Resource | undefined): 'BILLIARDS' | 'KARAOKE' | 'TABLE' {
  if (!r) return 'TABLE';
  if ('resourceType' in r) {
    if (r.resourceType === 'ROOM_KARAOKE') return 'KARAOKE';
    if (r.resourceType === 'TABLE_BILLIARDS') return 'BILLIARDS';
    return 'TABLE';
  }
  return r.type;
}

function getResourceCode(r: resourcesApi.OperationalResourceDto | Resource | undefined): string | undefined {
  if (!r) return undefined;
  if ('code' in r) return r.code;
  return undefined;
}

interface CombinedSession {
  id: string;
  tenantId?: string;
  branchId: string;
  resourceId: string;
  orderId: string;
  resourceName: string;
  resourceCode?: string;
  resourceType: 'BILLIARDS' | 'KARAOKE' | 'TABLE';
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
  ACTIVE: 'Đang chơi', COMPLETED: 'Đã chốt', CANCELLED: 'Đã hủy',
};
const sessionStatusTones = { ACTIVE: 'green', COMPLETED: 'neutral', CANCELLED: 'red' } as const;

function sessionDuration(session: CombinedSession): string {
  if (session.status === 'ACTIVE') return duration(session.startedAt);
  if (session.durationMinutes !== undefined) return `${session.durationMinutes} phút`;
  return duration(session.startedAt, session.endedAt || undefined);
}

function ConnectionStatus({ online }: Readonly<{ online: boolean }>) {
  if (online) return <span className="flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-700"><Wifi size={14} /> Backend Online</span>;
  return <span className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-500"><WifiOff size={14} /> Chế độ Offline</span>;
}

export function SessionsPage() {
  const { session: authSession } = useAuth();
  const { branch, resources: localResources, sessions: localSessions, orders: localOrders, actions, notify } = useWorkspace();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  // Active branch resolution
  const activeBranchId = authSession?.activeBranchId || branch.id;
  const industry = useQuery({ queryKey: ['allowed-resource-type', authSession?.tenantId], queryFn: resourcesApi.getAllowedResourceType, enabled: !!authSession });

  // Tabs & filters
  const [tab, setTab] = useState<'ACTIVE' | 'COMPLETED' | 'ALL'>('ACTIVE');
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'BILLIARDS' | 'KARAOKE'>('ALL');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);

  // Connection & Server state
  const [onlineStatus, setOnlineStatus] = useState<'ONLINE' | 'OFFLINE' | 'UNKNOWN'>('UNKNOWN');
  const [refreshing, setRefreshing] = useState(false);
  const [serverSessions, setServerSessions] = useState<SessionDto[]>([]);
  const [serverResources, setServerResources] = useState<resourcesApi.OperationalResourceDto[]>([]);
  const [serverOrdersMap, setServerOrdersMap] = useState<Record<string, ordersApi.OrderDto>>({});
  const [catalogItems, setCatalogItems] = useState<catalogApi.CatalogItemDto[]>([]);

  // Modals
  const [startingModalOpen, setStartingModalOpen] = useState(false);
  const [selectedResourceId, setSelectedResourceId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [submittingStart, setSubmittingStart] = useState(false);
  const [startError, setStartError] = useState('');

  // End session modal & result
  const [endingSessionId, setEndingSessionId] = useState<string>();
  const [submittingEnd, setSubmittingEnd] = useState(false);
  const [endError, setEndError] = useState('');
  const [endedSummary, setEndedSummary] = useState<{
    session: CombinedSession;
    durationMinutes: number;
    officialTimeCharge: number;
  } | null>(null);

  // Cancel session modal
  const [cancellingSessionId, setCancellingSessionId] = useState<string>();
  const [submittingCancel, setSubmittingCancel] = useState(false);

  // Add items modal (Gọi món cho phiên)
  const [orderingSessionId, setOrderingSessionId] = useState<string>();
  const [orderDetail, setOrderDetail] = useState<ordersApi.OrderDto | null>(null);
  const [loadingOrderDetail, setLoadingOrderDetail] = useState(false);
  const [selectedCatalogId, setSelectedCatalogId] = useState('');
  const [orderQuantity, setOrderQuantity] = useState(1);
  const [submittingAddItem, setSubmittingAddItem] = useState(false);

  // Visual clock tick counter (updates UI duration every 15s)
  const [, tick] = useReducer((value: number) => value + 1, 0);
  useEffect(() => {
    const timer = window.setInterval(tick, 15_000);
    return () => window.clearInterval(timer);
  }, []);

  // Fetch authoritative sessions, resources, orders from server
  const loadServerData = async (silent = false) => {
    if (!silent) setRefreshing(true);
    try {
      // Fetch resources of branch
      const resList = await resourcesApi.listResources(activeBranchId);
      setServerResources(resList);

      // Try fetching sessions from server endpoint
      let sessList: SessionDto[] = [];
      try {
        sessList = await sessionsApi.listSessions(activeBranchId);
      } catch {
        // Fallback: If listSessions endpoint is unavailable, inspect occupied resources
        const occupied = resList.filter((r) => r.currentSessionId);
        const fetched = await Promise.all(
          occupied.map((r) => sessionsApi.getSession(r.currentSessionId!).catch(() => null))
        );
        sessList = fetched.filter((s): s is SessionDto => s !== null);
      }
      setServerSessions(sessList);

      // Fetch related orders
      try {
        const ordList = await ordersApi.listOrders(activeBranchId);
        const map: Record<string, ordersApi.OrderDto> = {};
        ordList.forEach((o) => {
          map[o.id] = o;
        });
        setServerOrdersMap(map);
      } catch {
        // Non-critical if orders list fails
      }

      // Fetch catalog items for adding items
      try {
        const items = await catalogApi.listCatalogItems();
        setCatalogItems(items.filter((i) => i.isActive));
      } catch {
        // Non-critical
      }

      setOnlineStatus('ONLINE');
      if (!silent) notify(`Đã đồng bộ ${sessList.length} phiên từ máy chủ.`);
    } catch {
      setOnlineStatus('OFFLINE');
      if (!silent) notify('Không thể kết nối máy chủ; sử dụng dữ liệu cục bộ.');
    } finally {
      if (!silent) setRefreshing(false);
    }
  };

  useEffect(() => {
    void loadServerData(true);
  }, [activeBranchId]);

  // Combine server sessions and local workspace sessions for resilience
  const combinedSessions: CombinedSession[] = (() => {
    const list: CombinedSession[] = [];
    const seenIds = new Set<string>();

    // 1. Process server-backed sessions
    for (const ss of serverSessions) {
      seenIds.add(ss.id);
      const res = serverResources.find((r) => r.id === ss.resourceId) ||
        localResources.find((r) => r.id === ss.resourceId);
      const resType = getResourceType(res);

      const snapshot = sessionsApi.parsePricingSnapshot(ss.pricingSnapshot);
      const order = serverOrdersMap[ss.orderId] || localOrders.find((o) => o.id === ss.orderId);

      list.push({
        id: ss.id,
        tenantId: ss.tenantId,
        branchId: ss.branchId,
        resourceId: ss.resourceId,
        orderId: ss.orderId,
        resourceName: res?.name || 'Bàn/Phòng',
        resourceCode: getResourceCode(res),
        resourceType: resType,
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
        orderCode: order?.orderNumber || (order as { code?: string } | undefined)?.code,
      });
    }

    // 2. Process local workspace sessions (if not already synced from server)
    for (const ls of localSessions) {
      if (ls.branchId !== activeBranchId) continue;
      if (seenIds.has(ls.id)) continue;
      const res = localResources.find((r) => r.id === ls.resourceId);
      const order = localOrders.find((o) => o.id === ls.orderId);
      list.push({
        id: ls.id,
        branchId: ls.branchId,
        resourceId: ls.resourceId,
        orderId: ls.orderId,
        resourceName: res?.name || 'Không gian',
        resourceType: res?.type === 'KARAOKE' ? 'KARAOKE' : 'BILLIARDS',
        startedAt: ls.startedAt,
        endedAt: ls.endedAt,
        status: ls.status,
        hourlyRate: ls.hourlyRate,
        blockMinutes: ls.blockMinutes,
        minimumMinutes: ls.minimumMinutes,
        isServerBacked: false,
        orderCode: order?.code,
      });
    }

    return list;
  })();

  // Available resources for starting a new session (only Billiards and Karaoke)
  const availableBilliardsAndKaraoke = (() => {
    return serverResources.filter(
      (r) => r.resourceType === industry.data && r.resourceType !== 'TABLE_FNB'
        && (r.status === 'AVAILABLE' || r.status === 'RESERVED')
    );
  })();

  // Filtered sessions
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

  // Active metrics
  const activeSessions = combinedSessions.filter((s) => s.status === 'ACTIVE');
  const completedSessions = combinedSessions.filter((s) => s.status === 'COMPLETED');

  // Total running estimate
  const totalRunningEstimate = activeSessions.reduce((sum, s) => {
    if (s.pricingSnapshot) {
      const { estimatedCharge } = sessionsApi.calculateUiTimeCharge(s.startedAt, null, s.pricingSnapshot);
      return sum + estimatedCharge;
    }
    return sum + sessionCharge(s as WorkspaceSession);
  }, 0);

  // Handle URL param session selection if present (keep session after reload)
  useEffect(() => {
    const targetSessionId = searchParams.get('session');
    const match = combinedSessions.find((s) => s.id === targetSessionId);
    if (!match || match.status === tab || tab === 'ALL') return;
    setTab(match.status === 'CANCELLED' ? 'ALL' : match.status);
  }, [searchParams, combinedSessions.length]);

  // ACTION: Bắt đầu phiên mới (Start Session)
  const handleStartSession = async (e: SyntheticEvent) => {
    e.preventDefault();
    if (!selectedResourceId || submittingStart) return;

    setSubmittingStart(true);
    setStartError('');
    try {
      // Call Backend API
      const created = await sessionsApi.startSession({
        resourceId: selectedResourceId,
        branchId: activeBranchId,
      });

      // Synchronize local workspace state
      actions.startResource(selectedResourceId, customerName.trim() || undefined);

      setStartingModalOpen(false);
      setSelectedResourceId('');
      setCustomerName('');
      notify(`Đã mở phiên thành công trên máy chủ cho ${created.id.slice(0, 8)}!`);
      await loadServerData(true);
      setTab('ACTIVE');
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Lỗi kết nối';
      setStartError(`Không thể mở phiên: ${errMsg}.`);
    } finally {
      setSubmittingStart(false);
    }
  };

  // ACTION: Chốt phiên (End Session) - Server quyết định thời lượng và tiền
  const handleEndSession = async (session: CombinedSession) => {
    setSubmittingEnd(true);
    setEndError('');
    try {
      const endedDto = await sessionsApi.endSession(session.id);

      // Update workspace local state
      actions.checkout(session.orderId);

      setEndingSessionId(undefined);
      setEndedSummary({
        session,
        durationMinutes: endedDto.durationMinutes,
        officialTimeCharge: endedDto.timeCharge,
      });
      notify('Máy chủ đã chốt phiên và cập nhật cước giờ vào đơn hàng!');
      await loadServerData(true);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Không thể kết nối';
      setEndError(`Không thể chốt phiên: ${errMsg}.`);
    } finally {
      setSubmittingEnd(false);
    }
  };

  // ACTION: Hủy phiên (Cancel Session)
  const handleCancelSession = async (session: CombinedSession) => {
    setSubmittingCancel(true);
    try {
      await sessionsApi.cancelSession(session.id);
      actions.cancelOrder(session.orderId, 'Hủy phiên từ giao diện');
      setCancellingSessionId(undefined);
      notify('Đã hủy phiên và giải phóng bàn/phòng thành công trên máy chủ!');
      await loadServerData(true);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Lỗi từ máy chủ';
      notify(`Không thể hủy phiên: ${errMsg}. Lưu ý: Đơn hàng có món ăn không thể hủy.`);
    } finally {
      setSubmittingCancel(false);
    }
  };

  // ACTION: Mở modal gọi món cho phiên
  const handleOpenOrdering = async (session: CombinedSession) => {
    setOrderingSessionId(session.id);
    setLoadingOrderDetail(true);
    try {
      const ord = await ordersApi.getOrder(session.orderId);
      setOrderDetail(ord);
    } catch {
      // Look up in local orders
      const local = localOrders.find((o) => o.id === session.orderId);
      if (local) {
        setOrderDetail({
          id: local.id,
          orderNumber: local.code,
          tenantId: '',
          branchId: activeBranchId,
          status: local.status,
          items: local.items.map((i, idx) => ({
            id: String(idx),
            catalogItemId: i.productId,
            itemName: i.name,
            unitPrice: i.price,
            quantity: i.quantity,
            totalPrice: i.price * i.quantity,
          })),
          subtotal: local.items.reduce((s, i) => s + i.price * i.quantity, 0),
          timeCharge: local.timeCharge,
          taxAmount: 0,
          discountAmount: 0,
          totalAmount: local.items.reduce((s, i) => s + i.price * i.quantity, 0),
          createdAt: local.createdAt,
          updatedAt: local.createdAt,
        });
      }
    } finally {
      setLoadingOrderDetail(false);
    }
  };

  // ACTION: Thêm món vào đơn của phiên
  const handleAddItemToSessionOrder = async (e: SyntheticEvent) => {
    e.preventDefault();
    if (!orderDetail || !selectedCatalogId || submittingAddItem) return;

    setSubmittingAddItem(true);
    try {
      const updated = await ordersApi.addItemToOrder(orderDetail.id, {
        catalogItemId: selectedCatalogId,
        quantity: orderQuantity,
      });
      setOrderDetail(updated);
      actions.addItem(orderDetail.id, selectedCatalogId);
      setSelectedCatalogId('');
      setOrderQuantity(1);
      notify('Đã thêm món vào đơn của phiên!');
      void loadServerData(true);
    } catch (err) {
      // Fallback local
      actions.addItem(orderDetail.id, selectedCatalogId);
      const item = catalogItems.find((i) => i.id === selectedCatalogId);
      if (item) {
        setOrderDetail((prev) => {
          if (!prev) return null;
          return {
            ...prev,
            items: [
              ...prev.items,
              {
                id: crypto.randomUUID(),
                catalogItemId: item.id,
                itemName: item.name,
                unitPrice: item.basePrice,
                quantity: orderQuantity,
                totalPrice: item.basePrice * orderQuantity,
              },
            ],
            subtotal: prev.subtotal + item.basePrice * orderQuantity,
          };
        });
      }
      setSelectedCatalogId('');
      setOrderQuantity(1);
      const errMsg = err instanceof Error ? err.message : 'Lỗi kết nối';
      notify(`Đã thêm món ở chế độ cục bộ: ${errMsg}`);
    } finally {
      setSubmittingAddItem(false);
    }
  };

  const endingSession = combinedSessions.find((s) => s.id === endingSessionId);
  const cancellingSession = combinedSessions.find((s) => s.id === cancellingSessionId);
  const orderingSession = combinedSessions.find((s) => s.id === orderingSessionId);

  return (
    <div className="stack">
      <PageHeader
        eyebrow="DỊCH VỤ THEO GIỜ · BI-A & KARAOKE"
        title="Phiên sử dụng"
        description="Theo dõi thời gian thực tế, gọi thêm món ăn đồ uống, và chốt cước giờ chính xác từ máy chủ."
        actions={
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
            <Button
              onClick={() => {
                setSelectedResourceId(availableBilliardsAndKaraoke[0]?.id || '');
                setCustomerName('');
                setStartError('');
                setStartingModalOpen(true);
              }}
            >
              <Plus size={17} /> Mở phiên mới
            </Button>
          </div>
        }
      />

      {/* METRIC CARDS */}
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

      {/* MAIN SESSIONS PANEL */}
      <section className="panel">
        <div className="toolbar flex-wrap gap-3">
          <div className="tabs">
            {[
              ['ACTIVE', 'Đang hoạt động'],
              ['COMPLETED', 'Đã kết thúc'],
              ['ALL', 'Tất cả phiên'],
            ].map(([value, label]) => (
              <button
                key={value}
                onClick={() => {
                  setTab(value as typeof tab);
                  setPage(1);
                }}
                className={`tab ${tab === value ? 'active' : ''}`}
              >
                {value === 'ACTIVE' && <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />}
                {label}
                {value === 'ACTIVE' && (
                  <span className="rounded-md bg-emerald-100 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                    {activeSessions.length}
                  </span>
                )}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <select
              className="select text-xs py-1.5 h-9"
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value as typeof typeFilter);
                setPage(1);
              }}
            >
              <option value="ALL">Tất cả loại dịch vụ</option>
              <option value="BILLIARDS">Bàn bi-a</option>
              <option value="KARAOKE">Phòng karaoke</option>
            </select>

            <SearchInput
              value={query}
              onChange={(val) => {
                setQuery(val);
                setPage(1);
              }}
              placeholder="Tìm bàn, phòng, mã đơn..."
            />
          </div>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            title={tab === 'ACTIVE' ? 'Chưa có phiên đang hoạt động' : 'Chưa tìm thấy phiên phù hợp'}
            description={
              tab === 'ACTIVE'
                ? 'Mở một bàn bi-a hoặc phòng karaoke để bắt đầu phục vụ khách hàng.'
                : 'Các phiên đã hoàn thành sẽ xuất hiện tại đây sau khi chốt phiên.'
            }
            action={
              <Button
                variant="secondary"
                onClick={() => {
                  setSelectedResourceId(availableBilliardsAndKaraoke[0]?.id || '');
                  setCustomerName('');
                  setStartError('');
                  setStartingModalOpen(true);
                }}
              >
                <Plus size={15} /> Mở phiên mới
              </Button>
            }
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Không gian & Dịch vụ</th>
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
                {visibleSessions.map((session) => {
                  const Icon = session.resourceType === 'KARAOKE' ? Mic2 : CircleDot;
                  const isActive = session.status === 'ACTIVE';

                  // Calculate estimated charge for active sessions, or show official charge
                  let displayCharge = 0;
                  let isOfficialCharge = false;

                  if (isActive) {
                    if (session.pricingSnapshot) {
                      const { estimatedCharge } = sessionsApi.calculateUiTimeCharge(
                        session.startedAt,
                        null,
                        session.pricingSnapshot
                      );
                      displayCharge = estimatedCharge;
                    } else {
                      displayCharge = sessionCharge(session as WorkspaceSession);
                    }
                  } else {
                    displayCharge = session.timeCharge ?? 0;
                    isOfficialCharge = true;
                  }

                  return (
                    <tr key={session.id} className={session.id === searchParams.get('session') ? 'bg-teal-50/50' : ''}>
                      <td>
                        <div className="flex items-center gap-3">
                          <span
                            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                              session.resourceType === 'KARAOKE'
                                ? 'bg-violet-100 text-violet-700'
                                : 'bg-teal-100 text-teal-700'
                            }`}
                          >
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
                            onClick={() => navigate(`/orders?order=${session.orderId}`)}
                            className="text-[11px] text-teal-600 hover:underline flex items-center gap-0.5"
                          >
                            Xem POS <ExternalLink size={10} />
                          </button>
                        </div>
                      </td>

                      <td>
                        <span className="font-medium text-slate-800">{shortTime(session.startedAt)}</span>
                        <div className="cell-sub">
                          {new Date(session.startedAt).toLocaleDateString('vi-VN', {
                            day: '2-digit',
                            month: '2-digit',
                          })}
                        </div>
                      </td>

                      <td>
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`font-mono text-sm font-semibold ${
                              isActive ? 'text-teal-700' : 'text-slate-600'
                            }`}
                          >
                            {sessionDuration(session)}
                          </span>
                        </div>
                        <div className="cell-sub">
                          {isActive
                            ? 'Đồng hồ đếm'
                            : `Chốt lúc ${shortTime(session.endedAt || session.startedAt)}`}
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
                        <Badge tone={sessionStatusTones[session.status]}>
                          {sessionStatusLabels[session.status]}
                        </Badge>
                      </td>

                      <td>
                        <div className="flex items-center justify-end gap-1.5">
                          {isActive && (
                            <>
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => void handleOpenOrdering(session)}
                                title="Gọi thêm món vào đơn của phiên"
                              >
                                <Utensils size={13} /> Gọi món
                              </Button>

                              <Button
                                size="sm"
                                onClick={() => { setEndError(''); setEndingSessionId(session.id); }}
                                title="Dừng phiên và chốt cước giờ qua máy chủ"
                              >
                                <Square size={13} /> Chốt phiên
                              </Button>

                              <button
                                onClick={() => setCancellingSessionId(session.id)}
                                title="Hủy phiên (chỉ khi chưa có món)"
                                className="icon-button text-slate-400 hover:text-rose-600"
                              >
                                <XCircle size={16} />
                              </button>
                            </>
                          )}

                          {!isActive && (
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => navigate(`/orders?order=${session.orderId}`)}
                              title="Xem chi tiết đơn hàng và hóa đơn"
                            >
                              <ArrowUpRight size={13} /> Xem đơn
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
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
                onClick={() => setPage(currentPage - 1)}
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
                onClick={() => setPage(currentPage + 1)}
                aria-label="Trang phiên tiếp theo"
              >
                <ChevronRight size={15} />
              </Button>
            </div>
          </div>
        )}
      </section>

      {/* MODAL 1: MỞ PHIÊN MỚI (START SESSION) */}
      {startingModalOpen && (
        <Modal
          title="Mở phiên sử dụng mới"
          description="Chọn bàn bi-a hoặc phòng karaoke để bắt đầu tính giờ phục vụ."
          onClose={() => {
            if (!submittingStart) setStartingModalOpen(false);
          }}
        >
          {industry.isPending && <p>Đang kiểm tra ngành doanh nghiệp…</p>}
          {industry.isError && (
            <div role="alert"><p>Không xác định được ngành: {industry.error.message}</p><Button variant="secondary" onClick={() => void industry.refetch()}>Thử lại</Button></div>
          )}
          {industry.isSuccess && availableBilliardsAndKaraoke.length === 0 && (
            <EmptyState
              title="Không còn bàn / phòng trống"
              description="Tất cả bàn bi-a và phòng karaoke đang có khách hoặc đang bảo trì."
              action={<Button onClick={() => navigate('/resources')}>Quản lý bàn & phòng</Button>}
            />
          )}
          {industry.isSuccess && availableBilliardsAndKaraoke.length > 0 && (
            <form className="stack" onSubmit={handleStartSession}>
              <label className="field">
                <span className="label">Chọn bàn / phòng sẵn sàng *</span>
                <select
                  className="select"
                  required
                  value={selectedResourceId}
                  onChange={(e) => setSelectedResourceId(e.target.value)}
                  disabled={submittingStart}
                >
                  {availableBilliardsAndKaraoke.map((res) => {
                    const isKaraoke = getResourceType(res) === 'KARAOKE';
                    const code = getResourceCode(res);
                    return (
                      <option key={res.id} value={res.id}>
                        {isKaraoke ? '🎤' : '🎱'} {res.name} {code ? `(${code})` : ''} · Sức chứa: {res.capacity} người
                        {res.status === 'RESERVED' ? ' (Đã đặt trước)' : ''}
                      </option>
                    );
                  })}
                </select>
              </label>

              <label className="field">
                <span className="label">
                  Tên khách hàng hoặc ghi chú <span className="font-normal text-slate-400">(tùy chọn)</span>
                </span>
                <input
                  className="input"
                  placeholder="Ví dụ: Nhóm anh Tuấn, Bàn 3 VIP..."
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  disabled={submittingStart}
                />
              </label>

              <div className="rounded-xl border border-teal-100 bg-teal-50/70 p-4 text-xs text-teal-800 leading-relaxed">
                <strong>Quy tắc hệ thống:</strong> Ngay khi nhấn bắt đầu, máy chủ sẽ ghi nhận thời điểm mở phiên chuẩn
                UTC và tự động khởi tạo đơn hàng liên kết 1-1 để bạn có thể gọi thêm đồ ăn, nước uống.
              </div>
              {startError && <p role="alert" className="text-rose-700">{startError}</p>}

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  variant="secondary"
                  disabled={submittingStart}
                  onClick={() => setStartingModalOpen(false)}
                >
                  Hủy
                </Button>
                <Button type="submit" disabled={submittingStart || !selectedResourceId}>
                  {submittingStart ? (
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
      )}

      {/* MODAL 2: XÁC NHẬN CHỐT PHIÊN (END SESSION) */}
      {endingSession && (
        <Modal
          title={`Chốt phiên · ${endingSession.resourceName}`}
          description="Dừng tính giờ và cập nhật cước giờ chính thức vào đơn hàng."
          onClose={() => {
            if (!submittingEnd) setEndingSessionId(undefined);
          }}
        >
          <div className="stack">
            <div className="rounded-xl bg-slate-50 p-4 border border-slate-100 text-sm">
              <div className="flex justify-between py-1">
                <span className="text-slate-500">Bắt đầu lúc:</span>
                <span className="font-medium text-slate-700">{shortTime(endingSession.startedAt)}</span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-slate-500">Thời gian sử dụng tạm tính:</span>
                <span className="font-mono font-semibold text-teal-700">{duration(endingSession.startedAt)}</span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-slate-500">Đơn giá:</span>
                <span className="font-medium">{money(endingSession.hourlyRate)}/giờ</span>
              </div>
              <div className="mt-3 pt-3 border-t border-slate-200 flex justify-between items-baseline">
                <span className="text-slate-600 font-medium">Cước giờ dự kiến:</span>
                <strong className="text-xl text-teal-700">
                  {money(
                    endingSession.pricingSnapshot
                      ? sessionsApi.calculateUiTimeCharge(endingSession.startedAt, null, endingSession.pricingSnapshot)
                          .estimatedCharge
                      : sessionCharge(endingSession as WorkspaceSession)
                  )}
                </strong>
              </div>
            </div>

            <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 leading-relaxed">
              <AlertCircle size={15} className="mt-0.5 shrink-0 text-amber-600" />
              <span>
                Thời lượng và cước giờ chính thức được máy chủ quyết định tại thời điểm nhận lệnh chốt phiên theo quy
                tắc block {endingSession.blockMinutes} phút (tối thiểu {endingSession.minimumMinutes} phút).
              </span>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              {endError && <p role="alert" className="text-rose-700">{endError}</p>}
              <Button
                variant="secondary"
                disabled={submittingEnd}
                onClick={() => setEndingSessionId(undefined)}
              >
                Tiếp tục sử dụng
              </Button>
              <Button
                disabled={submittingEnd}
                onClick={() => void handleEndSession(endingSession)}
              >
                {submittingEnd ? (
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
      )}

      {/* MODAL 3: KẾT QUẢ CHỐT PHIÊN TỪ MÁY CHỦ */}
      {endedSummary && (
        <Modal
          title="Chốt phiên thành công"
          description={`Máy chủ đã xác nhận cước giờ cho ${endedSummary.session.resourceName}.`}
          onClose={() => setEndedSummary(null)}
        >
          <div className="stack">
            <div className="flex flex-col items-center justify-center p-4 text-center">
              <div className="h-12 w-12 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mb-2">
                <CheckCircle2 size={28} />
              </div>
              <h3 className="font-semibold text-slate-800 text-base">Cước giờ chính thức từ máy chủ</h3>
              <div className="mt-1 text-2xl font-bold text-teal-700">{money(endedSummary.officialTimeCharge)}</div>
              <div className="text-xs text-slate-500 mt-1">
                Thời gian tính tiền: <strong>{endedSummary.durationMinutes} phút</strong>
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 p-3.5 text-xs text-slate-600 leading-relaxed border border-slate-100">
              Đơn hàng <strong>{endedSummary.session.orderCode || endedSummary.session.orderId.slice(0, 8)}</strong> đã
              được chuyển sang trạng thái <strong>Chờ thanh toán</strong>. Bạn có thể tiến hành thu tiền ngay để giải
              phóng bàn/phòng.
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={() => setEndedSummary(null)}>
                Đóng
              </Button>
              <Button
                onClick={() => {
                  const ordId = endedSummary.session.orderId;
                  setEndedSummary(null);
                  void navigate(`/orders?order=${ordId}`);
                }}
              >
                <ReceiptText size={16} /> Chuyển sang thanh toán
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* MODAL 4: HỦY PHIÊN (CANCEL SESSION) */}
      {cancellingSession && (
        <Modal
          title={`Hủy phiên · ${cancellingSession.resourceName}`}
          description="Hủy phiên sẽ giải phóng bàn/phòng và hủy đơn hàng liên kết."
          onClose={() => {
            if (!submittingCancel) setCancellingSessionId(undefined);
          }}
        >
          <div className="stack">
            <p className="text-sm text-slate-600 leading-relaxed">
              Bạn có chắc chắn muốn hủy phiên của <strong>{cancellingSession.resourceName}</strong>?
            </p>
            <div className="rounded-xl border border-rose-100 bg-rose-50 p-3.5 text-xs text-rose-800 leading-relaxed">
              <strong>Lưu ý:</strong> Theo quy tắc an toàn (Invariants), phiên chỉ có thể hủy khi đơn hàng chưa có bất
              kỳ món ăn nào hoặc đã xóa hết món. Cước giờ sẽ trở về 0 và bàn sẽ lập tức sẵn sàng đón khách mới.
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                variant="secondary"
                disabled={submittingCancel}
                onClick={() => setCancellingSessionId(undefined)}
              >
                Quay lại
              </Button>
              <Button
                variant="danger"
                disabled={submittingCancel}
                onClick={() => void handleCancelSession(cancellingSession)}
              >
                {submittingCancel ? (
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
      )}

      {/* MODAL 5: GỌI THÊM MÓN CHO PHIÊN (ORDER ITEMS) */}
      {orderingSession && (
        <Modal
          title={`Gọi món cho ${orderingSession.resourceName}`}
          description={`Thêm món ăn / nước uống trực tiếp vào đơn hàng ${orderingSession.orderCode || orderingSession.orderId.slice(0, 8)}.`}
          onClose={() => setOrderingSessionId(undefined)}
        >
          <div className="stack">
            {loadingOrderDetail ? (
              <div className="flex items-center justify-center p-8 text-slate-500 text-sm gap-2">
                <Loader2 size={18} className="animate-spin" /> Đang tải thông tin đơn hàng...
              </div>
            ) : (
              <>
                {/* Form thêm món */}
                <form onSubmit={handleAddItemToSessionOrder} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 stack">
                  <div className="text-xs font-semibold uppercase tracking-wider text-slate-600">Thêm món mới</div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div className="md:col-span-2">
                      <select
                        className="select w-full"
                        value={selectedCatalogId}
                        onChange={(e) => setSelectedCatalogId(e.target.value)}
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
                        min="1"
                        max="99"
                        className="input w-full"
                        value={orderQuantity}
                        onChange={(e) => setOrderQuantity(Number(e.target.value))}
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

                {/* Danh sách món hiện có trong đơn */}
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                    Các món đã gọi ({orderDetail?.items.length ?? 0} món)
                  </div>
                  {!orderDetail?.items || orderDetail.items.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-slate-200 p-5 text-center text-xs text-slate-400">
                      Chưa có món ăn hay đồ uống nào được gọi cho phiên này.
                    </div>
                  ) : (
                    <div className="max-h-52 overflow-y-auto divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
                      {orderDetail.items.map((item) => (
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
                  <Button variant="secondary" onClick={() => setOrderingSessionId(undefined)}>
                    Đóng
                  </Button>
                  <Button
                    onClick={() => {
                      const ordId = orderingSession.orderId;
                      setOrderingSessionId(undefined);
                      void navigate(`/orders?order=${ordId}`);
                    }}
                  >
                    Xem toàn bộ đơn trong POS <ArrowUpRight size={14} />
                  </Button>
                </div>
              </>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}

export default SessionsPage;
