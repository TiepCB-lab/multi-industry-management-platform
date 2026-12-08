import { useState, type SubmitEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Modal } from '@/shared/components/ui';
import { createZone, deleteZone, listZones, renameZone, reorderZones, type ResourceZone } from './zonesApi';

export function ZonesPanel({ tenantId, branchId, canManage, embedded = false }: Readonly<{ tenantId: string; branchId: string; canManage: boolean; embedded?: boolean }>) {
  const client = useQueryClient();
  const key = ['resource-zones', tenantId, branchId];
  const query = useQuery({ queryKey: key, queryFn: () => listZones(branchId), retry: false });
  const [editing, setEditing] = useState<ResourceZone | 'new' | null>(null);
  const [name, setName] = useState('');
  const [deleting, setDeleting] = useState<ResourceZone | null>(null);
  const change = useMutation({
    mutationFn: async (action: () => Promise<unknown>) => action(),
    onSuccess: async () => { await client.invalidateQueries({ queryKey: key }); setEditing(null); setDeleting(null); },
    onError: () => { void client.invalidateQueries({ queryKey: key }); },
  });
  function open(zone: ResourceZone | 'new') { change.reset(); setName(zone === 'new' ? '' : zone.name); setEditing(zone); }
  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing || !query.data || !name.trim() || change.isPending) return;
    const revision = query.data.revision;
    change.mutate(() => editing === 'new' ? createZone(branchId, name.trim(), revision) : renameZone(branchId, editing, name.trim()));
  }
  function move(index: number, offset: number) {
    if (!query.data || change.isPending) return;
    const revision = query.data.revision;
    const items = [...query.data.zones];
    const target = index + offset;
    if (target < 0 || target >= items.length) return;
    [items[index], items[target]] = [items[target], items[index]];
    change.mutate(() => reorderZones(branchId, items.map(item => item.id), revision));
  }
  function confirmDelete() {
    if (!deleting || !query.data) return;
    const revision = query.data.revision;
    change.mutate(() => deleteZone(branchId, deleting, revision));
  }
  const content = <>
    <div className="flex flex-wrap items-center justify-between gap-3">
      {embedded ? <p className="muted m-0">Sắp xếp, đổi tên hoặc thêm khu vực cho chi nhánh đang chọn.</p> : <div><h2 className="panel-title">Tầng / khu vực</h2><p className="muted">Quản lý các khu vực của chi nhánh đang chọn.</p></div>}
      {canManage && <Button variant="secondary" disabled={!query.isSuccess || change.isPending} onClick={() => open('new')}>+ Thêm khu vực</Button>}
    </div>
    {query.isPending && <p>Đang tải khu vực…</p>}
    {query.isError && <p role="alert">Không tải được khu vực. <Button variant="secondary" size="sm" onClick={() => void query.refetch()}>Thử lại</Button></p>}
    {query.isSuccess && (query.data.zones.length === 0 ? <p className="muted">Chưa có khu vực. Bàn/phòng hiện có vẫn ở nhóm chưa phân khu vực.</p> : <div className="table-wrap"><table className="data-table"><thead><tr><th>Khu vực</th>{canManage && <th className="text-right">Thao tác</th>}</tr></thead><tbody>{query.data.zones.map((zone, index) => <tr key={zone.id}><td>{zone.name}</td>{canManage && <td className="text-right"><div className="inline-flex flex-wrap justify-end gap-1.5"><Button variant="secondary" size="sm" disabled={change.isPending || index === 0} onClick={() => move(index, -1)} aria-label={`Đưa ${zone.name} lên`}>↑</Button><Button variant="secondary" size="sm" disabled={change.isPending || index === query.data.zones.length - 1} onClick={() => move(index, 1)} aria-label={`Đưa ${zone.name} xuống`}>↓</Button><Button variant="secondary" size="sm" disabled={change.isPending} onClick={() => open(zone)}>Đổi tên</Button><Button variant="danger" size="sm" disabled={change.isPending} onClick={() => { change.reset(); setDeleting(zone); }}>Xóa</Button></div></td>}</tr>)}</tbody></table></div>)}
    {change.isError && !editing && !deleting && <p role="alert">Không cập nhật được khu vực: {change.error.message}. Danh sách đã được tải lại.</p>}
    {editing && <Modal title={editing === 'new' ? 'Thêm khu vực' : 'Đổi tên khu vực'} closeOnBackdrop={false} onClose={() => { if (!change.isPending) setEditing(null); }}><form className="stack" onSubmit={submit}><label className="field"><span className="label">Tên tầng / khu vực *</span><input className="input" required maxLength={100} value={name} onChange={event => setName(event.target.value)} /></label>{change.isError && <p role="alert">Không lưu được: {change.error.message}</p>}<div className="flex justify-end gap-2"><Button variant="secondary" disabled={change.isPending} onClick={() => setEditing(null)}>Hủy</Button><Button type="submit" disabled={change.isPending || !name.trim()}>Lưu</Button></div></form></Modal>}
    {deleting && <Modal title="Xóa khu vực?" description={`Xóa “${deleting.name}” sẽ xóa sơ đồ của khu vực nếu có. Bàn/phòng không bị xóa; khu vực còn bàn/phòng không thể xóa.`} closeOnBackdrop={false} onClose={() => { if (!change.isPending) setDeleting(null); }}><div className="stack">{change.isError && <p role="alert">Không xóa được: {change.error.message}</p>}<div className="flex justify-end gap-2"><Button variant="secondary" disabled={change.isPending} onClick={() => setDeleting(null)}>Hủy</Button><Button variant="danger" disabled={change.isPending || !query.data} onClick={confirmDelete}>Xác nhận xóa</Button></div></div></Modal>}
  </>;
  return embedded ? <div className="stack">{content}</div> : <section className="panel p-5 stack">{content}</section>;
}
