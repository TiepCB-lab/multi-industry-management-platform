import { useState, type SubmitEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/modules/auth/AuthContext';
import { listCatalogItems, type CatalogItemDto } from '@/modules/catalog/catalogApi';
import { CategoryFilterBar, CategoryIconBadge, filterCatalogItems } from '@/modules/catalog/categoryVisuals';
import { getAllowedResourceType, listResources, type OperationalResourceDto, type ResourceType } from '@/modules/resources/resourcesApi';
import { Button, EmptyState, Modal, OperationalListPanel, PageHeader, SearchInput } from '@/shared/components/ui';
import { HISTORY_PAGE_SIZE, resolveHistoryDates, type HistoryRangePreset } from '@/shared/lib/historyRange';
import { addItemToOrder, createOrder, getOrder, listOrders, removeItemFromOrder, transferOrderResource, updateItemQuantity, type OrderDto, type OrderStatus } from './ordersApi';
import { OrderSettlement } from './OrderSettlement';
import { OrderSessionSummary } from './OrderSessionSummary';

const labels: Record<OrderStatus, string> = {
  OPEN: 'Đang phục vụ', PENDING_PAYMENT: 'Chờ thanh toán',
  COMPLETED: 'Đã thanh toán', CANCELLED: 'Đã hủy',
};
const amount = (value: number) => `${Number(value).toLocaleString('vi-VN')} đ`;

const ACTIVE_ORDER_GROUPS: Array<{ title: string; statuses: OrderStatus[] }> = [
  { title: 'Đang phục vụ', statuses: ['OPEN'] },
  { title: 'Chờ thanh toán', statuses: ['PENDING_PAYMENT'] },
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

function OrderListBody({
  listTab,
  visible,
  normalizedSearch,
  isPending,
  isError,
  isSuccess,
  error,
  resources,
  selectedId,
  onRefresh,
  onSelect,
}: Readonly<{
  listTab: 'active' | 'history';
  visible: OrderDto[];
  normalizedSearch: string;
  isPending: boolean;
  isError: boolean;
  isSuccess: boolean;
  error: Error | null;
  resources: OperationalResourceDto[] | undefined;
  selectedId: string;
  onRefresh: () => void;
  onSelect: (id: string) => void;
}>) {
  if (isPending) return <output className="block p-5">Đang tải đơn hàng...</output>;
  if (isError) {
    return (
      <div role="alert" className="p-5">
        Không tải được đơn hàng: {error?.message} <Button variant="secondary" onClick={onRefresh}>Thử lại</Button>
      </div>
    );
  }
  if (!isSuccess) return null;
  if (visible.length === 0) {
    const emptyTitle = listTab === 'active' ? 'Chưa có đơn hàng đang mở' : 'Không có đơn hàng trong lịch sử';
    let emptyDesc = listTab === 'active'
      ? 'Tạo đơn để bắt đầu phục vụ.'
      : 'Chưa có đơn đã thanh toán hoặc đã hủy trong khoảng ngày này.';
    if (normalizedSearch) emptyDesc = 'Thử đổi từ khóa hoặc mở rộng khoảng thời gian.';
    return <EmptyState title={emptyTitle} description={emptyDesc} />;
  }
  const renderOrderRow = (order: OrderDto) => (
    <button type="button" className={`order-list-row ${selectedId === order.id ? 'is-selected' : ''}`} aria-pressed={selectedId === order.id} key={order.id} onClick={() => onSelect(order.id)}>
      <span><strong>{resolveResourceLabel(order, resources)}</strong><small>{order.orderNumber}</small></span>
      <span className="order-list-meta"><strong>{formatOrderListAmount(order)}</strong><small>{labels[order.status]}</small></span>
    </button>
  );
  if (listTab === 'active') {
    return (
      <div className="order-list">
        {ACTIVE_ORDER_GROUPS.map(group => {
          const items = visible.filter(order => group.statuses.includes(order.status));
          if (items.length === 0) return null;
          return (
            <section key={group.title} aria-label={group.title}>
              <h3 className="order-list-group-title">{group.title} <span>{items.length}</span></h3>
              {items.map(renderOrderRow)}
            </section>
          );
        })}
      </div>
    );
  }
  return <div className="order-list">{visible.map(renderOrderRow)}</div>;
}

function OrderListPanel({
  listTab,
  activeCount,
  orders,
  hasMore,
  search,
  historyRange,
  isPending,
  isError,
  isSuccess,
  isFetching,
  error,
  resources,
  selectedId,
  onTabChange,
  onSearchChange,
  onRangeChange,
  onLoadMore,
  onRefresh,
  onSelect,
}: Readonly<{
  listTab: 'active' | 'history';
  activeCount: number;
  orders: OrderDto[] | undefined;
  hasMore: boolean;
  search: string;
  historyRange: HistoryRangePreset;
  isPending: boolean;
  isError: boolean;
  isSuccess: boolean;
  isFetching: boolean;
  error: Error | null;
  resources: OperationalResourceDto[] | undefined;
  selectedId: string;
  onTabChange: (tab: 'active' | 'history') => void;
  onSearchChange: (value: string) => void;
  onRangeChange: (preset: HistoryRangePreset) => void;
  onLoadMore: () => void;
  onRefresh: () => void;
  onSelect: (id: string) => void;
}>) {
  const normalizedSearch = search.trim().toLocaleLowerCase('vi');
  const visible = (orders ?? []).filter((order) => {
    if (!normalizedSearch) return true;
    const target = `${order.orderNumber} ${resolveResourceLabel(order, resources)}`.toLocaleLowerCase('vi');
    return target.includes(normalizedSearch);
  });

  return (
    <OperationalListPanel
      title="Đơn hàng"
      tabListLabel="Phân loại đơn hàng"
      rangeGroupLabel="Khoảng thời gian lịch sử đơn hàng"
      searchPlaceholder="Tìm mã đơn, bàn / phòng…"
      itemNoun="đơn"
      listTab={listTab}
      activeCount={activeCount}
      hasMore={hasMore}
      search={search}
      historyRange={historyRange}
      isFetching={isFetching}
      onTabChange={onTabChange}
      onSearchChange={onSearchChange}
      onRangeChange={onRangeChange}
      onLoadMore={onLoadMore}
      onRefresh={onRefresh}
    >
      <OrderListBody
        listTab={listTab}
        visible={visible}
        normalizedSearch={normalizedSearch}
        isPending={isPending}
        isError={isError}
        isSuccess={isSuccess}
        error={error}
        resources={resources}
        selectedId={selectedId}
        onRefresh={onRefresh}
        onSelect={onSelect}
      />
    </OperationalListPanel>
  );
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

function OrderAddItemsSection({
  orderId,
  search,
  categories,
  categoryFilter,
  categoryCounts,
  categoryTypes,
  totalProducts,
  products,
  catalogPending,
  catalogError,
  catalogErrorMessage,
  catalogSuccess,
  editPending,
  onSearchChange,
  onCategoryChange,
  onRefetchCatalog,
  onRunEdit,
}: Readonly<{
  orderId: string;
  search: string;
  categories: string[];
  categoryFilter: string;
  categoryCounts: Record<string, number>;
  categoryTypes: Record<string, CatalogItemDto['itemType']>;
  totalProducts: number;
  products: CatalogItemDto[];
  catalogPending: boolean;
  catalogError: boolean;
  catalogErrorMessage: string | undefined;
  catalogSuccess: boolean;
  editPending: boolean;
  onSearchChange: (value: string) => void;
  onCategoryChange: (value: string) => void;
  onRefetchCatalog: () => void;
  onRunEdit: (operation: () => Promise<OrderDto>) => void;
}>) {
  return (
    <div className="order-products">
      <h3>Thêm món</h3>
      <SearchInput value={search} onChange={onSearchChange} placeholder="Tìm tên, mã hoặc nhóm món…" />
      {catalogSuccess && <CategoryFilterBar categories={categories} selected={categoryFilter} counts={categoryCounts} total={totalProducts} itemTypes={categoryTypes} onSelect={onCategoryChange} />}
      {catalogPending && <p>Đang tải danh mục...</p>}
      {catalogError && <p role="alert">Không tải được danh mục: {catalogErrorMessage} <Button variant="secondary" size="sm" onClick={onRefetchCatalog}>Thử lại</Button></p>}
      {catalogSuccess && (products.length > 0
        ? (
          <div className="order-product-list">
            {products.map(item => (
              <div className="order-product-row" key={item.id}>
                <div className="order-product-main">
                  <CategoryIconBadge category={item.category} itemType={item.itemType} />
                  <span><strong>{item.name}</strong><small>{item.category} · {amount(item.basePrice)} / {item.unit}</small></span>
                </div>
                <Button variant="secondary" size="sm" disabled={editPending} onClick={() => onRunEdit(() => addItemToOrder(orderId, { catalogItemId: item.id, quantity: 1 }))}>Thêm</Button>
              </div>
            ))}
          </div>
        )
        : <p className="muted">Không có món phù hợp.</p>)}
    </div>
  );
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
  categories,
  categoryFilter,
  categoryCounts,
  categoryTypes,
  totalProducts,
  products,
  catalogPending,
  catalogError,
  catalogErrorMessage,
  catalogSuccess,
  editPending,
  editError,
  editErrorMessage,
  onSearchChange,
  onCategoryChange,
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
  categories: string[];
  categoryFilter: string;
  categoryCounts: Record<string, number>;
  categoryTypes: Record<string, CatalogItemDto['itemType']>;
  totalProducts: number;
  products: CatalogItemDto[];
  catalogPending: boolean;
  catalogError: boolean;
  catalogErrorMessage: string | undefined;
  catalogSuccess: boolean;
  editPending: boolean;
  editError: boolean;
  editErrorMessage: string | undefined;
  onSearchChange: (value: string) => void;
  onCategoryChange: (value: string) => void;
  onRefetchCatalog: () => void;
  onRunEdit: (operation: () => Promise<OrderDto>) => void;
  onOpenTransferTable: () => void;
  onOpenTransferSession: (sessionId: string) => void;
}>) {
  if (!selected || !ordersReady) {
    return <section className="panel order-detail"><EmptyState title="Chọn đơn hàng" description="Chọn một đơn để xem và gọi món." /></section>;
  }
  const transferNoun = industryType === 'ROOM_KARAOKE' ? 'phòng' : 'bàn';
  const activeSessionId = selected.sessionId;
  const sessionBlock = activeSessionId
    ? <OrderSessionSummary key={activeSessionId} sessionId={activeSessionId} orderId={selected.id} tenantId={tenantId} branchId={branchId} timeCharge={selected.timeCharge} orderStatus={selected.status} />
    : selected.timeCharge > 0 && <div className="order-total"><span>Tiền giờ</span><strong>{amount(selected.timeCharge)}</strong></div>;

  return <section className="panel order-detail">
    <div className="panel-header">
      <div><h2 className="panel-title">Chi tiết đơn</h2><p className="muted">{selected.orderNumber} · {labels[selected.status]}</p></div>
      {selected.status === 'OPEN' && fnb && !activeSessionId && <Button variant="secondary" size="sm" onClick={onOpenTransferTable}>Đổi bàn</Button>}
      {selected.status === 'OPEN' && !fnb && activeSessionId && <Button variant="secondary" size="sm" onClick={() => onOpenTransferSession(activeSessionId)}>Chuyển {transferNoun}</Button>}
    </div>
    {activeSessionId && selected.status === 'OPEN' && <p className="order-hint">Kết thúc phiên sử dụng để chốt tiền giờ trước khi thanh toán.</p>}
    <OrderItemsTable order={selected} editable={editable} busy={editPending} onRunEdit={onRunEdit} />
    {sessionBlock}
    <div className="order-total order-grand-total"><span>{selected.status === 'OPEN' ? 'Tạm tính theo máy chủ' : 'Tổng thanh toán'}</span><strong>{formatOrderGrandTotal(selected)}</strong></div>
    {editError && <p role="alert" className="order-hint">Chưa xác nhận được thay đổi: {editErrorMessage}. Kiểm tra lại đơn trước khi thử lại.</p>}
    {editable && (
      <OrderAddItemsSection
        orderId={selected.id}
        search={search}
        categories={categories}
        categoryFilter={categoryFilter}
        categoryCounts={categoryCounts}
        categoryTypes={categoryTypes}
        totalProducts={totalProducts}
        products={products}
        catalogPending={catalogPending}
        catalogError={catalogError}
        catalogErrorMessage={catalogErrorMessage}
        catalogSuccess={catalogSuccess}
        editPending={editPending}
        onSearchChange={onSearchChange}
        onCategoryChange={onCategoryChange}
        onRefetchCatalog={onRefetchCatalog}
        onRunEdit={onRunEdit}
      />
    )}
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

function resolveServerHistoryQuery(listSearch: string, resources: OperationalResourceDto[] | undefined): string | undefined {
  const trimmed = listSearch.trim();
  if (!trimmed) return undefined;
  const lowered = trimmed.toLocaleLowerCase('vi');
  const matchesResource = resources?.some(r => r.name.toLocaleLowerCase('vi').includes(lowered)) ?? false;
  return matchesResource ? undefined : trimmed;
}

function OrderWorkspace({ tenantId, branchId, username }: Readonly<{ tenantId: string; branchId: string; username: string }>) {
  const client = useQueryClient();
  const navigate = useNavigate();
  const orderKey = ['orders', tenantId, branchId];
  const [listTab, setListTab] = useState<'active' | 'history'>('active');
  const [listSearch, setListSearch] = useState('');
  const [historyRange, setHistoryRange] = useState<HistoryRangePreset>('today');
  const [historyLimit, setHistoryLimit] = useState(HISTORY_PAGE_SIZE);
  const historyDates = resolveHistoryDates(historyRange);
  const orders = useQuery({ queryKey: orderKey, queryFn: () => listOrders(branchId, { statuses: ['OPEN', 'PENDING_PAYMENT'] }), retry: false });
  const resources = useQuery({ queryKey: ['resources', tenantId, branchId], queryFn: () => listResources(branchId), retry: false });
  const serverHistoryQuery = resolveServerHistoryQuery(listSearch, resources.data);
  const historyOrders = useQuery({
    queryKey: ['orders-history', tenantId, branchId, historyRange, serverHistoryQuery ?? '', historyLimit],
    queryFn: () => listOrders(branchId, { statuses: ['COMPLETED', 'CANCELLED'], ...historyDates, q: serverHistoryQuery, limit: historyLimit + 1 }),
    retry: false,
    enabled: listTab === 'history',
  });
  const catalog = useQuery({ queryKey: ['catalog', tenantId], queryFn: listCatalogItems, retry: false });
  const industry = useQuery({ queryKey: ['allowed-resource-type', tenantId], queryFn: getAllowedResourceType, retry: false });
  const [searchParams] = useSearchParams();
  const [selectedId, setSelectedId] = useState(searchParams.get('order') ?? '');
  const [creating, setCreating] = useState(!!searchParams.get('createResource'));
  const [resourceId, setResourceId] = useState(searchParams.get('createResource') ?? '');
  const [transferringTable, setTransferringTable] = useState(false);
  const [targetTableId, setTargetTableId] = useState('');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const activeItems = orders.data?.filter(order => order.status === 'OPEN' || order.status === 'PENDING_PAYMENT') ?? [];
  const rawHistory = historyOrders.data ?? [];
  const hasMoreHistory = rawHistory.length > historyLimit;
  const historyItems = hasMoreHistory ? rawHistory.slice(0, historyLimit) : rawHistory;
  const listedSelected = activeItems.find(order => order.id === selectedId) ?? historyItems.find(order => order.id === selectedId);
  const fallbackOrder = useQuery({
    queryKey: ['order-detail', tenantId, branchId, selectedId],
    queryFn: () => getOrder(selectedId),
    enabled: Boolean(selectedId) && !listedSelected && (orders.isSuccess || historyOrders.isSuccess),
    retry: false,
  });
  const selected = listedSelected ?? fallbackOrder.data;
  const fnb = industry.data === 'TABLE_FNB';
  const editable = selected?.status === 'OPEN' && (fnb || !!selected.sessionId);

  const invalidate = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: orderKey }),
      client.invalidateQueries({ queryKey: ['orders-history', tenantId, branchId] }),
      client.invalidateQueries({ queryKey: ['order-detail', tenantId, branchId] }),
      client.invalidateQueries({ queryKey: ['resources', tenantId, branchId] }),
      client.invalidateQueries({ queryKey: ['resource-operational-view', tenantId, branchId] }),
      client.invalidateQueries({ queryKey: ['order-sessions', tenantId, branchId] }),
      client.invalidateQueries({ queryKey: ['dashboard', tenantId, branchId] }),
    ]);
  };
  const create = useMutation({
    mutationFn: () => createOrder({ branchId, resourceId: resourceId || undefined }),
    onSuccess: async order => { setListTab('active'); await invalidate(); setSelectedId(order.id); setCreating(false); setResourceId(''); },
    onError: () => { void invalidate(); },
  });
  const transferTable = useMutation({
    mutationFn: () => {
      if (!selected) return Promise.reject(new Error('Chưa chọn đơn hàng'));
      return transferOrderResource(selected.id, targetTableId);
    },
    onSuccess: async () => { setTransferringTable(false); setTargetTableId(''); await invalidate(); },
    onError: () => { void invalidate(); },
  });
  const edit = useMutation({
    mutationFn: async (operation: () => Promise<OrderDto>) => operation(),
    onSuccess: invalidate,
    onError: () => { void invalidate(); },
  });

  const available = resources.data?.filter(resource => resource.resourceType === 'TABLE_FNB' && resource.status === 'AVAILABLE') ?? [];
  const activeProducts = catalog.data?.filter(item => item.isActive) ?? [];
  const catalogPicker = filterCatalogItems(activeProducts, categoryFilter, search);
  const currentList = listTab === 'active'
    ? { items: activeItems, hasMore: false, query: orders }
    : { items: historyItems, hasMore: hasMoreHistory, query: historyOrders };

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
        listTab={listTab}
        activeCount={activeItems.length}
        orders={currentList.items}
        hasMore={currentList.hasMore}
        search={listSearch}
        historyRange={historyRange}
        isPending={currentList.query.isPending}
        isError={currentList.query.isError}
        isSuccess={currentList.query.isSuccess}
        isFetching={currentList.query.isFetching}
        error={currentList.query.error}
        resources={resources.data}
        selectedId={selectedId}
        onTabChange={next => { setListTab(next); setHistoryLimit(HISTORY_PAGE_SIZE); }}
        onSearchChange={value => { setListSearch(value); setHistoryLimit(HISTORY_PAGE_SIZE); }}
        onRangeChange={preset => { setHistoryRange(preset); setHistoryLimit(HISTORY_PAGE_SIZE); }}
        onLoadMore={() => setHistoryLimit(limit => limit + HISTORY_PAGE_SIZE)}
        onRefresh={() => void currentList.query.refetch()}
        onSelect={id => { edit.reset(); setSelectedId(id); }}
      />
      <OrderDetailPanel
        selected={selected}
        ordersReady={orders.isSuccess || historyOrders.isSuccess || fallbackOrder.isSuccess}
        fnb={fnb}
        industryType={industry.data}
        editable={editable}
        tenantId={tenantId}
        branchId={branchId}
        username={username}
        search={search}
        categories={catalogPicker.categories}
        categoryFilter={catalogPicker.activeCategory}
        categoryCounts={catalogPicker.counts}
        categoryTypes={catalogPicker.itemTypes}
        totalProducts={activeProducts.length}
        products={catalogPicker.visible}
        catalogPending={catalog.isPending}
        catalogError={catalog.isError}
        catalogErrorMessage={catalog.error?.message}
        catalogSuccess={catalog.isSuccess}
        editPending={edit.isPending}
        editError={edit.isError}
        editErrorMessage={edit.error?.message}
        onSearchChange={setSearch}
        onCategoryChange={setCategoryFilter}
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
