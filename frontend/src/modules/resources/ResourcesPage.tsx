import { useState, type SubmitEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Clock3, Pencil, Plus } from 'lucide-react';
import { useAuth } from '@/modules/auth/AuthContext';
import { getProfile } from '@/shared/api/managementApi';
import { Badge, Button, EmptyState, Modal, PageHeader, SearchInput } from '@/shared/components/ui';
import { createResource, getAllowedResourceType, listResources, updateResource, type OperationalResourceDto, type ResourceRequest } from './resourcesApi';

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
  const query = useQuery({ queryKey: key, queryFn: () => listResources(branchId) });
  const industry = useQuery({ queryKey: ['allowed-resource-type', tenantId], queryFn: getAllowedResourceType });
  const profile = useQuery({ queryKey: ['profile', tenantId, session?.username], queryFn: getProfile, enabled: !!session });
  const canManage = profile.data?.roles.some(role => role === 'ROLE_BUSINESS_OWNER' || role === 'ROLE_BRANCH_MANAGER') ?? false;
  const resourceName = industry.data === 'ROOM_KARAOKE' ? 'phòng' : industry.data ? 'bàn' : 'bàn/phòng';
  const [search, setSearch] = useState(initialSearch);
  const [editing, setEditing] = useState<{ id?: string; value: ResourceRequest } | null>(null);
  const save = useMutation({
    mutationFn: ({ id, value }: { id?: string; value: ResourceRequest }) => id ? updateResource(id, value) : createResource(value),
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: key }); setEditing(null); },
  });
  const items = query.data ?? [];
  const visible = items.filter(item => `${item.code} ${item.name}`.toLocaleLowerCase('vi').includes(search.toLocaleLowerCase('vi')));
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
    <section className="panel">
      <div className="toolbar"><SearchInput value={search} onChange={setSearch} placeholder={`Tìm mã, tên ${resourceName}...`} /></div>
      {query.isPending && <output className="block p-5">Đang tải {resourceName}...</output>}
      {query.isError && <div className="p-5" role="alert">
        <p>Không tải được {resourceName}: {query.error.message}</p>
        <Button variant="secondary" onClick={() => void query.refetch()}>Thử lại</Button>
      </div>}
      {query.isSuccess && (visible.length === 0
        ? <EmptyState title={items.length ? `Không tìm thấy ${resourceName}` : `Chi nhánh chưa có ${resourceName}`} description={items.length ? 'Thử từ khóa khác.' : `Thêm ${resourceName} đầu tiên.`} />
        : <div className="table-wrap"><table className="data-table">
          <thead><tr><th>Mã</th><th>Tên</th><th>Loại</th><th>Sức chứa</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
          <tbody>{visible.map(item => <tr key={item.id}>
            <td>{item.code}</td><td>{item.name}</td><td>{types[item.resourceType]}{industry.data && item.resourceType !== industry.data && <span className="block text-amber-700">Dữ liệu cũ khác ngành — cần rà soát</span>}</td><td>{item.capacity}</td>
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
