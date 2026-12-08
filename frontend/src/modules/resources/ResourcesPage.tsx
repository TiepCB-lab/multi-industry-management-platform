import { useEffect, useState, type SubmitEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowUpRight, Clock3, Layers3, Pencil, Plus, Users } from 'lucide-react';
import { useAuth } from '@/modules/auth/AuthContext';
import { getProfile } from '@/shared/api/managementApi';
import { Badge, Button, EmptyState, Modal, PageHeader, SearchInput } from '@/shared/components/ui';
import { createResource, getAllowedResourceType, getOperationalView, listResources, updateResource, type OperationalResourceDto, type ResourceOperationalView, type ResourceRequest, type ResourceType } from './resourcesApi';
import { assignZone, listZones, type ResourceZone } from './zonesApi';
import { ZonesPanel } from './ZonesPanel';
import { FloorPlanView } from './FloorPlanView';
import type { Resource } from '@/shared/store/model';

type ResourceViewMode = 'cards' | 'map' | 'list';
type OperationalResourceItem = ResourceOperationalView['resources'][number];
type LiveState = OperationalResourceItem['state'];

const VIEW_STORAGE_KEY = 'mimp.resources.view.v1';
const UNASSIGNED_ZONE = '__unassigned__';
const types = { TABLE_FNB: 'Bàn ăn & cà phê', TABLE_BILLIARDS: 'Bàn bi-a', ROOM_KARAOKE: 'Phòng karaoke' } as const;
const statuses: Record<LiveState, string> = {
  AVAILABLE: 'Sẵn sàng',
  OCCUPIED: 'Đang phục vụ',
  PENDING_PAYMENT: 'Chờ thanh toán',
  RESERVED: 'Đã đặt trước',
  MAINTENANCE: 'Bảo trì',
  INCONSISTENT: 'Cần kiểm tra',
};
const statusTones: Record<LiveState, 'green' | 'blue' | 'amber' | 'neutral' | 'red'> = {
  AVAILABLE: 'green',
  OCCUPIED: 'blue',
  PENDING_PAYMENT: 'amber',
  RESERVED: 'amber',
  MAINTENANCE: 'neutral',
  INCONSISTENT: 'red',
};
const editableStatuses = [
  ['AVAILABLE', 'Sẵn sàng'],
  ['RESERVED', 'Đã đặt trước'],
  ['MAINTENANCE', 'Bảo trì'],
] as const;

function readSavedView(): ResourceViewMode {
  try {
    const saved = globalThis.localStorage?.getItem(VIEW_STORAGE_KEY);
    if (saved === 'cards' || saved === 'map' || saved === 'list') return saved;
  } catch {
    // Ignore restricted storage environments.
  }
  return 'cards';
}

function saveViewPreference(mode: ResourceViewMode) {
  try {
    globalThis.localStorage?.setItem(VIEW_STORAGE_KEY, mode);
  } catch {
    // Ignore restricted storage environments.
  }
}

function resolveResourceNoun(resourceType: ResourceType | undefined) {
  if (resourceType === 'ROOM_KARAOKE') return 'phòng';
  if (resourceType) return 'bàn';
  return 'bàn/phòng';
}

function resolveZoneCellText(zoneId: string | null | undefined, zoneNames: Record<string, string>) {
  if (!zoneId) return 'Chưa phân khu vực';
  return zoneNames[zoneId] ?? 'Không tải được khu vực';
}

function resolveFloorType(resourceType: ResourceType): Resource['type'] {
  if (resourceType === 'TABLE_FNB') return 'TABLE';
  if (resourceType === 'TABLE_BILLIARDS') return 'BILLIARDS';
  return 'KARAOKE';
}

function resolveCardAction(state: LiveState, resourceType: ResourceType): { label: string; clickable: boolean } {
  const isFnb = resourceType === 'TABLE_FNB';
  if (state === 'AVAILABLE') return { label: isFnb ? 'Tạo đơn' : 'Mở phiên', clickable: true };
  if (state === 'OCCUPIED') return { label: isFnb ? 'Xem đơn' : 'Xem phiên', clickable: true };
  if (state === 'PENDING_PAYMENT') return { label: 'Thu tiền', clickable: true };
  if (state === 'RESERVED') return { label: 'Đang giữ chỗ', clickable: false };
  if (state === 'MAINTENANCE') return { label: 'Đang bảo trì', clickable: false };
  return { label: 'Cần kiểm tra', clickable: false };
}

function buildDisplayState(item: OperationalResourceItem, fetching: boolean): string {
  if (fetching) return 'Đang cập nhật';
  return statuses[item.state];
}

function formatElapsedClock(serverTime: string, startTime: string, tick: number, receivedAt: number): string {
  const seconds = Math.max(0, Math.floor((Date.parse(serverTime) - Date.parse(startTime) + tick - receivedAt) / 1000));
  const hours = String(Math.floor(seconds / 3600)).padStart(2, '0');
  const minutes = String(Math.floor((seconds % 3600) / 60)).padStart(2, '0');
  const secs = String(seconds % 60).padStart(2, '0');
  return `${hours}:${minutes}:${secs}`;
}

function ResourceCardGrid({
  items,
  liveStates,
  sessionClocks,
  zoneNames,
  industryType,
  canManage,
  onSelect,
  onEdit,
}: Readonly<{
  items: OperationalResourceDto[];
  liveStates: Record<string, LiveState>;
  sessionClocks: Record<string, string>;
  zoneNames: Record<string, string>;
  industryType: ResourceType | undefined;
  canManage: boolean;
  onSelect: (id: string) => void;
  onEdit: (item: OperationalResourceDto) => void;
}>) {
  return (
    <div className="resource-grid">
      {items.map((item) => {
        const state = liveStates[item.id] ?? item.status;
        const action = resolveCardAction(state, item.resourceType);
        const zoneLabel = item.zoneId ? zoneNames[item.zoneId] : undefined;
        const clock = sessionClocks[item.id];
        const canEditItem = canManage && item.status !== 'OCCUPIED' && !!industryType && item.resourceType === industryType;
        return (
          <article key={item.id} className={`resource-card ${state.toLowerCase()}`}>
            <button type="button" className="resource-card-main" onClick={() => onSelect(item.id)}>
              <div className="resource-card-head">
                <strong>{item.name}</strong>
                <Badge tone={statusTones[state]}>{statuses[state]}</Badge>
              </div>
              <div className="resource-card-sub">
                <span>{item.code}</span>
                {zoneLabel && <span>· {zoneLabel}</span>}
                <span className="inline-flex items-center gap-1">· <Users size={12} aria-hidden="true" /> {item.capacity}</span>
              </div>
              {industryType && item.resourceType !== industryType && (
                <span className="text-xs text-amber-700">Dữ liệu cũ khác ngành — cần rà soát</span>
              )}
              {clock && (
                <span className="resource-card-clock">
                  <Clock3 size={13} aria-hidden="true" /> {clock}
                </span>
              )}
              <span className="resource-card-cta">
                {action.label}
                {action.clickable && <ArrowUpRight size={15} aria-hidden="true" />}
              </span>
            </button>
            {canManage && (
              <div className="resource-card-actions">
                <Button variant="ghost" size="sm" onClick={() => onEdit(item)} disabled={!canEditItem}>
                  <Pencil size={14} /> Sửa
                </Button>
              </div>
            )}
          </article>
        );
      })}
    </div>
  );
}

function ResourceFilterChips({
  zones,
  hasUnassigned,
  zoneFilter,
  statusFilter,
  statusCounts,
  totalInZone,
  onZoneChange,
  onStatusChange,
}: Readonly<{
  zones: ResourceZone[];
  hasUnassigned: boolean;
  zoneFilter: string;
  statusFilter: string;
  statusCounts: Partial<Record<LiveState, number>>;
  totalInZone: number;
  onZoneChange: (zoneId: string) => void;
  onStatusChange: (status: string) => void;
}>) {
  const statusOptions: LiveState[] = ['AVAILABLE', 'OCCUPIED', 'PENDING_PAYMENT', 'RESERVED', 'MAINTENANCE'];
  const visibleStatuses = statusOptions.filter(
    (status) => status === 'AVAILABLE' || status === 'OCCUPIED' || (statusCounts[status] ?? 0) > 0 || statusFilter === status,
  );
  return (
    <div className="resource-filter-row">
      {zones.length > 0 && (
        <fieldset className="resource-filter-group" aria-label="Lọc theo khu vực">
          <span className="resource-filter-label">Khu vực:</span>
          <button type="button" className={`filter-chip ${zoneFilter === 'ALL' ? 'active' : ''}`} onClick={() => onZoneChange('ALL')}>
            Tất cả
          </button>
          {zones.map((zone) => (
            <button key={zone.id} type="button" className={`filter-chip ${zoneFilter === zone.id ? 'active' : ''}`} onClick={() => onZoneChange(zone.id)}>
              {zone.name}
            </button>
          ))}
          {hasUnassigned && (
            <button type="button" className={`filter-chip ${zoneFilter === UNASSIGNED_ZONE ? 'active' : ''}`} onClick={() => onZoneChange(UNASSIGNED_ZONE)}>
              Chưa phân khu vực
            </button>
          )}
        </fieldset>
      )}
      <fieldset className="resource-filter-group" aria-label="Lọc theo trạng thái">
        <span className="resource-filter-label">Trạng thái:</span>
        <button type="button" className={`filter-chip ${statusFilter === 'ALL' ? 'active' : ''}`} onClick={() => onStatusChange('ALL')}>
          Tất cả <span className="filter-chip-count">({totalInZone})</span>
        </button>
        {visibleStatuses.map((status) => (
          <button key={status} type="button" className={`filter-chip ${statusFilter === status ? 'active' : ''}`} onClick={() => onStatusChange(status)}>
            {statuses[status]} <span className="filter-chip-count">({statusCounts[status] ?? 0})</span>
          </button>
        ))}
      </fieldset>
    </div>
  );
}

function resolveResourceNavigationRoute(resource: OperationalResourceDto, state: OperationalResourceItem): string | null {
  if (state.state === 'AVAILABLE') {
    const base = resource.resourceType === 'TABLE_FNB' ? '/orders' : '/sessions';
    return `${base}?createResource=${encodeURIComponent(resource.id)}`;
  }
  if (state.state === 'PENDING_PAYMENT' && state.orderId) return `/orders?order=${encodeURIComponent(state.orderId)}`;
  if (state.state === 'OCCUPIED' && resource.resourceType === 'TABLE_FNB' && state.orderId) return `/orders?order=${encodeURIComponent(state.orderId)}`;
  if (state.state === 'OCCUPIED' && state.sessionId) return `/sessions?session=${encodeURIComponent(state.sessionId)}`;
  return null;
}

function buildResourceFilterData(
  items: OperationalResourceDto[],
  zoneList: ResourceZone[],
  liveStates: Record<string, LiveState>,
  zoneFilter: string,
  statusFilter: string,
  search: string,
) {
  const validZone = zoneFilter === 'ALL' || zoneFilter === UNASSIGNED_ZONE || zoneList.some(z => z.id === zoneFilter);
  const activeZoneFilter = validZone ? zoneFilter : 'ALL';
  const hasUnassigned = items.some(item => !item.zoneId);
  const zoneScoped = items.filter((item) => {
    if (activeZoneFilter === 'ALL') return true;
    if (activeZoneFilter === UNASSIGNED_ZONE) return !item.zoneId;
    return item.zoneId === activeZoneFilter;
  });
  const statusCounts: Partial<Record<LiveState, number>> = {};
  for (const item of zoneScoped) {
    const state = liveStates[item.id] ?? item.status;
    statusCounts[state] = (statusCounts[state] ?? 0) + 1;
  }
  const normalizedSearch = search.trim().toLocaleLowerCase('vi');
  const visible = zoneScoped.filter((item) => {
    const state = liveStates[item.id] ?? item.status;
    const matchesStatus = statusFilter === 'ALL' || state === statusFilter;
    const matchesSearch = !normalizedSearch || `${item.code} ${item.name}`.toLocaleLowerCase('vi').includes(normalizedSearch);
    return matchesStatus && matchesSearch;
  });
  return { activeZoneFilter, hasUnassigned, zoneScoped, statusCounts, visible };
}

function ResourceEmptyState({ hasItems, resourceName, compact }: Readonly<{ hasItems: boolean; resourceName: string; compact?: boolean }>) {
  const title = hasItems ? `Không tìm thấy ${resourceName}` : `Chi nhánh chưa có ${resourceName}`;
  let description = `Thêm ${resourceName} đầu tiên.`;
  if (hasItems) {
    description = compact ? 'Thử đổi bộ lọc hoặc từ khóa khác.' : 'Thử đổi bộ lọc khu vực, trạng thái hoặc từ khóa khác.';
  }
  return <EmptyState title={title} description={description} />;
}

function ResourceListTable({
  items,
  hasAnyItems,
  resourceName,
  liveStates,
  zoneList,
  zoneNames,
  zonesSuccess,
  industryType,
  canManage,
  changeZonePending,
  onSelect,
  onEdit,
  onChangeZone,
}: Readonly<{
  items: OperationalResourceDto[];
  hasAnyItems: boolean;
  resourceName: string;
  liveStates: Record<string, LiveState>;
  zoneList: ResourceZone[];
  zoneNames: Record<string, string>;
  zonesSuccess: boolean;
  industryType: ResourceType | undefined;
  canManage: boolean;
  changeZonePending: boolean;
  onSelect: (id: string) => void;
  onEdit: (item: OperationalResourceDto) => void;
  onChangeZone: (item: OperationalResourceDto, zoneId: string | null) => void;
}>) {
  if (items.length === 0) {
    return <section className="panel"><ResourceEmptyState hasItems={hasAnyItems} resourceName={resourceName} compact /></section>;
  }
  return (
    <section className="panel">
      <div className="table-wrap">
        <table className="data-table">
          <thead><tr><th>Mã</th><th>Tên</th><th>Loại</th><th>Sức chứa</th><th>Khu vực</th><th>Trạng thái</th><th className="text-right">Thao tác</th></tr></thead>
          <tbody>
            {items.map(item => {
              const state = liveStates[item.id] ?? item.status;
              const action = resolveCardAction(state, item.resourceType);
              const canEditItem = canManage && item.status !== 'OCCUPIED' && !!industryType && item.resourceType === industryType;
              return (
                <tr key={item.id}>
                  <td>{item.code}</td>
                  <td>{item.name}</td>
                  <td>
                    {types[item.resourceType]}
                    {industryType && item.resourceType !== industryType && <span className="block text-amber-700">Dữ liệu cũ khác ngành — cần rà soát</span>}
                  </td>
                  <td>{item.capacity}</td>
                  <td>
                    {canManage ? (
                      <select className="select" aria-label={`Khu vực của ${item.name}`} value={item.zoneId ?? ''} disabled={!zonesSuccess || changeZonePending} onChange={event => onChangeZone(item, event.target.value || null)}>
                        <option value="">Chưa phân khu vực</option>
                        {zoneList.map(zone => <option key={zone.id} value={zone.id}>{zone.name}</option>)}
                      </select>
                    ) : resolveZoneCellText(item.zoneId, zoneNames)}
                  </td>
                  <td><Badge tone={statusTones[state]}>{statuses[state]}</Badge></td>
                  <td className="text-right">
                    <div className="inline-flex flex-wrap justify-end items-center gap-1.5">
                      {action.clickable && (
                        <Button variant={state === 'AVAILABLE' ? 'primary' : 'secondary'} size="sm" onClick={() => onSelect(item.id)}>
                          {action.label}
                        </Button>
                      )}
                      {canManage && <Button variant="ghost" size="sm" onClick={() => onEdit(item)} disabled={!canEditItem}><Pencil size={14} /> Sửa</Button>}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function ResourceEditModal({
  editing,
  resourceName,
  isPending,
  isError,
  errorMessage,
  onChange,
  onClose,
  onSubmit,
}: Readonly<{
  editing: { id?: string; value: ResourceRequest };
  resourceName: string;
  isPending: boolean;
  isError: boolean;
  errorMessage: string | undefined;
  onChange: (next: { id?: string; value: ResourceRequest }) => void;
  onClose: () => void;
  onSubmit: (event: SubmitEvent<HTMLFormElement>) => void;
}>) {
  return (
    <Modal title={editing.id ? `Chỉnh sửa ${resourceName}` : `Thêm ${resourceName}`} closeOnBackdrop={false} onClose={() => { if (!isPending) onClose(); }}>
      <form className="stack" onSubmit={onSubmit}>
        <label className="field"><span className="label">Mã {resourceName} *</span><input className="input" required maxLength={50} value={editing.value.code} onChange={e => onChange({ ...editing, value: { ...editing.value, code: e.target.value } })} /></label>
        <label className="field"><span className="label">Tên {resourceName} *</span><input className="input" required maxLength={100} value={editing.value.name} onChange={e => onChange({ ...editing, value: { ...editing.value, name: e.target.value } })} /></label>
        <div className="form-grid">
          <label className="field"><span className="label">Loại *</span><select className="select" value={editing.value.resourceType} disabled><option value={editing.value.resourceType}>{types[editing.value.resourceType]}</option></select></label>
          <label className="field"><span className="label">Sức chứa *</span><input className="input" type="number" min="1" step="1" required value={editing.value.capacity} onChange={e => onChange({ ...editing, value: { ...editing.value, capacity: e.target.valueAsNumber } })} /></label>
        </div>
        {editing.id && (
          <label className="field">
            <span className="label">Trạng thái</span>
            <select className="select" value={editing.value.status} onChange={e => onChange({ ...editing, value: { ...editing.value, status: e.target.value as ResourceRequest['status'] } })}>
              {editableStatuses.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
        )}
        {isError && <p role="alert" className="text-rose-700">{errorMessage}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" disabled={isPending} onClick={onClose}>Hủy</Button>
          <Button type="submit" disabled={isPending}>{isPending ? 'Đang lưu...' : `Lưu ${resourceName}`}</Button>
        </div>
      </form>
    </Modal>
  );
}

export function ResourcesPage() {
  const { session } = useAuth();
  const [searchParams] = useSearchParams();
  const branchId = session?.activeBranchId;
  if (!branchId) return <EmptyState title="Chưa chọn chi nhánh" description="Tài khoản cần được cấp quyền chi nhánh để quản lý bàn/phòng." />;
  return <ResourceContent key={`${session.tenantId}:${branchId}`} branchId={branchId} tenantId={session.tenantId} initialSearch={searchParams.get('q') ?? ''} />;
}

function ResourceContent({ branchId, tenantId, initialSearch }: Readonly<{ branchId: string; tenantId: string; initialSearch: string }>) {
  const navigate = useNavigate();
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const key = ['resources', tenantId, branchId];
  const query = useQuery({ queryKey: key, queryFn: () => listResources(branchId), refetchOnMount: 'always' });
  const zones = useQuery({ queryKey: ['resource-zones', tenantId, branchId], queryFn: () => listZones(branchId), retry: false });
  const industry = useQuery({ queryKey: ['allowed-resource-type', tenantId], queryFn: getAllowedResourceType });
  const profile = useQuery({ queryKey: ['profile', tenantId, session?.username], queryFn: getProfile, enabled: !!session });
  const canManage = profile.data?.roles.some(role => role === 'ROLE_BUSINESS_OWNER' || role === 'ROLE_BRANCH_MANAGER') ?? false;
  const resourceName = resolveResourceNoun(industry.data);
  const [search, setSearch] = useState(initialSearch);
  const [zoneFilter, setZoneFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [view, setView] = useState<ResourceViewMode>(readSavedView);
  const [pendingView, setPendingView] = useState<ResourceViewMode | null>(null);
  const [zonesOpen, setZonesOpen] = useState(false);
  const [editingFloor, setEditingFloor] = useState(false);
  const [tick, setTick] = useState(() => performance.now());
  const [viewError, setViewError] = useState('');
  const operational = useQuery({
    queryKey: ['resource-operational-view', tenantId, branchId],
    queryFn: async () => ({ ...(await getOperationalView(branchId)), receivedAt: performance.now() }),
    staleTime: 0,
    refetchInterval: 15000,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
    retry: false,
  });
  useEffect(() => { const id = window.setInterval(() => setTick(performance.now()), 1000); return () => window.clearInterval(id); }, []);
  const [editing, setEditing] = useState<{ id?: string; value: ResourceRequest } | null>(null);
  const save = useMutation({
    mutationFn: ({ id, value }: { id?: string; value: ResourceRequest }) => id ? updateResource(id, value) : createResource(value),
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: key }); setEditing(null); },
  });
  const changeZone = useMutation({
    mutationFn: ({ item, zoneId }: { item: OperationalResourceDto; zoneId: string | null }) => assignZone(item.id, zoneId, item.version),
    onSettled: async () => { await queryClient.invalidateQueries({ queryKey: key }); },
  });

  const items = query.data ?? [];
  const zoneList = zones.data?.zones ?? [];
  const zoneNames = Object.fromEntries(zoneList.map(zone => [zone.id, zone.name]));
  const operationalItems = operational.data?.resources ?? [];
  const liveStates: Record<string, LiveState> = Object.fromEntries(operationalItems.map(item => [item.resourceId, item.state]));
  const displayStates = Object.fromEntries(operationalItems.map(item => [item.resourceId, buildDisplayState(item, operational.isFetching)]));
  const sessionClocks = operational.data
    ? Object.fromEntries(
        operationalItems
          .filter((item): item is OperationalResourceItem & { startTime: string } => !!item.startTime)
          .map(item => [item.resourceId, formatElapsedClock(operational.data.serverTime, item.startTime, tick, operational.data.receivedAt)]),
      )
    : {};

  const { activeZoneFilter, hasUnassigned, zoneScoped, statusCounts, visible } = buildResourceFilterData(
    items, zoneList, liveStates, zoneFilter, statusFilter, search,
  );
  const floorResources: Resource[] = items.map(item => ({
    id: item.id,
    branchId: item.branchId,
    name: item.name,
    type: resolveFloorType(item.resourceType),
    zone: item.zoneId ?? '',
    capacity: item.capacity,
    status: item.status,
    hourlyRate: 0,
  }));

  async function selectResource(id: string) {
    const resource = items.find(item => item.id === id);
    let current;
    try {
      current = await getOperationalView(branchId);
      queryClient.setQueryData(['resource-operational-view', tenantId, branchId], { ...current, receivedAt: performance.now() });
    } catch {
      setViewError('Không tải được trạng thái bàn/phòng. Hãy kiểm tra kết nối và thử lại.');
      return;
    }
    const state = current.resources.find(item => item.resourceId === id);
    if (!resource || !state || state.state === 'INCONSISTENT') {
      setViewError('Trạng thái bàn/phòng chưa nhất quán hoặc không tải được. Hãy làm mới và kiểm tra lại.');
      return;
    }
    const nextRoute = resolveResourceNavigationRoute(resource, state);
    if (!nextRoute) {
      setViewError('Bàn/phòng chưa sẵn sàng để phục vụ.');
      return;
    }
    setViewError('');
    void navigate(nextRoute);
  }

  function applyView(next: ResourceViewMode) {
    setEditingFloor(false);
    setPendingView(null);
    setView(next);
    saveViewPreference(next);
  }

  function switchView(next: ResourceViewMode) {
    if (next === view) return;
    if (editingFloor) {
      setPendingView(next);
      return;
    }
    applyView(next);
  }

  function open(item?: OperationalResourceDto) {
    if (!canManage || !industry.data || (item && item.resourceType !== industry.data)) return;
    save.reset();
    setEditing(item
      ? { id: item.id, value: { branchId, code: item.code, name: item.name, resourceType: item.resourceType, capacity: item.capacity, status: item.status, pricingPolicyId: item.pricingPolicyId ?? undefined } }
      : { value: { branchId, code: '', name: '', resourceType: industry.data, capacity: 4, status: 'AVAILABLE' } });
  }

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManage || !editing || save.isPending) return;
    save.mutate({ ...editing, value: { ...editing.value, code: editing.value.code.trim(), name: editing.value.name.trim() } });
  }

  const headerActions = canManage ? (
    <>
      <Button variant="secondary" onClick={() => setZonesOpen(true)}>
        <Layers3 size={16} /> Quản lý khu vực
      </Button>
      <Button disabled={!industry.data} onClick={() => open()}>
        <Plus size={17} /> Thêm {resourceName}
      </Button>
    </>
  ) : undefined;

  return <div className="stack">
    <PageHeader title={`Quản lý ${resourceName}`} description={`Chọn trực tiếp ${resourceName} để mở phiên hoặc phục vụ tại chi nhánh đang chọn.`} actions={headerActions} />
    {profile.isError && <div role="alert" className="panel p-5">Không kiểm tra được quyền quản lý bàn/phòng. <Button variant="secondary" onClick={() => void profile.refetch()}>Thử lại</Button></div>}
    {industry.isPending && <output className="panel block p-5">Đang kiểm tra ngành doanh nghiệp...</output>}
    {industry.isError && <div role="alert" className="panel p-5">Không xác định được ngành: {industry.error.message} <Button variant="secondary" onClick={() => void industry.refetch()}>Thử lại</Button></div>}

    <div className="resource-toolbar">
      <div className="resource-toolbar-top">
        <div className="tabs" role="tablist" aria-label="Kiểu hiển thị">
          <button type="button" role="tab" aria-selected={view === 'cards'} className={`tab ${view === 'cards' ? 'active' : ''}`} onClick={() => switchView('cards')}>Dạng thẻ</button>
          <button type="button" role="tab" aria-selected={view === 'map'} className={`tab ${view === 'map' ? 'active' : ''}`} onClick={() => switchView('map')}>Sơ đồ</button>
          <button type="button" role="tab" aria-selected={view === 'list'} className={`tab ${view === 'list' ? 'active' : ''}`} onClick={() => switchView('list')}>Danh sách</button>
        </div>
        <SearchInput value={search} onChange={setSearch} placeholder={`Tìm mã, tên ${resourceName}...`} />
      </div>
      {view !== 'map' && (
        <ResourceFilterChips
          zones={zoneList}
          hasUnassigned={hasUnassigned}
          zoneFilter={activeZoneFilter}
          statusFilter={statusFilter}
          statusCounts={statusCounts}
          totalInZone={zoneScoped.length}
          onZoneChange={setZoneFilter}
          onStatusChange={setStatusFilter}
        />
      )}
    </div>

    {viewError && <div role="alert" className="panel p-5">{viewError}</div>}
    {operational.isError && <div role="alert" className="panel p-5">Không tải được trạng thái vận hành: {operational.error.message} <Button variant="secondary" onClick={() => void operational.refetch()}>Thử lại</Button></div>}
    {changeZone.isError && <div role="alert" className="panel p-5">Không thay đổi được khu vực: {changeZone.error.message}. Danh sách bàn/phòng đã được tải lại.</div>}

    {query.isPending && <output className="panel block p-5">Đang tải {resourceName}...</output>}
    {query.isError && (
      <div className="panel p-5" role="alert">
        <p>Không tải được {resourceName}: {query.error.message}</p>
        <Button variant="secondary" onClick={() => void query.refetch()}>Thử lại</Button>
      </div>
    )}

    {view === 'map' && zones.isError && <div role="alert" className="panel p-5">Không tải được khu vực: {zones.error.message}</div>}
    {view === 'map' && query.data && zones.data && operational.data && (
      <section className="panel">
        <FloorPlanView
          tenantId={tenantId}
          branchId={branchId}
          branchName="Chi nhánh đang chọn"
          zones={zones.data.zones}
          resources={floorResources}
          displayStates={displayStates}
          sessionClocks={sessionClocks}
          canEdit={canManage}
          matchingIds={new Set(visible.map(item => item.id))}
          focusKey=""
          onResourceSelect={selectResource}
          onEditingChange={setEditingFloor}
        />
      </section>
    )}

    {view === 'cards' && query.isSuccess && (
      visible.length === 0
        ? <section className="panel"><ResourceEmptyState hasItems={items.length > 0} resourceName={resourceName} /></section>
        : <ResourceCardGrid items={visible} liveStates={liveStates} sessionClocks={sessionClocks} zoneNames={zoneNames} industryType={industry.data} canManage={canManage} onSelect={selectResource} onEdit={open} />
    )}

    {view === 'list' && query.isSuccess && (
      <ResourceListTable
        items={visible}
        hasAnyItems={items.length > 0}
        resourceName={resourceName}
        liveStates={liveStates}
        zoneList={zoneList}
        zoneNames={zoneNames}
        zonesSuccess={zones.isSuccess}
        industryType={industry.data}
        canManage={canManage}
        changeZonePending={changeZone.isPending}
        onSelect={id => void selectResource(id)}
        onEdit={open}
        onChangeZone={(item, zoneId) => changeZone.mutate({ item, zoneId })}
      />
    )}

    {pendingView && (
      <Modal title="Bỏ bản nháp sơ đồ chưa lưu?" description="Các thay đổi bố trí trên sơ đồ hiện tại sẽ không được lưu." onClose={() => setPendingView(null)}>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setPendingView(null)}>Ở lại chỉnh sửa</Button>
          <Button variant="danger" onClick={() => applyView(pendingView)}>Bỏ thay đổi &amp; chuyển chế độ</Button>
        </div>
      </Modal>
    )}

    {canManage && zonesOpen && (
      <Modal title="Quản lý tầng / khu vực" onClose={() => setZonesOpen(false)}>
        <ZonesPanel tenantId={tenantId} branchId={branchId} canManage={canManage} embedded />
      </Modal>
    )}

    {canManage && editing && (
      <ResourceEditModal
        editing={editing}
        resourceName={resourceName}
        isPending={save.isPending}
        isError={save.isError}
        errorMessage={save.error?.message}
        onChange={setEditing}
        onClose={() => setEditing(null)}
        onSubmit={submit}
      />
    )}
  </div>;
}

export default ResourcesPage;
