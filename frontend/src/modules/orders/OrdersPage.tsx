import { useState, type SubmitEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/modules/auth/AuthContext';
import { listCatalogItems, type CatalogItemDto } from '@/modules/catalog/catalogApi';
import { getAllowedResourceType, listResources, type OperationalResourceDto, type ResourceType } from '@/modules/resources/resourcesApi';
import { Button, EmptyState, Modal, PageHeader, SearchInput } from '@/shared/components/ui';
import { addItemToOrder, createOrder, listOrders, removeItemFromOrder, transferOrderResource, updateItemQuantity, type OrderDto, type OrderStatus } from './ordersApi';
import { OrderSettlement } from './OrderSettlement';
import { OrderSessionSummary } from './OrderSessionSummary';

const labels: Record<OrderStatus, string> = {
  OPEN: 'Đang phục vụ', PENDING_PAYMENT: 'Chờ thanh toán',
  COMPLETED: 'Đã thanh toán', CANCELLED: 'Đã hủy',
};
const amount = (value: number) => `${Number(value).toLocaleString('vi-VN')} đ`;

const ORDER_GROUPS: Array<{ title: string; statuses: OrderStatus[] }> = [
  { title: 'Đang phục vụ', statuses: ['OPEN'] },
  { title: 'Chờ thanh toán', statuses: ['PENDING_PAYMENT'] },
  { title: 'Đã hoàn tất', statuses: ['COMPLETED', 'CANCELLED'] },
];

function formatOrderListAmount(order: OrderDto) {
  if (order.status === 'OPEN') return amount(order.totalAmount);
  return Number.isFinite(order.payableAmount) ? amount(order.payableAmount) : '—';
}

function formatOrderGrandTotal(order: OrderDto) {
  if (order.status === 'OPEN') return amount(order.totalAmount);
  return Number.isFinite(order.payableAmount) ? amount(order.payableAmount) : 'Không xác định';
}

function resolveResourceLabel(order: OrderDto, resources: OperationalResourceDto[] | undefined) {
  if (!order.resourceId) return 'Mang đi';
  return resources?.find(resource => resource.id === order.resourceId)?.name ?? 'Bàn / phòng';
}

function OrderListPanel({
  orders,
  isPending,
  isError,
  isSuccess,
  isFetching,
  error,
  resources,
  selectedId,
  onRefresh,
  onSelect,
}: Readonly<{
  orders: OrderDto[] | undefined;
  isPending: boolean;
  isError: boolean;
  isSuccess: boolean;
  isFetching: boolean;
  error: Error | null;
  resources: OperationalResourceDto[] | undefined;
  selectedId: string;
  onRefresh: () => void;
  onSelect: (id: string) => void;
}>) {
  let content: React.ReactNode = null;
  if (isPending) {
    content = <output className="block p-5">Đang tải đơn hàng...</output>;
  } else if (isError) {
    content = <div role="alert" className="p-5">Không tải được đơn hàng: {error?.message} <Button variant="secondary" onClick={onRefresh}>Thử lại</Button></div>;
  } else if (isSuccess && orders) {
    content = orders.length === 0
      ? <EmptyState title="Chưa có đơn hàng" description="Tạo đơn để bắt đầu phục vụ." />
      : <div className="order-list">{ORDER_GROUPS.map(group => {
          const items = orders.filter(order => group.statuses.includes(order.status));
          if (items.length === 0) return null;
          return <section key={group.title} aria-label={group.title}>
            <h3 className="order-list-group-title">{group.title} <span>{items.length}</span></h3>
            {items.map(order => <button type="button" className={`order-list-row ${selectedId === order.id ? 'is-selected' : ''}`} aria-pressed={selectedId === order.id} key={order.id} onClick={() => onSelect(order.id)}>
              <span><strong>{resolveResourceLabel(order, resources)}</strong><small>{order.orderNumber}</small></span>
              <span className="order-list-meta"><strong>{formatOrderListAmount(order)}</strong><small>{labels[order.status]}</small></span>
            </button>)}
          </section>;
        })}</div>;
  }
  return <section className="panel">
    <div className="panel-header"><h2 className="panel-title">Đơn hàng</h2><Button variant="secondary" size="sm" disabled={isFetching} onClick={onRefresh}>{isFetching ? 'Đang tải…' : 'Làm mới'}</Button></div>
    {content}
  </section>;
}

function OrderItemsTable({
  order,
  editable,
  busy,
  onRunEdit,
}: Readonly<{
  order: OrderDto;
  editable: boolean;
  busy: boolean;
  onRunEdit: (operation: () => Promise<OrderDto>) => void;
}>) {
  if (order.items.length === 0) return <p className="order-hint">Đơn chưa có món.</p>;
  return <div className="table-wrap"><table className="data-table">
    <thead><tr><th>Món</th><th>Đơn giá</th><th>Số lượng</th><th>Thành tiền</th>{editable && <th>Thao tác</th>}</tr></thead>
    <tbody>{order.items.map(item => <tr key={item.id}>
      <td>{item.itemName}</td>
      <td>{amount(item.unitPrice)}</td>
      <td>{item.quantity}</td>
      <td>{amount(item.totalPrice)}</td>
      {editable && <td><div className="order-item-actions">
        <Button variant="secondary" size="sm" disabled={busy} aria-label={`Giảm ${item.itemName}`} onClick={() => onRunEdit(() => item.quantity === 1 ? removeItemFromOrder(order.id, item.id) : updateItemQuantity(order.id, item.id, item.quantity - 1))}>−</Button>
        <Button variant="secondary" size="sm" disabled={busy} aria-label={`Tăng ${item.itemName}`} onClick={() => onRunEdit(() => updateItemQuantity(order.id, item.id, item.quantity + 1))}>+</Button>
        <Button variant="ghost" size="sm" disabled={busy} onClick={() => onRunEdit(() => removeItemFromOrder(order.id, item.id))}>Xóa</Button>
      </div></td>}
    </tr>)}</tbody>
  </table></div>;
}

function OrderDetailPanel({
  selected,
  ordersReady,
  fnb,
  industryType,
  editable,
  tenantId,
  branchId,
  username,
  search,
  products,
  catalogPending,
  catalogError,
  catalogErrorMessage,
  catalogSuccess,
  editPending,
  editError,
  editErrorMessage,
  onSearchChange,
  onRefetchCatalog,
  onRunEdit,
  onOpenTransferTable,
  onOpenTransferSession,
}: Readonly<{
  selected: OrderDto | undefined;
  ordersReady: boolean;
  fnb: boolean;
  industryType: ResourceType | undefined;
  editable: boolean;
  tenantId: string;
  branchId: string;
  username: string;
  search: string;
  products: CatalogItemDto[];
  catalogPending: boolean;
  catalogError: boolean;
  catalogErrorMessage: string | undefined;
  catalogSuccess: boolean;
  editPending: boolean;
  editError: boolean;
  editErrorMessage: string | undefined;
  onSearchChange: (value: string) => void;
  onRefetchCatalog: () => void;
  onRunEdit: (operation: () => Promise<OrderDto>) => void;
  onOpenTransferTable: () => void;
  onOpenTransferSession: (sessionId: string) => void;
}>) {
  if (!selected || !ordersReady) {
    return <section className="panel order-detail"><EmptyState title="Chọn đơn hàng" description="Chọn một đơn để xem và gọi món." /></section>;
  }
  const transferNoun = industryType === 'ROOM_KARAOKE' ? 'phòng' : 'bàn';
  const sessionBlock = selected.sessionId
    ? <OrderSessionSummary key={selected.sessionId} sessionId={selected.sessionId} orderId={selected.id} tenantId={tenantId} branchId={branchId} timeCharge={selected.timeCharge} orderStatus={selected.status} />
    : selected.timeCharge > 0 && <div className="order-total"><span>Tiền giờ</span><strong>{amount(selected.timeCharge)}</strong></div>;

  return <section className="panel order-detail">
    <div className="panel-header">
      <div><h2 className="panel-title">Chi tiết đơn</h2><p className="muted">{selected.orderNumber} · {labels[selected.status]}</p></div>
      {selected.status === 'OPEN' && fnb && !selected.sessionId && <Button variant="secondary" size="sm" onClick={onOpenTransferTable}>Đổi bàn</Button>}
      {selected.status === 'OPEN' && !fnb && selected.sessionId && <Button variant="secondary" size="sm" onClick={() => onOpenTransferSession(selected.sessionId!)}>Chuyển {transferNoun}</Button>}
    </div>
    {selected.sessionId && selected.status === 'OPEN' && <p className="order-hint">Kết thúc phiên sử dụng để chốt tiền giờ trước khi thanh toán.</p>}
    <OrderItemsTable order={selected} editable={editable} busy={editPending} onRunEdit={onRunEdit} />
    {sessionBlock}
    <div className="order-total order-grand-total"><span>{selected.status === 'OPEN' ? 'Tạm tính theo máy chủ' : 'Tổng thanh toán'}</span><strong>{formatOrderGrandTotal(selected)}</strong></div>
    {editError && <p role="alert" className="order-hint">Chưa xác nhận được thay đổi: {editErrorMessage}. Kiểm tra lại đơn trước khi thử lại.</p>}
    {editable && <div className="order-products">
      <h3>Thêm món</h3>
      <SearchInput value={search} onChange={onSearchChange} placeholder="Tìm tên, mã hoặc nhóm món…" />
      {catalogPending && <p>Đang tải danh mục...</p>}
      {catalogError && <p role="alert">Không tải được danh mục: {catalogErrorMessage} <Button variant="secondary" size="sm" onClick={onRefetchCatalog}>Thử lại</Button></p>}
      {catalogSuccess && (products.length
        ? <div className="order-product-list">{products.map(item => <div className="order-product-row" key={item.id}><span><strong>{item.name}</strong><small>{item.category} · {amount(item.basePrice)} / {item.unit}</small></span><Button variant="secondary" size="sm" disabled={editPending} onClick={() => onRunEdit(() => addItemToOrder(selected.id, { catalogItemId: item.id, quantity: 1 }))}>Thêm</Button></div>)}</div>
        : <p className="muted">Không có món phù hợp.</p>)}
    </div>}
    <OrderSettlement key={selected.id} order={selected} tenantId={tenantId} branchId={branchId} username={username} />
  </section>;
}

function CreateOrderModal({
  resourceId,
  available,
  resourcesSuccess,
  resourcesError,
  resourcesErrorMessage,
  isPending,
  isError,
  errorMessage,
  onResourceChange,
  onRefetchResources,
  onClose,
  onSubmit,
}: Readonly<{
  resourceId: string;
  available: OperationalResourceDto[];
  resourcesSuccess: boolean;
  resourcesError: boolean;
  resourcesErrorMessage: string | undefined;
  isPending: boolean;
  isError: boolean;
  errorMessage: string | undefined;
  onResourceChange: (value: string) => void;
  onRefetchResources: () => void;
  onClose: () => void;
  onSubmit: (event: SubmitEvent<HTMLFormElement>) => void;
}>) {
  const invalidSelection = Boolean(resourceId && resourcesSuccess && !available.some(item => item.id === resourceId));
  return <Modal title="Tạo đơn hàng" description="Chọn bàn đang sẵn sàng hoặc tạo đơn mang đi." closeOnBackdrop={false} onClose={() => { if (!isPending) onClose(); }}>
    <form className="stack" onSubmit={onSubmit}>
      <label className="field"><span className="label">Hình thức phục vụ</span><select className="select" value={resourceId} onChange={event => onResourceChange(event.target.value)} disabled={!resourcesSuccess || isPending}><option value="">Mang đi / không gắn bàn</option>{available.map(resource => <option key={resource.id} value={resource.id}>{resource.name} ({resource.code})</option>)}</select></label>
      {resourcesError && <p role="alert">Không tải được bàn: {resourcesErrorMessage} <Button variant="secondary" size="sm" onClick={onRefetchResources}>Thử lại</Button></p>}
      {isError && <p role="alert">Chưa xác nhận được đơn: {errorMessage}. Kiểm tra danh sách trước khi thử lại để tránh tạo trùng.</p>}
      {invalidSelection && <p role="alert">Bàn đã chọn không còn sẵn sàng. Hãy chọn bàn khác.</p>}
      <div className="flex justify-end gap-2"><Button variant="secondary" disabled={isPending} onClick={onClose}>Hủy</Button><Button type="submit" disabled={isPending || !resourcesSuccess || invalidSelection}>{isPending ? 'Đang tạo…' : 'Tạo đơn'}</Button></div>
    </form>
  </Modal>;
}

function TransferTableModal({
  selected,
  resources,
  available,
  resourcesSuccess,
  targetTableId,
  isPending,
  isError,
  errorMessage,
  onTargetChange,
  onClose,
  onConfirm,
}: Readonly<{
  selected: OrderDto;
  resources: OperationalResourceDto[] | undefined;
  available: OperationalResourceDto[];
  resourcesSuccess: boolean;
  targetTableId: string;
  isPending: boolean;
  isError: boolean;
  errorMessage: string | undefined;
  onTargetChange: (value: string) => void;
  onClose: () => void;
  onConfirm: () => void;
}>) {
  const targets = available.filter(r => r.id !== selected.resourceId);
  const validTarget = Boolean(targetTableId && targets.some(r => r.id === targetTableId));
  const currentName = selected.resourceId
    ? resources?.find(r => r.id === selected.resourceId)?.name ?? 'Bàn hiện tại'
    : 'Mang đi';
  return <Modal title="Đổi bàn cho đơn hàng" description="Toàn bộ món đã gọi sẽ giữ nguyên trong cùng hóa đơn." closeOnBackdrop={false} onClose={() => { if (!isPending) onClose(); }}>
    <form className="stack" onSubmit={event => { event.preventDefault(); if (validTarget && !isPending) onConfirm(); }}>
      <p className="muted text-sm">Hiện tại: <strong>{currentName}</strong></p>
      <label className="field"><span className="label">Chọn bàn đích đang trống *</span><select className="select" required value={targetTableId} disabled={!resourcesSuccess || isPending} onChange={event => onTargetChange(event.target.value)}><option value="">Chọn bàn trống</option>{targets.map(resource => <option key={resource.id} value={resource.id}>{resource.name} ({resource.code})</option>)}</select></label>
      {targets.length === 0 && resourcesSuccess && <p role="alert">Hiện chưa có bàn trống khác để chuyển.</p>}
      {isError && <p role="alert">Không thể đổi bàn: {errorMessage}</p>}
      <div className="flex justify-end gap-2"><Button variant="secondary" disabled={isPending} onClick={onClose}>Quay lại</Button><Button type="submit" disabled={isPending || !validTarget}>{isPending ? 'Đang chuyển…' : 'Xác nhận đổi bàn'}</Button></div>
    </form>
  </Modal>;
}

export function OrdersPage() {
  const { session } = useAuth();
  const branchId = session?.activeBranchId;
  if (!session || !branchId) return <EmptyState title="Chưa chọn chi nhánh" description="Chọn chi nhánh để xem đơn hàng." />;
  return <OrderWorkspace key={`${session.tenantId}:${branchId}`} tenantId={session.tenantId} branchId={branchId} username={session.username} />;
}

function OrderWorkspace({ tenantId, branchId, username }: Readonly<{ tenantId: string; branchId: string; username: string }>) {
  const client = useQueryClient();
  const navigate = useNavigate();
  const orderKey = ['orders', tenantId, branchId];
  const orders = useQuery({ queryKey: orderKey, queryFn: () => listOrders(branchId), retry: false });
  const resources = useQuery({ queryKey: ['resources', tenantId, branchId], queryFn: () => listResources(branchId), retry: false });
  const catalog = useQuery({ queryKey: ['catalog', tenantId], queryFn: listCatalogItems, retry: false });
  const industry = useQuery({ queryKey: ['allowed-resource-type', tenantId], queryFn: getAllowedResourceType, retry: false });
  const [searchParams] = useSearchParams();
  const [selectedId, setSelectedId] = useState(searchParams.get('order') ?? '');
  const [creating, setCreating] = useState(!!searchParams.get('createResource'));
  const [resourceId, setResourceId] = useState(searchParams.get('createResource') ?? '');
  const [transferringTable, setTransferringTable] = useState(false);
  const [targetTableId, setTargetTableId] = useState('');
  const [search, setSearch] = useState('');
  const selected = orders.data?.find(order => order.id === selectedId);
  const fnb = industry.data === 'TABLE_FNB';
  const editable = selected?.status === 'OPEN' && (fnb || !!selected.sessionId);

  const invalidate = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: orderKey }),
      client.invalidateQueries({ queryKey: ['resources', tenantId, branchId] }),
      client.invalidateQueries({ queryKey: ['resource-operational-view', tenantId, branchId] }),
      client.invalidateQueries({ queryKey: ['order-sessions', tenantId, branchId] }),
      client.invalidateQueries({ queryKey: ['dashboard', tenantId, branchId] }),
    ]);
  };
  const create = useMutation({
    mutationFn: () => createOrder({ branchId, resourceId: resourceId || undefined }),
    onSuccess: async order => { await invalidate(); setSelectedId(order.id); setCreating(false); setResourceId(''); },
    onError: () => { void invalidate(); },
  });
  const transferTable = useMutation({
    mutationFn: () => transferOrderResource(selected!.id, targetTableId),
    onSuccess: async () => { setTransferringTable(false); setTargetTableId(''); await invalidate(); },
    onError: () => { void invalidate(); },
  });
  const edit = useMutation({
    mutationFn: async (operation: () => Promise<OrderDto>) => operation(),
    onSuccess: invalidate,
    onError: () => { void invalidate(); },
  });

  const available = resources.data?.filter(resource => resource.resourceType === 'TABLE_FNB' && resource.status === 'AVAILABLE') ?? [];
  const products = catalog.data?.filter(item => item.isActive && `${item.name} ${item.code} ${item.category}`.toLocaleLowerCase('vi').includes(search.toLocaleLowerCase('vi'))) ?? [];

  function submitCreate(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!create.isPending && fnb && (!resourceId || available.some(item => item.id === resourceId))) create.mutate();
  }
  function runEdit(operation: () => Promise<OrderDto>) {
    if (!edit.isPending && editable) { edit.reset(); edit.mutate(operation); }
  }

  return <div className="stack">
    <PageHeader title="Bán hàng và đơn hàng" description="Đơn hàng thuộc chi nhánh đang chọn." actions={fnb ? <Button onClick={() => { create.reset(); setCreating(true); }}>+ Tạo đơn</Button> : undefined} />
    {industry.isError && <div role="alert" className="panel p-5">Không xác định được ngành: {industry.error.message} <Button variant="secondary" onClick={() => void industry.refetch()}>Thử lại</Button></div>}
    {industry.isSuccess && !fnb && <p className="panel p-5">Đơn cho bàn bi-a và phòng karaoke được tạo từ phiên sử dụng.</p>}
    <div className="order-workspace">
      <OrderListPanel
        orders={orders.data}
        isPending={orders.isPending}
        isError={orders.isError}
        isSuccess={orders.isSuccess}
        isFetching={orders.isFetching}
        error={orders.error}
        resources={resources.data}
        selectedId={selectedId}
        onRefresh={() => void orders.refetch()}
        onSelect={id => { edit.reset(); setSelectedId(id); }}
      />
      <OrderDetailPanel
        selected={selected}
        ordersReady={orders.isSuccess}
        fnb={fnb}
        industryType={industry.data}
        editable={editable}
        tenantId={tenantId}
        branchId={branchId}
        username={username}
        search={search}
        products={products}
        catalogPending={catalog.isPending}
        catalogError={catalog.isError}
        catalogErrorMessage={catalog.error?.message}
        catalogSuccess={catalog.isSuccess}
        editPending={edit.isPending}
        editError={edit.isError}
        editErrorMessage={edit.error?.message}
        onSearchChange={setSearch}
        onRefetchCatalog={() => void catalog.refetch()}
        onRunEdit={runEdit}
        onOpenTransferTable={() => { transferTable.reset(); setTargetTableId(''); void resources.refetch(); setTransferringTable(true); }}
        onOpenTransferSession={sessionId => navigate(`/sessions?session=${sessionId}&transfer=1`)}
      />
    </div>
    {creating && <CreateOrderModal
      resourceId={resourceId}
      available={available}
      resourcesSuccess={resources.isSuccess}
      resourcesError={resources.isError}
      resourcesErrorMessage={resources.error?.message}
      isPending={create.isPending}
      isError={create.isError}
      errorMessage={create.error?.message}
      onResourceChange={setResourceId}
      onRefetchResources={() => void resources.refetch()}
      onClose={() => setCreating(false)}
      onSubmit={submitCreate}
    />}
    {transferringTable && selected?.status === 'OPEN' && fnb && <TransferTableModal
      selected={selected}
      resources={resources.data}
      available={available}
      resourcesSuccess={resources.isSuccess}
      targetTableId={targetTableId}
      isPending={transferTable.isPending}
      isError={transferTable.isError}
      errorMessage={transferTable.error?.message}
      onTargetChange={setTargetTableId}
      onClose={() => setTransferringTable(false)}
      onConfirm={() => transferTable.mutate()}
    />}
  </div>;
}

export default OrdersPage;
