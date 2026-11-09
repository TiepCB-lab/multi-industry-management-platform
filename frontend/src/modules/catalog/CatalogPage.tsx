import { useState, type SubmitEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Pencil } from 'lucide-react';
import { useAuth } from '@/modules/auth/AuthContext';
import { Badge, Button, EmptyState, Modal, PageHeader, SearchInput } from '@/shared/components/ui';
import { money } from '@/shared/store/workspace';
import { createCatalogItem, listCatalogItems, updateCatalogItem, type CatalogItemDto, type CatalogItemRequest } from './catalogApi';

const blank = (): CatalogItemRequest => ({ code: '', name: '', category: '', unit: '', basePrice: 0, itemType: 'PRODUCT', isActive: true });

export function CatalogPage() {
  const { session } = useAuth();
  return <CatalogContent key={session?.tenantId} tenantId={session?.tenantId ?? ''} />;
}

function CatalogContent({ tenantId }: Readonly<{ tenantId: string }>) {
  const queryClient = useQueryClient();
  const key = ['catalog', tenantId];
  const query = useQuery({ queryKey: key, queryFn: listCatalogItems, enabled: !!tenantId });
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<{ id?: string; value: CatalogItemRequest } | null>(null);
  const save = useMutation({
    mutationFn: ({ id, value }: { id?: string; value: CatalogItemRequest }) => id ? updateCatalogItem(id, value) : createCatalogItem(value),
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: key }); setEditing(null); },
  });
  const items = query.data ?? [];
  const visible = items.filter(item => `${item.code} ${item.name} ${item.category}`.toLocaleLowerCase('vi').includes(search.toLocaleLowerCase('vi')));

  function open(item?: CatalogItemDto) {
    save.reset();
    setEditing(item ? { id: item.id, value: { code: item.code, name: item.name, category: item.category, unit: item.unit, basePrice: item.basePrice, itemType: item.itemType, isActive: item.isActive } } : { value: blank() });
  }
  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing || save.isPending) return;
    const value = editing.value;
    save.mutate({ ...editing, value: { ...value, code: value.code.trim(), name: value.name.trim(), category: value.category.trim(), unit: value.unit.trim() } });
  }

  return <div className="stack">
    <PageHeader eyebrow="QUẢN LÝ KINH DOANH" title="Danh mục sản phẩm" description="Danh mục dùng chung trong doanh nghiệp." actions={<Button onClick={() => open()}><Plus size={17} /> Thêm sản phẩm</Button>} />
    <section className="panel">
      <div className="toolbar"><SearchInput value={search} onChange={setSearch} placeholder="Tìm mã, tên, nhóm sản phẩm..." /></div>
      {query.isPending && <output className="block p-5">Đang tải danh mục...</output>}
      {query.isError && <div className="p-5" role="alert">
        <p>Không tải được danh mục: {query.error.message}</p>
        <Button variant="secondary" onClick={() => void query.refetch()}>Thử lại</Button>
      </div>}
      {query.isSuccess && (visible.length === 0
        ? <EmptyState title={items.length ? 'Không tìm thấy sản phẩm' : 'Chưa có sản phẩm'} description={items.length ? 'Thử từ khóa khác.' : 'Thêm sản phẩm đầu tiên cho doanh nghiệp.'} />
        : <div className="table-wrap"><table className="data-table">
          <thead><tr><th>Mã</th><th>Sản phẩm</th><th>Nhóm</th><th>Loại</th><th>Giá bán</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
          <tbody>{visible.map(item => <tr key={item.id}>
            <td>{item.code}</td><td>{item.name}</td><td>{item.category}</td>
            <td>{item.itemType === 'SERVICE' ? 'Dịch vụ' : 'Sản phẩm'}</td>
            <td>{money(item.basePrice)} / {item.unit}</td>
            <td><Badge tone={item.isActive ? 'green' : 'neutral'}>{item.isActive ? 'Đang kinh doanh' : 'Tạm ngưng'}</Badge></td>
            <td><Button variant="ghost" size="sm" onClick={() => open(item)}><Pencil size={14} /> Sửa</Button></td>
          </tr>)}</tbody>
        </table></div>)}
    </section>
    {editing && <Modal title={editing.id ? 'Chỉnh sửa sản phẩm' : 'Thêm sản phẩm'} onClose={() => { if (!save.isPending) setEditing(null); }}><form className="stack" onSubmit={submit}>
      <label className="field"><span className="label">Mã sản phẩm *</span><input className="input" required maxLength={50} value={editing.value.code} onChange={e => setEditing({ ...editing, value: { ...editing.value, code: e.target.value } })} /></label>
      <label className="field"><span className="label">Tên sản phẩm *</span><input className="input" required maxLength={255} value={editing.value.name} onChange={e => setEditing({ ...editing, value: { ...editing.value, name: e.target.value } })} /></label>
      <div className="form-grid"><label className="field"><span className="label">Nhóm sản phẩm *</span><input className="input" required maxLength={100} value={editing.value.category} onChange={e => setEditing({ ...editing, value: { ...editing.value, category: e.target.value } })} /></label><label className="field"><span className="label">Đơn vị *</span><input className="input" required maxLength={30} value={editing.value.unit} onChange={e => setEditing({ ...editing, value: { ...editing.value, unit: e.target.value } })} /></label></div>
      <div className="form-grid"><label className="field"><span className="label">Giá bán *</span><input className="input" type="number" min="0" max="9999999999999.99" step="0.01" required value={editing.value.basePrice} onChange={e => setEditing({ ...editing, value: { ...editing.value, basePrice: e.target.valueAsNumber } })} /></label><label className="field"><span className="label">Loại *</span><select className="select" value={editing.value.itemType} onChange={e => setEditing({ ...editing, value: { ...editing.value, itemType: e.target.value as CatalogItemRequest['itemType'] } })}><option value="PRODUCT">Sản phẩm</option><option value="SERVICE">Dịch vụ</option></select></label></div>
      <label><input type="checkbox" checked={editing.value.isActive} onChange={e => setEditing({ ...editing, value: { ...editing.value, isActive: e.target.checked } })} /> Đang kinh doanh</label>
      {save.isError && <p role="alert" className="text-rose-700">{save.error.message}</p>}
      <div className="flex justify-end gap-2"><Button variant="secondary" disabled={save.isPending} onClick={() => setEditing(null)}>Hủy</Button><Button type="submit" disabled={save.isPending}>{save.isPending ? 'Đang lưu...' : 'Lưu sản phẩm'}</Button></div>
    </form></Modal>}
  </div>;
}

export default CatalogPage;
