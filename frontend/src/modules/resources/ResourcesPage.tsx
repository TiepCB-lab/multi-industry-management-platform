import { useState, type SubmitEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Clock3, Pencil, Plus } from 'lucide-react';
import { useAuth } from '@/modules/auth/AuthContext';
import { Badge, Button, EmptyState, Modal, PageHeader, SearchInput } from '@/shared/components/ui';
import { createResource, listResources, updateResource, type OperationalResourceDto, type ResourceRequest } from './resourcesApi';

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
  const queryClient = useQueryClient();
  const key = ['resources', tenantId, branchId];
  const query = useQuery({ queryKey: key, queryFn: () => listResources(branchId) });
  const [search, setSearch] = useState(initialSearch);
  const [editing, setEditing] = useState<{ id?: string; value: ResourceRequest } | null>(null);
  const save = useMutation({
    mutationFn: ({ id, value }: { id?: string; value: ResourceRequest }) => id ? updateResource(id, value) : createResource(value),
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: key }); setEditing(null); },
  });
  const items = query.data ?? [];
  const visible = items.filter(item => `${item.code} ${item.name}`.toLocaleLowerCase('vi').includes(search.toLocaleLowerCase('vi')));
  function open(item?: OperationalResourceDto) {
    save.reset();
    setEditing(item ? { id: item.id, value: { branchId, code: item.code, name: item.name, resourceType: item.resourceType, capacity: item.capacity, status: item.status } } : { value: { branchId, code: '', name: '', resourceType: 'TABLE_FNB', capacity: 4, status: 'AVAILABLE' } });
  }
  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing || save.isPending) return;
    save.mutate({ ...editing, value: { ...editing.value, code: editing.value.code.trim(), name: editing.value.name.trim() } });
  }
  return <div className="stack">
    <PageHeader eyebrow="VẬN HÀNH CHI NHÁNH" title="Bàn & phòng" description="Danh sách của chi nhánh đang chọn." actions={<Button onClick={() => open()}><Plus size={17} /> Thêm bàn / phòng</Button>} />
    <section className="panel">
      <div className="toolbar"><SearchInput value={search} onChange={setSearch} placeholder="Tìm mã, tên bàn hoặc phòng..." /></div>
      {query.isPending && <output className="block p-5">Đang tải bàn/phòng...</output>}
      {query.isError && <div className="p-5" role="alert">
        <p>Không tải được bàn/phòng: {query.error.message}</p>
        <Button variant="secondary" onClick={() => void query.refetch()}>Thử lại</Button>
      </div>}
      {query.isSuccess && (visible.length === 0
        ? <EmptyState title={items.length ? 'Không tìm thấy bàn/phòng' : 'Chi nhánh chưa có bàn/phòng'} description={items.length ? 'Thử từ khóa khác.' : 'Thêm bàn hoặc phòng đầu tiên.'} />
        : <div className="table-wrap"><table className="data-table">
          <thead><tr><th>Mã</th><th>Tên</th><th>Loại</th><th>Sức chứa</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
          <tbody>{visible.map(item => <tr key={item.id}>
            <td>{item.code}</td><td>{item.name}</td><td>{types[item.resourceType]}</td><td>{item.capacity}</td>
            <td><Badge tone={statusTones[item.status]}>{statuses[item.status]}</Badge></td>
            <td>
              <div className="flex items-center gap-1.5">
                <Button variant="ghost" size="sm" onClick={() => open(item)} disabled={item.status === 'OCCUPIED'}><Pencil size={14} /> Sửa</Button>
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
    {editing && <Modal title={editing.id ? 'Chỉnh sửa bàn / phòng' : 'Thêm bàn / phòng'} onClose={() => { if (!save.isPending) setEditing(null); }}><form className="stack" onSubmit={submit}>
      <label className="field"><span className="label">Mã bàn / phòng *</span><input className="input" required maxLength={50} value={editing.value.code} onChange={e => setEditing({ ...editing, value: { ...editing.value, code: e.target.value } })} /></label>
      <label className="field"><span className="label">Tên bàn / phòng *</span><input className="input" required maxLength={100} value={editing.value.name} onChange={e => setEditing({ ...editing, value: { ...editing.value, name: e.target.value } })} /></label>
      <div className="form-grid"><label className="field"><span className="label">Loại *</span><select className="select" value={editing.value.resourceType} onChange={e => setEditing({ ...editing, value: { ...editing.value, resourceType: e.target.value as ResourceRequest['resourceType'] } })}>{Object.entries(types).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><label className="field"><span className="label">Sức chứa *</span><input className="input" type="number" min="1" step="1" required value={editing.value.capacity} onChange={e => setEditing({ ...editing, value: { ...editing.value, capacity: e.target.valueAsNumber } })} /></label></div>
      {editing.id && <label className="field"><span className="label">Trạng thái</span><select className="select" value={editing.value.status} onChange={e => setEditing({ ...editing, value: { ...editing.value, status: e.target.value as ResourceRequest['status'] } })}>{Object.entries(statuses).filter(([value]) => value !== 'OCCUPIED').map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>}
      {save.isError && <p role="alert" className="text-rose-700">{save.error.message}</p>}
      <div className="flex justify-end gap-2"><Button variant="secondary" disabled={save.isPending} onClick={() => setEditing(null)}>Hủy</Button><Button type="submit" disabled={save.isPending}>{save.isPending ? 'Đang lưu...' : 'Lưu bàn / phòng'}</Button></div>
    </form></Modal>}
  </div>;
}

export default ResourcesPage;
