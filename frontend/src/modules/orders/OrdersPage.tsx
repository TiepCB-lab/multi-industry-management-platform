import { useState, type SubmitEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '@/modules/auth/AuthContext';
import { listCatalogItems } from '@/modules/catalog/catalogApi';
import { getAllowedResourceType, listResources } from '@/modules/resources/resourcesApi';
import { Button, EmptyState, Modal, PageHeader, SearchInput } from '@/shared/components/ui';
import { addItemToOrder, createOrder, listOrders, removeItemFromOrder, updateItemQuantity, type OrderDto, type OrderStatus } from './ordersApi';
import { OrderSettlement } from './OrderSettlement';
import { OrderSessionSummary } from './OrderSessionSummary';

const labels: Record<OrderStatus, string> = {
  OPEN: 'Đang phục vụ', PENDING_PAYMENT: 'Chờ thanh toán',
  COMPLETED: 'Đã thanh toán', CANCELLED: 'Đã hủy',
};
const amount = (value: number) => `${Number(value).toLocaleString('vi-VN')} đ`;

export function OrdersPage() {
  const { session } = useAuth();
  const branchId = session?.activeBranchId;
  if (!session || !branchId) return <EmptyState title="Chưa chọn chi nhánh" description="Chọn chi nhánh để xem đơn hàng." />;
  return <OrderWorkspace key={`${session.tenantId}:${branchId}`} tenantId={session.tenantId} branchId={branchId} username={session.username} />;
}

function OrderWorkspace({ tenantId, branchId, username }: Readonly<{ tenantId: string; branchId: string; username: string }>) {
  const client = useQueryClient();
  const orderKey = ['orders', tenantId, branchId];
  const orders = useQuery({ queryKey: orderKey, queryFn: () => listOrders(branchId), retry: false });
  const resources = useQuery({ queryKey: ['resources', tenantId, branchId], queryFn: () => listResources(branchId), retry: false });
  const catalog = useQuery({ queryKey: ['catalog', tenantId], queryFn: listCatalogItems, retry: false });
  const industry = useQuery({ queryKey: ['allowed-resource-type', tenantId], queryFn: getAllowedResourceType, retry: false });
  const [searchParams] = useSearchParams();
  const [selectedId, setSelectedId] = useState(searchParams.get('order') ?? '');
  const [creating, setCreating] = useState(!!searchParams.get('createResource'));
  const [resourceId, setResourceId] = useState(searchParams.get('createResource') ?? '');
  const [search, setSearch] = useState('');
  const selected = orders.data?.find(order => order.id === selectedId);
  const fnb = industry.data === 'TABLE_FNB';
  const editable = selected?.status === 'OPEN' && (fnb || !!selected.sessionId);
  const invalidate = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: orderKey }),
      client.invalidateQueries({ queryKey: ['resources', tenantId, branchId] }),
      client.invalidateQueries({ queryKey: ['dashboard', tenantId, branchId] }),
    ]);
  };
  const create = useMutation({
    mutationFn: () => createOrder({ branchId, resourceId: resourceId || undefined }),
    onSuccess: async order => { await invalidate(); setSelectedId(order.id); setCreating(false); setResourceId(''); },
    onError: () => { void invalidate(); },
  });
  const edit = useMutation({
    mutationFn: async (operation: () => Promise<OrderDto>) => operation(),
    onSuccess: invalidate,
    onError: () => { void invalidate(); },
  });
  function submitCreate(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!create.isPending && fnb && (!resourceId || available.some(item => item.id === resourceId))) create.mutate();
  }
  function runEdit(operation: () => Promise<OrderDto>) {
    if (!edit.isPending && editable) { edit.reset(); edit.mutate(operation); }
  }
  const available = resources.data?.filter(resource => resource.resourceType === 'TABLE_FNB' && resource.status === 'AVAILABLE') ?? [];
  const products = catalog.data?.filter(item => item.isActive && `${item.name} ${item.code} ${item.category}`.toLocaleLowerCase('vi').includes(search.toLocaleLowerCase('vi'))) ?? [];

  return <div className="stack">
    <PageHeader title="Bán hàng và đơn hàng" description="Đơn hàng thuộc chi nhánh đang chọn." actions={fnb ? <Button onClick={() => { create.reset(); setCreating(true); }}>+ Tạo đơn</Button> : undefined} />
    {industry.isError && <div role="alert" className="panel p-5">Không xác định được ngành: {industry.error.message} <Button variant="secondary" onClick={() => void industry.refetch()}>Thử lại</Button></div>}
    {industry.isSuccess && !fnb && <p className="panel p-5">Đơn cho bàn bi-a và phòng karaoke được tạo từ phiên sử dụng.</p>}
    <div className="order-workspace">
      <section className="panel">
        <div className="panel-header"><h2 className="panel-title">Đơn hàng</h2><Button variant="secondary" size="sm" disabled={orders.isFetching} onClick={() => void orders.refetch()}>{orders.isFetching ? 'Đang tải…' : 'Làm mới'}</Button></div>
        {orders.isPending && <output className="block p-5">Đang tải đơn hàng...</output>}
        {orders.isError && <div role="alert" className="p-5">Không tải được đơn hàng: {orders.error.message} <Button variant="secondary" onClick={() => void orders.refetch()}>Thử lại</Button></div>}
        {orders.isSuccess && (orders.data.length === 0 ? <EmptyState title="Chưa có đơn hàng" description="Tạo đơn để bắt đầu phục vụ." /> : <div className="order-list">{[
          { title: 'Đang phục vụ', statuses: ['OPEN'] },
          { title: 'Chờ thanh toán', statuses: ['PENDING_PAYMENT'] },
          { title: 'Đã hoàn tất', statuses: ['COMPLETED', 'CANCELLED'] },
        ].map(group => {
          const items = orders.data.filter(order => group.statuses.includes(order.status));
          return items.length > 0 && <section key={group.title} aria-label={group.title}><h3 className="order-list-group-title">{group.title} <span>{items.length}</span></h3>{items.map(order => <button type="button" className={`order-list-row ${selectedId === order.id ? 'is-selected' : ''}`} aria-pressed={selectedId === order.id} key={order.id} onClick={() => { edit.reset(); setSelectedId(order.id); }}>
          <span><strong>{order.resourceId ? resources.data?.find(resource => resource.id === order.resourceId)?.name ?? 'Bàn / phòng' : 'Mang đi'}</strong><small>{order.orderNumber}</small></span><span className="order-list-meta"><strong>{order.status === 'OPEN' ? amount(order.totalAmount) : Number.isFinite(order.payableAmount) ? amount(order.payableAmount) : '—'}</strong><small>{labels[order.status]}</small></span>
        </button>)}</section>;
        })}</div>)}
      </section>
      <section className="panel order-detail">
        {!selected || !orders.isSuccess ? <EmptyState title="Chọn đơn hàng" description="Chọn một đơn để xem và gọi món." /> : <>
          <div className="panel-header"><div><h2 className="panel-title">Chi tiết đơn</h2><p className="muted">{selected.orderNumber} · {labels[selected.status]}</p></div></div>
          {selected.sessionId && selected.status === 'OPEN' && <p className="order-hint">Kết thúc phiên sử dụng để chốt tiền giờ trước khi thanh toán.</p>}
          {selected.items.length === 0 ? <p className="order-hint">Đơn chưa có món.</p> : <div className="table-wrap"><table className="data-table"><thead><tr><th>Món</th><th>Đơn giá</th><th>Số lượng</th><th>Thành tiền</th>{editable && <th>Thao tác</th>}</tr></thead><tbody>{selected.items.map(item => <tr key={item.id}><td>{item.itemName}</td><td>{amount(item.unitPrice)}</td><td>{item.quantity}</td><td>{amount(item.totalPrice)}</td>{editable && <td><div className="order-item-actions"><Button variant="secondary" size="sm" disabled={edit.isPending} aria-label={`Giảm ${item.itemName}`} onClick={() => runEdit(() => item.quantity === 1 ? removeItemFromOrder(selected.id, item.id) : updateItemQuantity(selected.id, item.id, item.quantity - 1))}>−</Button><Button variant="secondary" size="sm" disabled={edit.isPending} aria-label={`Tăng ${item.itemName}`} onClick={() => runEdit(() => updateItemQuantity(selected.id, item.id, item.quantity + 1))}>+</Button><Button variant="ghost" size="sm" disabled={edit.isPending} onClick={() => runEdit(() => removeItemFromOrder(selected.id, item.id))}>Xóa</Button></div></td>}</tr>)}</tbody></table></div>}
          {selected.sessionId ? <OrderSessionSummary key={selected.sessionId} sessionId={selected.sessionId} orderId={selected.id} tenantId={tenantId} branchId={branchId} timeCharge={selected.timeCharge} orderStatus={selected.status} /> : selected.timeCharge > 0 && <div className="order-total"><span>Tiền giờ</span><strong>{amount(selected.timeCharge)}</strong></div>}
          <div className="order-total order-grand-total"><span>{selected.status === 'OPEN' ? 'Tạm tính theo máy chủ' : 'Tổng thanh toán'}</span><strong>{selected.status === 'OPEN' ? amount(selected.totalAmount) : Number.isFinite(selected.payableAmount) ? amount(selected.payableAmount) : 'Không xác định'}</strong></div>
          {edit.isError && <p role="alert" className="order-hint">Chưa xác nhận được thay đổi: {edit.error.message}. Kiểm tra lại đơn trước khi thử lại.</p>}
          {editable && <div className="order-products"><h3>Thêm món</h3><SearchInput value={search} onChange={setSearch} placeholder="Tìm tên, mã hoặc nhóm món…" />
            {catalog.isPending && <p>Đang tải danh mục...</p>}
            {catalog.isError && <p role="alert">Không tải được danh mục: {catalog.error.message} <Button variant="secondary" size="sm" onClick={() => void catalog.refetch()}>Thử lại</Button></p>}
            {catalog.isSuccess && (products.length ? <div className="order-product-list">{products.map(item => <div className="order-product-row" key={item.id}><span><strong>{item.name}</strong><small>{item.category} · {amount(item.basePrice)} / {item.unit}</small></span><Button variant="secondary" size="sm" disabled={edit.isPending} onClick={() => runEdit(() => addItemToOrder(selected.id, { catalogItemId: item.id, quantity: 1 }))}>Thêm</Button></div>)}</div> : <p className="muted">Không có món phù hợp.</p>)}
          </div>}
          <OrderSettlement key={selected.id} order={selected} tenantId={tenantId} branchId={branchId} username={username} />
        </>}
      </section>
    </div>
    {creating && <Modal title="Tạo đơn hàng" description="Chọn bàn đang sẵn sàng hoặc tạo đơn mang đi." closeOnBackdrop={false} onClose={() => { if (!create.isPending) setCreating(false); }}>
      <form className="stack" onSubmit={submitCreate}>
        <label className="field"><span className="label">Hình thức phục vụ</span><select className="select" value={resourceId} onChange={event => setResourceId(event.target.value)} disabled={!resources.isSuccess || create.isPending}><option value="">Mang đi / không gắn bàn</option>{available.map(resource => <option key={resource.id} value={resource.id}>{resource.name} ({resource.code})</option>)}</select></label>
        {resources.isError && <p role="alert">Không tải được bàn: {resources.error.message} <Button variant="secondary" size="sm" onClick={() => void resources.refetch()}>Thử lại</Button></p>}
        {create.isError && <p role="alert">Chưa xác nhận được đơn: {create.error.message}. Kiểm tra danh sách trước khi thử lại để tránh tạo trùng.</p>}
        {resourceId && resources.isSuccess && !available.some(item => item.id === resourceId) && <p role="alert">Bàn đã chọn không còn sẵn sàng. Hãy chọn bàn khác.</p>}
        <div className="flex justify-end gap-2"><Button variant="secondary" disabled={create.isPending} onClick={() => setCreating(false)}>Hủy</Button><Button type="submit" disabled={create.isPending || !resources.isSuccess || (!!resourceId && !available.some(item => item.id === resourceId))}>{create.isPending ? 'Đang tạo…' : 'Tạo đơn'}</Button></div>
      </form>
    </Modal>}
  </div>;
}

export default OrdersPage;
