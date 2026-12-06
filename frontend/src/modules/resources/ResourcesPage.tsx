import { useEffect, useState, type SubmitEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Clock3, Pencil, Plus } from 'lucide-react';
import { useAuth } from '@/modules/auth/AuthContext';
import { getProfile } from '@/shared/api/managementApi';
import { Badge, Button, EmptyState, Modal, PageHeader, SearchInput } from '@/shared/components/ui';
import { createResource, getAllowedResourceType, getOperationalView, listResources, updateResource, type OperationalResourceDto, type ResourceRequest } from './resourcesApi';
import { assignZone, listZones } from './zonesApi';
import { ZonesPanel } from './ZonesPanel';
import { FloorPlanView } from './FloorPlanView';
import type { Resource } from '@/shared/store/model';

const types = { TABLE_FNB: 'Bàn ăn & cà phê', TABLE_BILLIARDS: 'Bàn bi-a', ROOM_KARAOKE: 'Phòng karaoke' } as const;
const statuses = { AVAILABLE: 'Sẵn sàng', OCCUPIED: 'Đang phục vụ', RESERVED: 'Đã đặt trước', MAINTENANCE: 'Bảo trì' } as const;
const statusTones = { AVAILABLE: 'green', OCCUPIED: 'blue', RESERVED: 'amber', MAINTENANCE: 'neutral' } as const;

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
  const resourceName = industry.data === 'ROOM_KARAOKE' ? 'phòng' : industry.data ? 'bàn' : 'bàn/phòng';
  const [search, setSearch] = useState(initialSearch);
  const [view, setView] = useState<'list' | 'cards' | 'map'>('list');
  const [editingFloor, setEditingFloor] = useState(false);
  const [tick, setTick] = useState(() => performance.now());
  const [viewError, setViewError] = useState('');
  const operational = useQuery({ queryKey: ['resource-operational-view', tenantId, branchId], queryFn: async () => ({ ...(await getOperationalView(branchId)), receivedAt: performance.now() }), enabled: view === 'map' || view === 'cards', staleTime: 0, refetchInterval: 15000, refetchOnMount: 'always', refetchOnWindowFocus: true, retry: false });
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
  const visible = items.filter(item => `${item.code} ${item.name}`.toLocaleLowerCase('vi').includes(search.toLocaleLowerCase('vi')));
  const floorResources: Resource[] = items.map(item => ({ id: item.id, branchId: item.branchId, name: item.name, type: item.resourceType === 'TABLE_FNB' ? 'TABLE' : item.resourceType === 'TABLE_BILLIARDS' ? 'BILLIARDS' : 'KARAOKE', zone: item.zoneId ?? '', capacity: item.capacity, status: item.status, hourlyRate: 0 }));
  const operationalItems = operational.data?.resources ?? [];
  const displayStates = Object.fromEntries(operationalItems.map(item => [item.resourceId, operational.isFetching ? 'Đang cập nhật' : item.state === 'PENDING_PAYMENT' ? 'Chờ thanh toán' : item.state === 'INCONSISTENT' ? 'Cần kiểm tra' : statuses[item.state]]));
  const sessionClocks = Object.fromEntries(operationalItems.filter(item => item.startTime && operational.data).map(item => {
    const seconds = Math.max(0, Math.floor((Date.parse(operational.data!.serverTime) - Date.parse(item.startTime!) + tick - operational.data!.receivedAt) / 1000));
    return [item.resourceId, `${String(Math.floor(seconds / 3600)).padStart(2, '0')}:${String(Math.floor(seconds % 3600 / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`];
  }));
  async function selectResource(id: string) {
    const resource = items.find(item => item.id === id);
    let current;
    try {
      current = await getOperationalView(branchId);
      queryClient.setQueryData(['resource-operational-view', tenantId, branchId], { ...current, receivedAt: performance.now() });
    } catch {
      setViewError('Không tải được trạng thái bàn/phòng. Hãy kiểm tra kết nối và thử lại.'); return;
    }
    const state = current.resources.find(item => item.resourceId === id);
    if (!resource || !state || state.state === 'INCONSISTENT') { setViewError('Trạng thái bàn/phòng chưa nhất quán hoặc không tải được. Hãy làm mới và kiểm tra lại.'); return; }
    setViewError('');
    if (state.state === 'AVAILABLE') navigate(`${resource.resourceType === 'TABLE_FNB' ? '/orders' : '/sessions'}?createResource=${encodeURIComponent(id)}`);
    else if (state.state === 'PENDING_PAYMENT' && state.orderId) navigate(`/orders?order=${encodeURIComponent(state.orderId)}`);
    else if (state.state === 'OCCUPIED' && resource.resourceType === 'TABLE_FNB' && state.orderId) navigate(`/orders?order=${encodeURIComponent(state.orderId)}`);
    else if (state.state === 'OCCUPIED' && state.sessionId) navigate(`/sessions?session=${encodeURIComponent(state.sessionId)}`);
    else setViewError('Bàn/phòng chưa sẵn sàng để phục vụ.');
  }
  function switchView(next: 'list' | 'cards' | 'map') {
    if (next === view) return;
    if (editingFloor && !window.confirm('Bỏ bản nháp sơ đồ chưa lưu?')) return;
    setEditingFloor(false);
    setView(next);
  }
  function open(item?: OperationalResourceDto) {
    if (!canManage || !industry.data || (item && item.resourceType !== industry.data)) return;
    save.reset();
    setEditing(item ? { id: item.id, value: { branchId, code: item.code, name: item.name, resourceType: item.resourceType, capacity: item.capacity, status: item.status, pricingPolicyId: item.pricingPolicyId ?? undefined } } : { value: { branchId, code: '', name: '', resourceType: industry.data, capacity: 4, status: 'AVAILABLE' } });
  }
  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManage || !editing || save.isPending) return;
    save.mutate({ ...editing, value: { ...editing.value, code: editing.value.code.trim(), name: editing.value.name.trim() } });
  }
  return <div className="stack">
    <PageHeader eyebrow="VẬN HÀNH CHI NHÁNH" title={`Quản lý ${resourceName}`} description={`Danh sách ${resourceName} của chi nhánh đang chọn.`} actions={canManage ? <Button disabled={!industry.data} onClick={() => open()}><Plus size={17} /> Thêm {resourceName}</Button> : undefined} />
    {profile.isError && <div role="alert" className="panel p-5">Không kiểm tra được quyền quản lý bàn/phòng. <Button variant="secondary" onClick={() => void profile.refetch()}>Thử lại</Button></div>}
    {industry.isPending && <output className="panel block p-5">Đang kiểm tra ngành doanh nghiệp...</output>}
    {industry.isError && <div role="alert" className="panel p-5">Không xác định được ngành: {industry.error.message} <Button variant="secondary" onClick={() => void industry.refetch()}>Thử lại</Button></div>}
    {!editingFloor && <ZonesPanel tenantId={tenantId} branchId={branchId} canManage={canManage} />}
    <div className="flex gap-2" role="group" aria-label="Kiểu hiển thị"><Button variant={view === 'list' ? 'primary' : 'secondary'} onClick={() => switchView('list')}>Danh sách</Button><Button variant={view === 'cards' ? 'primary' : 'secondary'} onClick={() => switchView('cards')}>Dạng thẻ</Button><Button variant={view === 'map' ? 'primary' : 'secondary'} onClick={() => switchView('map')}>Sơ đồ</Button></div>
    {viewError && <div role="alert" className="panel p-5">{viewError}</div>}
    {view !== 'list' && operational.isError && <div role="alert" className="panel p-5">Không tải được trạng thái vận hành: {operational.error.message} <Button variant="secondary" onClick={() => void operational.refetch()}>Thử lại</Button></div>}
    {view === 'map' && zones.isError && <div role="alert" className="panel p-5">Không tải được khu vực: {zones.error.message}</div>}
    {view === 'map' && query.data && zones.data && operational.data && <FloorPlanView tenantId={tenantId} branchId={branchId} branchName="Chi nhánh đang chọn" zones={zones.data.zones} resources={floorResources} displayStates={displayStates} sessionClocks={sessionClocks} canEdit={canManage} matchingIds={new Set(visible.map(item => item.id))} focusKey="" onResourceSelect={selectResource} onEditingChange={setEditingFloor} />}
    {view === 'cards' && query.isSuccess && operational.isSuccess && !operational.isError && <div className="form-grid">{visible.map(item => <button className="panel p-5 text-left" key={item.id} onClick={() => selectResource(item.id)}><strong>{item.name}</strong><p>{item.code} · {displayStates[item.id] ?? 'Cần kiểm tra'}</p>{sessionClocks[item.id] && <small>{sessionClocks[item.id]}</small>}</button>)}</div>}
    {changeZone.isError && <div role="alert" className="panel p-5">Không thay đổi được khu vực: {changeZone.error.message}. Danh sách bàn/phòng đã được tải lại.</div>}
    <section className="panel" hidden={view !== 'list'}>
      <div className="toolbar"><SearchInput value={search} onChange={setSearch} placeholder={`Tìm mã, tên ${resourceName}...`} /></div>
      {query.isPending && <output className="block p-5">Đang tải {resourceName}...</output>}
      {query.isError && <div className="p-5" role="alert">
        <p>Không tải được {resourceName}: {query.error.message}</p>
        <Button variant="secondary" onClick={() => void query.refetch()}>Thử lại</Button>
      </div>}
      {query.isSuccess && (visible.length === 0
        ? <EmptyState title={items.length ? `Không tìm thấy ${resourceName}` : `Chi nhánh chưa có ${resourceName}`} description={items.length ? 'Thử từ khóa khác.' : `Thêm ${resourceName} đầu tiên.`} />
        : <div className="table-wrap"><table className="data-table">
          <thead><tr><th>Mã</th><th>Tên</th><th>Loại</th><th>Sức chứa</th><th>Khu vực</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
          <tbody>{visible.map(item => <tr key={item.id}>
            <td>{item.code}</td><td>{item.name}</td><td>{types[item.resourceType]}{industry.data && item.resourceType !== industry.data && <span className="block text-amber-700">Dữ liệu cũ khác ngành — cần rà soát</span>}</td><td>{item.capacity}</td>
            <td>{canManage ? <select className="select" aria-label={`Khu vực của ${item.name}`} value={item.zoneId ?? ''} disabled={!zones.isSuccess || changeZone.isPending} onChange={event => changeZone.mutate({ item, zoneId: event.target.value || null })}><option value="">Chưa phân khu vực</option>{zones.data?.zones.map(zone => <option key={zone.id} value={zone.id}>{zone.name}</option>)}</select> : item.zoneId ? zones.data?.zones.find(zone => zone.id === item.zoneId)?.name ?? 'Không tải được khu vực' : 'Chưa phân khu vực'}</td>
            <td><Badge tone={statusTones[item.status]}>{statuses[item.status]}</Badge></td>
            <td>
              <div className="flex items-center gap-1.5">
                {canManage && <Button variant="ghost" size="sm" onClick={() => open(item)} disabled={item.status === 'OCCUPIED' || !industry.data || item.resourceType !== industry.data}><Pencil size={14} /> Sửa</Button>}
                {item.status === 'OCCUPIED' && item.resourceType !== 'TABLE_FNB' && (
                  <Button variant="secondary" size="sm" onClick={() => navigate(item.currentSessionId ? `/sessions?session=${item.currentSessionId}` : '/sessions')}>
                    <Clock3 size={14} /> Xem phiên
                  </Button>
                )}
              </div>
            </td>
          </tr>)}</tbody>
        </table></div>)}
    </section>
    {canManage && editing && <Modal title={editing.id ? `Chỉnh sửa ${resourceName}` : `Thêm ${resourceName}`} closeOnBackdrop={false} onClose={() => { if (!save.isPending) setEditing(null); }}><form className="stack" onSubmit={submit}>
      <label className="field"><span className="label">Mã {resourceName} *</span><input className="input" required maxLength={50} value={editing.value.code} onChange={e => setEditing({ ...editing, value: { ...editing.value, code: e.target.value } })} /></label>
      <label className="field"><span className="label">Tên {resourceName} *</span><input className="input" required maxLength={100} value={editing.value.name} onChange={e => setEditing({ ...editing, value: { ...editing.value, name: e.target.value } })} /></label>
      <div className="form-grid"><label className="field"><span className="label">Loại *</span><select className="select" value={editing.value.resourceType} disabled><option value={editing.value.resourceType}>{types[editing.value.resourceType]}</option></select></label><label className="field"><span className="label">Sức chứa *</span><input className="input" type="number" min="1" step="1" required value={editing.value.capacity} onChange={e => setEditing({ ...editing, value: { ...editing.value, capacity: e.target.valueAsNumber } })} /></label></div>
      {editing.id && <label className="field"><span className="label">Trạng thái</span><select className="select" value={editing.value.status} onChange={e => setEditing({ ...editing, value: { ...editing.value, status: e.target.value as ResourceRequest['status'] } })}>{Object.entries(statuses).filter(([value]) => value !== 'OCCUPIED').map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>}
      {save.isError && <p role="alert" className="text-rose-700">{save.error.message}</p>}
      <div className="flex justify-end gap-2"><Button variant="secondary" disabled={save.isPending} onClick={() => setEditing(null)}>Hủy</Button><Button type="submit" disabled={save.isPending}>{save.isPending ? 'Đang lưu...' : `Lưu ${resourceName}`}</Button></div>
    </form></Modal>}
  </div>;
}

export default ResourcesPage;
