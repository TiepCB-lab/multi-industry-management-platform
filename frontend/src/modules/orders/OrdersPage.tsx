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
import { useCallback, useEffect, useMemo, useState, type SyntheticEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowUpRight,
  Banknote,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Coffee,
  CreditCard,
  Download,
  LayoutGrid,
  List,
  Loader2,
  Minus,
  Plus,
  ReceiptText,
  RefreshCw,
  ShoppingBag,
  Trash2,
  Utensils,
  Wallet,
  Wifi,
  WifiOff,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useAuth } from '@/modules/auth/AuthContext';
import * as catalogApi from '@/modules/catalog/catalogApi';
import type { CatalogItemDto } from '@/modules/catalog/catalogApi';
import * as resourcesApi from '@/modules/resources/resourcesApi';
import type { OperationalResourceDto } from '@/modules/resources/resourcesApi';
import * as sessionsApi from '@/modules/sessions/sessionsApi';
import type { SessionDto } from '@/modules/sessions/sessionsApi';
import { getBranches, getProfile } from '@/shared/api/managementApi';
import { Badge, Button, EmptyState, Modal, PageHeader, SearchInput } from '@/shared/components/ui';
import { duration, money, shortTime } from '@/shared/store/workspace';
import * as ordersApi from './ordersApi';
import type { OrderDto, OrderStatus, PaymentMethod } from './ordersApi';

type OrderViewMode = 'POS' | 'LIST';
type ConnectionState = 'ONLINE' | 'OFFLINE' | 'UNKNOWN';

const orderLabels: Record<OrderStatus, string> = {
  OPEN: 'Đang phục vụ',
  PENDING_PAYMENT: 'Chờ thanh toán',
  COMPLETED: 'Đã thanh toán',
  CANCELLED: 'Đã hủy',
};

const orderTones = {
  OPEN: 'blue',
  PENDING_PAYMENT: 'amber',
  COMPLETED: 'green',
  CANCELLED: 'red',
} as const;

const paymentLabels: Record<PaymentMethod, string> = {
  CASH: 'Tiền mặt',
  CARD: 'Thẻ ngân hàng',
  TRANSFER: 'Chuyển khoản',
};

const paymentMethodIcons: Record<PaymentMethod, LucideIcon> = {
  CASH: Banknote,
  CARD: CreditCard,
  TRANSFER: Wallet,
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
  const [creating, setCreating] = useState(false);
  const [resourceId, setResourceId] = useState('');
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
    if (!create.isPending && fnb) create.mutate();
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
        <div className="flex justify-end gap-2"><Button variant="secondary" disabled={create.isPending} onClick={() => setCreating(false)}>Hủy</Button><Button type="submit" disabled={create.isPending || !resources.isSuccess}>{create.isPending ? 'Đang tạo…' : 'Tạo đơn'}</Button></div>
      </form>
    </Modal>}
  </div>;
}

export default OrdersPage;
const cardTones = ['#eef7f4', '#fef6e8', '#eff5fb', '#fdf0f3', '#f3f1fb'];
const TAKEAWAY_LABEL = 'Mang đi';

function getCatalogVisual(item: CatalogItemDto, index: number): { Icon: LucideIcon; color: string } {
  const Icon = item.itemType === 'SERVICE' ? Utensils : Coffee;
  return { Icon, color: cardTones[index % cardTones.length] };
}

function renderOnlineStatus(status: ConnectionState) {
  if (status === 'ONLINE') {
    return (
      <span className="flex items-center gap-1.5 font-medium text-emerald-600">
        <Wifi size={14} /> Đã kết nối
      </span>
    );
  }
  if (status === 'OFFLINE') {
    return (
      <span className="flex items-center gap-1.5 text-amber-600">
        <WifiOff size={14} /> Mất kết nối
      </span>
    );
  }
  return (
    <span className="flex items-center gap-1.5 text-slate-400">
      <Wifi size={14} /> Đang đồng bộ
    </span>
  );
}

function resolveSelectedOrder(orders: readonly OrderDto[], requestedId: string | null): OrderDto | undefined {
  if (requestedId) {
    const match = orders.find((order) => order.id === requestedId);
    if (match) return match;
  }
  const active = orders.find((order) => order.status === 'OPEN' || order.status === 'PENDING_PAYMENT');
  return active ?? orders[0];
}

function getStatusActionText(orderStatus: OrderStatus): string {
  if (orderStatus === 'PENDING_PAYMENT') return 'chốt để thanh toán';
  if (orderStatus === 'COMPLETED') return 'thanh toán';
  return 'hủy';
}

interface OrderFinancials {
  readonly itemSubtotal: number;
  readonly timeCharge: number;
  readonly tax: number;
  readonly discount: number;
  readonly total: number;
  readonly itemCount: number;
}

function calculateOrderFinancials(
  selected: OrderDto | undefined,
  activeSession: SessionDto | undefined
): OrderFinancials {
  if (!selected) {
    return { itemSubtotal: 0, timeCharge: 0, tax: 0, discount: 0, total: 0, itemCount: 0 };
  }

  const itemSubtotal = Number(selected.subtotal ?? 0);
  const tax = Number(selected.taxAmount ?? 0);
  const discount = Number(selected.discountAmount ?? 0);
  const itemCount = selected.items.reduce((count, item) => count + item.quantity, 0);

  let timeCharge = Number(selected.timeCharge ?? 0);
  let total = Number(selected.totalAmount ?? itemSubtotal + timeCharge + tax - discount);

  if (selected.status === 'OPEN' && activeSession) {
    const snapshot = sessionsApi.parsePricingSnapshot(activeSession.pricingSnapshot);
    if (snapshot) {
      timeCharge = sessionsApi.calculateUiTimeCharge(activeSession.startTime, null, snapshot).estimatedCharge;
      total = Math.max(0, itemSubtotal + timeCharge + tax - discount);
    }
  }

  return { itemSubtotal, timeCharge, tax, discount, total, itemCount };
}

function formatResourceOptionLabel(item: OperationalResourceDto): string {
  let suffix = '';
  if (item.resourceType === 'TABLE_BILLIARDS') suffix = ' · Bi-a tính giờ';
  else if (item.resourceType === 'ROOM_KARAOKE') suffix = ' · Karaoke tính giờ';
  return `${item.name} (${item.code}) · ${item.capacity} chỗ${suffix}`;
}

interface CreateOrderModalProps {
  readonly isOpen: boolean;
  readonly submitting: boolean;
  readonly error: string;
  readonly resources: readonly OperationalResourceDto[];
  readonly onClose: () => void;
  readonly onSubmit: (resourceId: string) => Promise<void>;
}

function CreateOrderModal({
  isOpen,
  submitting,
  error,
  resources,
  onClose,
  onSubmit,
}: Readonly<CreateOrderModalProps>) {
  const [resourceId, setResourceId] = useState('');

  useEffect(() => {
    if (isOpen) setResourceId('');
  }, [isOpen]);

  if (!isOpen) return null;

  const selectedRes = resourceId ? resources.find((item) => item.id === resourceId) : undefined;
  const isTimeBilled = selectedRes ? selectedRes.resourceType !== 'TABLE_FNB' : false;

  const handleSubmit = (event: SyntheticEvent) => {
    event.preventDefault();
    void onSubmit(resourceId);
  };

  return (
    <Modal
      title="Tạo đơn hàng"
      description="Chọn bàn/phòng khả dụng hoặc tạo đơn mang đi trên máy chủ."
      onClose={() => {
        if (!submitting) onClose();
      }}
    >
      <form className="stack" onSubmit={handleSubmit}>
        <label className="field">
          <span className="label">Không gian phục vụ</span>
          <select
            className="select"
            disabled={submitting}
            value={resourceId}
            onChange={(event) => setResourceId(event.target.value)}
          >
            <option value="">Đơn mang đi / không gắn bàn</option>
            {resources
              .filter((item) => item.status === 'AVAILABLE' || item.status === 'RESERVED')
              .map((item) => (
                <option key={item.id} value={item.id}>
                  {formatResourceOptionLabel(item)}
                </option>
              ))}
          </select>
        </label>
        {isTimeBilled && (
          <p className="rounded-lg bg-amber-50 p-3 text-xs leading-relaxed text-amber-700">
            Phiên tính giờ sẽ bắt đầu ngay trên máy chủ khi tạo đơn cho bàn bi-a hoặc phòng karaoke này.
          </p>
        )}
        {error && (
          <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </p>
        )}
        <Button type="submit" className="w-full" disabled={submitting}>
          {submitting ? (
            <span className="flex items-center justify-center gap-2">
              <Loader2 size={16} className="animate-spin" /> Đang tạo đơn...
            </span>
          ) : (
            <span className="flex items-center justify-center gap-2">
              <Plus size={16} /> Tạo đơn &amp; gọi món
            </span>
          )}
        </Button>
      </form>
    </Modal>
  );
}

interface ConfirmCheckoutModalProps {
  readonly isOpen: boolean;
  readonly selected: OrderDto;
  readonly resourceName: string;
  readonly total: number;
  readonly hasActiveSession: boolean;
  readonly submitting: boolean;
  readonly error: string;
  readonly onClose: () => void;
  readonly onConfirm: (orderId: string) => Promise<void>;
}

function ConfirmCheckoutModal({
  isOpen,
  selected,
  resourceName,
  total,
  hasActiveSession,
  submitting,
  error,
  onClose,
  onConfirm,
}: Readonly<ConfirmCheckoutModalProps>) {
  if (!isOpen) return null;

  return (
    <Modal
      title={hasActiveSession ? 'Chốt phiên & đơn hàng' : 'Chốt đơn hàng'}
      description="Kiểm tra lần cuối trước khi chuyển sang trạng thái chờ thanh toán."
      onClose={() => {
        if (!submitting) onClose();
      }}
    >
      <div className="stack">
        <div className="rounded-xl bg-slate-50 p-5">
          <div className="flex justify-between text-sm">
            <span>{selected.orderNumber}</span>
            <span>{resourceName}</span>
          </div>
          <div className="mt-5 flex justify-between">
            <span className="muted">Tổng tạm tính</span>
            <strong className="text-xl text-teal-700">{money(total)}</strong>
          </div>
        </div>
        <p className="text-sm leading-relaxed text-slate-500">
          Sau khi chốt, đơn không thể thêm hoặc sửa món.
          {hasActiveSession && ' Đồng hồ của phiên sẽ dừng và cước giờ chính thức được máy chủ tính lúc xác nhận.'}{' '}
          Bàn / phòng được giải phóng khi thanh toán thành công.
        </p>
        {error && (
          <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button
            variant="secondary"
            disabled={submitting}
            onClick={() => {
              if (!submitting) onClose();
            }}
          >
            Kiểm tra lại
          </Button>
          <Button
            onClick={() => {
              void onConfirm(selected.id);
            }}
            disabled={submitting}
          >
            {submitting ? (
              <span className="flex items-center gap-1.5">
                <Loader2 size={16} className="animate-spin" /> Đang chốt...
              </span>
            ) : (
              <span className="flex items-center gap-1.5">
                <Check size={16} /> Xác nhận chốt
              </span>
            )}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

interface PaymentModalProps {
  readonly isOpen: boolean;
  readonly selected: OrderDto;
  readonly resourceName: string;
  readonly total: number;
  readonly submitting: boolean;
  readonly error: string;
  readonly onClose: () => void;
  readonly onConfirm: (orderId: string, method: PaymentMethod) => Promise<void>;
}

function PaymentModal({
  isOpen,
  selected,
  resourceName,
  total,
  submitting,
  error,
  onClose,
  onConfirm,
}: Readonly<PaymentModalProps>) {
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('CASH');
  const [cashReceived, setCashReceived] = useState(String(total));

  useEffect(() => {
    if (isOpen) {
      setPaymentMethod('CASH');
      setCashReceived(String(total));
    }
  }, [isOpen, selected.id, total]);

  if (!isOpen) return null;

  const cashAmount = Number(cashReceived);
  const isCashInsufficient = Number.isFinite(cashAmount) && cashAmount < total;
  const isPaymentDisabled =
    submitting || (paymentMethod === 'CASH' && (!Number.isFinite(cashAmount) || cashAmount < total));

  return (
    <Modal
      title="Thanh toán đơn hàng"
      description={`${selected.orderNumber} · ${resourceName}`}
      onClose={() => {
        if (!submitting) onClose();
      }}
    >
      <div className="stack">
        <div className="rounded-xl bg-teal-50 p-5 text-center">
          <p className="text-xs font-medium text-teal-700">TỔNG THANH TOÁN</p>
          <p className="mt-2 text-3xl font-semibold tracking-tight text-teal-800">{money(total)}</p>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {(['CASH', 'TRANSFER', 'CARD'] as const).map((method) => {
            const Icon = paymentMethodIcons[method];
            const isSelected = paymentMethod === method;
            return (
              <button
                key={method}
                type="button"
                disabled={submitting}
                className={`flex flex-col items-center gap-2 rounded-xl border p-3 text-xs font-medium ${
                  isSelected
                    ? 'border-teal-600 bg-teal-50 text-teal-800'
                    : 'border-slate-200 text-slate-500'
                }`}
                onClick={() => setPaymentMethod(method)}
              >
                <Icon size={20} />
                {paymentLabels[method]}
              </button>
            );
          })}
        </div>
        {paymentMethod === 'CASH' && (
          <>
            <label className="field">
              <span className="label">Tiền khách đưa (₫)</span>
              <input
                disabled={submitting}
                className="input"
                type="number"
                min={total}
                step={1000}
                value={cashReceived}
                onChange={(event) => setCashReceived(event.target.value)}
              />
            </label>
            <div className="summary-line">
              <span>Tiền thừa trả khách</span>
              <strong className="text-slate-800">{money(Math.max(0, cashAmount - total))}</strong>
            </div>
            {isCashInsufficient && <p className="text-xs text-amber-700">Số tiền khách đưa chưa đủ thanh toán.</p>}
          </>
        )}
        <p className="rounded-lg border border-teal-100 bg-teal-50/70 p-3 text-xs leading-relaxed text-teal-800">
          Giao dịch được ghi nhận trực tiếp trên máy chủ kèm khóa chống trùng lặp Idempotency-Key.
        </p>
        {error && (
          <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </p>
        )}
        <Button
          className="w-full"
          disabled={isPaymentDisabled}
          onClick={() => {
            void onConfirm(selected.id, paymentMethod);
          }}
        >
          {submitting ? (
            <span className="flex items-center justify-center gap-2">
              <Loader2 size={17} className="animate-spin" /> Đang ghi nhận thanh toán...
            </span>
          ) : (
            <span className="flex items-center justify-center gap-2">
              <CheckCheck size={17} /> Xác nhận thanh toán
            </span>
          )}
        </Button>
      </div>
    </Modal>
  );
}

interface CancelOrderModalProps {
  readonly isOpen: boolean;
  readonly selected: OrderDto;
  readonly submitting: boolean;
  readonly error: string;
  readonly onClose: () => void;
  readonly onConfirm: (orderId: string, reason: string) => Promise<void>;
}

function CancelOrderModal({
  isOpen,
  selected,
  submitting,
  error,
  onClose,
  onConfirm,
}: Readonly<CancelOrderModalProps>) {
  const [cancelReason, setCancelReason] = useState('');

  useEffect(() => {
    if (isOpen) setCancelReason('');
  }, [isOpen, selected.id]);

  if (!isOpen) return null;

  const handleSubmit = (event: SyntheticEvent) => {
    event.preventDefault();
    void onConfirm(selected.id, cancelReason);
  };

  return (
    <Modal
      title="Hủy đơn hàng"
      description="Thao tác hủy đơn trên máy chủ với lý do cụ thể."
      onClose={() => {
        if (!submitting) onClose();
      }}
    >
      <form className="stack" onSubmit={handleSubmit}>
        <p className="text-sm leading-relaxed text-slate-500">
          Hủy đơn <strong>{selected.orderNumber}</strong> sẽ giải phóng bàn / phòng về trạng thái sẵn sàng (đối với đơn gắn phiên chỉ hủy được khi chưa có món).
        </p>
        <label className="field">
          <span className="label">Lý do hủy</span>
          <textarea
            disabled={submitting}
            className="textarea"
            required
            rows={3}
            maxLength={500}
            value={cancelReason}
            onChange={(event) => setCancelReason(event.target.value)}
            placeholder="Ví dụ: Khách đổi ý, gọi nhầm món"
          />
        </label>
        {error && (
          <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button
            variant="secondary"
            disabled={submitting}
            onClick={() => {
              if (!submitting) onClose();
            }}
          >
            Giữ đơn hàng
          </Button>
          <Button variant="danger" type="submit" disabled={!cancelReason.trim() || submitting}>
            {submitting ? (
              <span className="flex items-center gap-1.5">
                <Loader2 size={15} className="animate-spin" /> Đang hủy...
              </span>
            ) : (
              <span className="flex items-center gap-1.5">
                <Trash2 size={15} /> Xác nhận hủy
              </span>
            )}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function getOrderTypeLabel(order: OrderDto): string {
  if (order.sessionId) return 'Đơn theo phiên sử dụng';
  return order.resourceId ? 'Phục vụ tại bàn' : TAKEAWAY_LABEL;
}

interface OrdersCartPanelProps {
  readonly selected: OrderDto | undefined;
  readonly resourceName: string;
  readonly activeSession: SessionDto | undefined;
  readonly editable: boolean;
  readonly canCollectPayment: boolean;
  readonly canCancelOrder: boolean;
  readonly financials: OrderFinancials;
  readonly loadingItems: Record<string, boolean>;
  readonly handleQuantityChange: (orderId: string, itemId: string, nextQty: number) => Promise<void>;
  readonly submittingCheckout: boolean;
  readonly submittingPayment: boolean;
  readonly setCreating: (c: boolean) => void;
  readonly setConfirmCheckout: (c: boolean) => void;
  readonly openPayment: () => void;
  readonly setCancelling: (c: boolean) => void;
  readonly downloadReceipt: (order: OrderDto) => void;
  readonly refreshKey: number;
}

function OrdersCartPanel({
  selected,
  resourceName,
  activeSession,
  editable,
  canCollectPayment,
  canCancelOrder,
  financials,
  loadingItems,
  handleQuantityChange,
  submittingCheckout,
  submittingPayment,
  setCreating,
  setConfirmCheckout,
  openPayment,
  setCancelling,
  downloadReceipt,
  refreshKey,
}: Readonly<OrdersCartPanelProps>) {
  if (!selected) {
    return (
      <aside className="panel cart-panel self-start">
        <EmptyState
          title="Sẵn sàng cho đơn đầu tiên"
          description="Tạo đơn mang đi hoặc nhận một bàn / phòng để gọi món."
          action={
            <Button onClick={() => setCreating(true)}>
              <Plus size={16} /> Tạo đơn hàng
            </Button>
          }
        />
      </aside>
    );
  }

  const { itemSubtotal, timeCharge, tax, discount, total, itemCount } = financials;

  return (
    <aside className="panel cart-panel self-start">
      <div className="panel-header">
        <div>
          <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            CHI TIẾT ĐƠN HÀNG
          </div>
          <h2 className="panel-title">{resourceName}</h2>
        </div>
        <Badge tone={orderTones[selected.status]}>{orderLabels[selected.status]}</Badge>
      </div>
      <div className="border-y border-slate-100 bg-slate-50/70 px-5 py-3">
        <div className="flex justify-between text-xs">
          <span className="font-semibold text-slate-600">{selected.orderNumber}</span>
          <span className="text-slate-400">{shortTime(selected.createdAt)}</span>
        </div>
        <div className="mt-1.5 text-xs text-slate-500">
          {getOrderTypeLabel(selected)} · {itemCount} món
        </div>
      </div>
      {activeSession && (
        <div
          key={refreshKey}
          className="mx-5 mt-4 flex items-center justify-between rounded-lg bg-teal-50 px-3 py-2.5 text-xs text-teal-700"
        >
          <span className="flex items-center gap-1.5">
            <Clock3 size={14} /> Phiên đang chạy
          </span>
          <span className="font-mono font-semibold">{duration(activeSession.startTime)}</span>
        </div>
      )}
      <div className="max-h-[420px] min-h-36 overflow-y-auto px-5 py-1">
        {selected.items.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 py-9 text-center">
            <ShoppingBag size={28} strokeWidth={1.3} className="text-slate-300" />
            <p className="text-sm text-slate-500">Chưa có món trong đơn</p>
            <p className="text-xs text-slate-400">Chọn món từ thực đơn bên cạnh.</p>
          </div>
        ) : (
          selected.items.map((item) => {
            const itemBusy = loadingItems[`${selected.id}-${item.id}`];
            return (
              <div key={item.id} className="cart-item">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-medium text-slate-700">{item.itemName}</h3>
                    <span className="text-xs text-slate-400">{money(item.unitPrice)} / món</span>
                  </div>
                  <strong className="whitespace-nowrap text-sm font-semibold">{money(item.totalPrice)}</strong>
                </div>
                <div className="mt-2.5 flex items-center justify-between">
                  {editable ? (
                    <div className="qty-control">
                      <button
                        type="button"
                        disabled={itemBusy}
                        aria-label={`Giảm ${item.itemName}`}
                        onClick={() => {
                          void handleQuantityChange(selected.id, item.id, item.quantity - 1);
                        }}
                      >
                        <Minus size={12} />
                      </button>
                      <span>{item.quantity}</span>
                      <button
                        type="button"
                        disabled={itemBusy}
                        aria-label={`Tăng ${item.itemName}`}
                        onClick={() => {
                          void handleQuantityChange(selected.id, item.id, item.quantity + 1);
                        }}
                      >
                        <Plus size={12} />
                      </button>
                    </div>
                  ) : (
                    <span className="text-xs text-slate-500">Số lượng: {item.quantity}</span>
                  )}
                  {editable && (
                    <button
                      type="button"
                      disabled={itemBusy}
                      className="text-slate-300 hover:text-red-500 disabled:opacity-50"
                      aria-label={`Xóa ${item.itemName}`}
                      onClick={() => {
                        void handleQuantityChange(selected.id, item.id, 0);
                      }}
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
      <div className="border-t border-dashed border-slate-200 p-5">
        <div className="summary-line">
          <span>Tiền món ({itemCount})</span>
          <span>{money(itemSubtotal)}</span>
        </div>
        {(timeCharge > 0 || activeSession) && (
          <div className="summary-line">
            <span>Cước giờ {activeSession && '(tạm tính)'}</span>
            <span>{money(timeCharge)}</span>
          </div>
        )}
        {tax > 0 && (
          <div className="summary-line">
            <span>Thuế</span>
            <span>{money(tax)}</span>
          </div>
        )}
        {discount > 0 && (
          <div className="summary-line">
            <span>Giảm giá</span>
            <span>-{money(discount)}</span>
          </div>
        )}
        <div className="my-4 flex items-center justify-between border-t border-slate-100 pt-4">
          <div>
            <span className="text-sm font-semibold">{activeSession ? 'Tạm tính' : 'Tổng thanh toán'}</span>
            <div className="mt-0.5 flex items-center gap-1 text-[11px] font-medium text-emerald-600">
              <CheckCircle2 size={12} /> Số liệu từ máy chủ
            </div>
          </div>
          <strong className="text-2xl tracking-tight text-teal-700">{money(total)}</strong>
        </div>

        {selected.status === 'OPEN' && (
          <Button
            className="w-full"
            disabled={(total <= 0 && !activeSession) || submittingCheckout}
            onClick={() => setConfirmCheckout(true)}
          >
            <ReceiptText size={17} /> {activeSession ? 'Chốt phiên & chuyển thanh toán' : 'Chốt đơn hàng'}
          </Button>
        )}
        {selected.status === 'PENDING_PAYMENT' &&
          (canCollectPayment ? (
            <Button className="w-full" onClick={openPayment} disabled={submittingPayment}>
              <Wallet size={17} /> Thanh toán {money(total)}
            </Button>
          ) : (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-center text-xs text-amber-800">
              Đơn đang chờ thu ngân hoặc quản lý xác nhận thanh toán.
            </div>
          ))}
        {selected.status === 'COMPLETED' && (
          <div className="mb-3 flex items-center justify-center gap-2 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">
            <CheckCheck size={18} /> Đã thanh toán hoàn tất
          </div>
        )}
        {selected.status === 'CANCELLED' && (
          <div className="mb-3 rounded-xl bg-red-50 p-3 text-sm text-red-600">Đơn hàng đã được hủy</div>
        )}
        <div className="mt-3 flex justify-between gap-2">
          {canCancelOrder && (selected.status === 'OPEN' || selected.status === 'PENDING_PAYMENT') && (
            <Button variant="ghost" size="sm" onClick={() => setCancelling(true)}>
              <X size={14} /> Hủy đơn
            </Button>
          )}
          {!activeSession && selected.status !== 'CANCELLED' && (
            <Button variant="ghost" size="sm" onClick={() => downloadReceipt(selected)}>
              <Download size={14} /> Tải phiếu tạm
            </Button>
          )}
        </div>
      </div>
    </aside>
  );
}

interface OrdersPosViewProps {
  readonly selected: OrderDto | undefined;
  readonly resourceName: string;
  readonly activeSession: SessionDto | undefined;
  readonly editable: boolean;
  readonly canCollectPayment: boolean;
  readonly canCancelOrder: boolean;
  readonly activeOrders: readonly OrderDto[];
  readonly chooseOrder: (id: string) => void;
  readonly resources: readonly OperationalResourceDto[];
  readonly products: readonly CatalogItemDto[];
  readonly categories: readonly string[];
  readonly query: string;
  readonly setQuery: (q: string) => void;
  readonly category: string;
  readonly setCategory: (c: string) => void;
  readonly filteredProducts: readonly CatalogItemDto[];
  readonly loadingItems: Record<string, boolean>;
  readonly handleAddItem: (orderId: string, product: CatalogItemDto) => Promise<void>;
  readonly handleQuantityChange: (orderId: string, itemId: string, nextQty: number) => Promise<void>;
  readonly financials: OrderFinancials;
  readonly submittingCheckout: boolean;
  readonly submittingPayment: boolean;
  readonly setCreating: (c: boolean) => void;
  readonly setConfirmCheckout: (c: boolean) => void;
  readonly openPayment: () => void;
  readonly setCancelling: (c: boolean) => void;
  readonly downloadReceipt: (order: OrderDto) => void;
  readonly refreshKey: number;
}

function OrdersPosView({
  selected,
  resourceName,
  activeSession,
  editable,
  canCollectPayment,
  canCancelOrder,
  activeOrders,
  chooseOrder,
  resources,
  products,
  categories,
  query,
  setQuery,
  category,
  setCategory,
  filteredProducts,
  loadingItems,
  handleAddItem,
  handleQuantityChange,
  financials,
  submittingCheckout,
  submittingPayment,
  setCreating,
  setConfirmCheckout,
  openPayment,
  setCancelling,
  downloadReceipt,
  refreshKey,
}: Readonly<OrdersPosViewProps>) {
  return (
    <>
      <label className="active-order-picker field">
        <span>Chọn đơn để phục vụ ({activeOrders.length} đơn đang mở)</span>
        <select className="select" value={selected?.id ?? ''} onChange={(event) => chooseOrder(event.target.value)}>
          {selected && !activeOrders.some((order) => order.id === selected.id) && (
            <option value={selected.id}>
              {selected.orderNumber} · {orderLabels[selected.status]}
            </option>
          )}
          {activeOrders.map((order) => (
            <option key={order.id} value={order.id}>
              {resources.find((item) => item.id === order.resourceId)?.name ?? TAKEAWAY_LABEL} · {order.orderNumber} ·{' '}
              {orderLabels[order.status]}
            </option>
          ))}
          {!selected && <option value="">Chưa có đơn hàng</option>}
        </select>
      </label>
      <div className="active-order-strip flex items-center gap-2 overflow-x-auto pb-1">
        {activeOrders.map((order) => (
          <button
            key={order.id}
            type="button"
            onClick={() => chooseOrder(order.id)}
            className={`flex shrink-0 items-center gap-3 rounded-xl border px-4 py-3 text-sm transition-colors ${
              selected?.id === order.id
                ? 'border-teal-600 bg-teal-50 text-teal-800'
                : 'border-slate-200 bg-white text-slate-500 hover:border-teal-300'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                order.status === 'PENDING_PAYMENT' ? 'bg-amber-500' : 'bg-teal-500'
              }`}
            />
            <span className="font-semibold">
              {resources.find((item) => item.id === order.resourceId)?.name || TAKEAWAY_LABEL}
            </span>
            <span className="text-xs opacity-65">{order.orderNumber}</span>
          </button>
        ))}
        {activeOrders.length === 0 && (
          <span className="text-sm text-slate-500">Chưa có đơn đang phục vụ. Tạo đơn mới để bắt đầu.</span>
        )}
      </div>
      <div className="pos-layout">
        <section className="panel self-start">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">Thực đơn</h2>
              <p className="mt-1 text-xs text-slate-400">
                {products.filter((product) => product.isActive).length} món đang phục vụ
              </p>
            </div>
            <SearchInput value={query} onChange={setQuery} placeholder="Tìm món, đồ uống..." />
          </div>
          <div className="filters overflow-x-auto px-5 pb-4">
            <button
              type="button"
              className={`filter-button ${category === 'ALL' ? 'active' : ''}`}
              onClick={() => setCategory('ALL')}
            >
              Tất cả
            </button>
            {categories.map((item) => (
              <button
                type="button"
                key={item}
                className={`filter-button ${category === item ? 'active' : ''}`}
                onClick={() => setCategory(item)}
              >
                {item}
              </button>
            ))}
          </div>
          {!editable && selected && (
            <div className="mx-5 mb-4 rounded-lg bg-slate-50 px-3 py-2.5 text-xs text-slate-500">
              Đơn đã {getStatusActionText(selected.status)}. Tạo hoặc chọn đơn đang phục vụ để gọi món.
            </div>
          )}
          {filteredProducts.length === 0 ? (
            <EmptyState title="Không tìm thấy món" description="Thử từ khóa khác hoặc tạo món tại Danh mục." />
          ) : (
            <div className="product-grid px-5 pb-5">
              {filteredProducts.map((product, index) => {
                const { Icon, color } = getCatalogVisual(product, index);
                const quantity =
                  selected?.items
                    .filter((item) => item.catalogItemId === product.id)
                    .reduce((sum, item) => sum + item.quantity, 0) ?? 0;
                const isAdding = loadingItems[product.id];
                return (
                  <button
                    key={product.id}
                    type="button"
                    className="product-card group text-left disabled:cursor-not-allowed disabled:opacity-60"
                    disabled={!editable || isAdding}
                    onClick={() => {
                      if (selected) {
                        void handleAddItem(selected.id, product);
                      }
                    }}
                    aria-label={`Thêm ${product.name}, ${money(product.basePrice)}`}
                  >
                    <div className="product-art" style={{ backgroundColor: color }}>
                      <span className="absolute h-24 w-24 rounded-full bg-white/40" />
                      <Icon
                        size={44}
                        strokeWidth={1.15}
                        className="relative text-slate-700 transition-transform group-hover:-rotate-6 group-hover:scale-110"
                      />
                      {quantity > 0 && (
                        <span className="absolute right-3 top-3 flex h-6 min-w-6 items-center justify-center rounded-full bg-teal-700 px-1 text-[11px] font-bold text-white">
                          {quantity}
                        </span>
                      )}
                    </div>
                    <div className="p-3.5">
                      <div className="mb-1 text-[11px] font-medium uppercase tracking-wider text-slate-400">
                        {product.category}
                      </div>
                      <h3 className="min-h-10 text-sm font-semibold leading-5 text-slate-800">{product.name}</h3>
                      <div className="mt-3 flex items-center justify-between">
                        <span className="text-sm font-semibold text-teal-700">{money(product.basePrice)}</span>
                        <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-slate-100 text-slate-600 group-hover:bg-teal-700 group-hover:text-white">
                          {isAdding ? <Loader2 size={13} className="animate-spin" /> : <Plus size={14} />}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <OrdersCartPanel
          selected={selected}
          resourceName={resourceName}
          activeSession={activeSession}
          editable={editable}
          canCollectPayment={canCollectPayment}
          canCancelOrder={canCancelOrder}
          financials={financials}
          loadingItems={loadingItems}
          handleQuantityChange={handleQuantityChange}
          submittingCheckout={submittingCheckout}
          submittingPayment={submittingPayment}
          setCreating={setCreating}
          setConfirmCheckout={setConfirmCheckout}
          openPayment={openPayment}
          setCancelling={setCancelling}
          downloadReceipt={downloadReceipt}
          refreshKey={refreshKey}
        />
      </div>
    </>
  );
}

interface OrdersListViewProps {
  readonly orders: readonly OrderDto[];
  readonly status: string;
  readonly setStatus: (s: string) => void;
  readonly setOrderPage: (p: number) => void;
  readonly orderQuery: string;
  readonly setOrderQuery: (q: string) => void;
  readonly filteredOrders: readonly OrderDto[];
  readonly visibleOrders: readonly OrderDto[];
  readonly resources: readonly OperationalResourceDto[];
  readonly sessions: readonly SessionDto[];
  readonly chooseOrder: (id: string) => void;
  readonly currentPage: number;
  readonly pageCount: number;
}

function OrdersListView({
  orders,
  status,
  setStatus,
  setOrderPage,
  orderQuery,
  setOrderQuery,
  filteredOrders,
  visibleOrders,
  resources,
  sessions,
  chooseOrder,
  currentPage,
  pageCount,
}: Readonly<OrdersListViewProps>) {
  return (
    <section className="panel">
      <div className="toolbar flex-wrap">
        <div className="filters">
          <button
            type="button"
            className={`filter-button ${status === 'ALL' ? 'active' : ''}`}
            onClick={() => {
              setStatus('ALL');
              setOrderPage(1);
            }}
          >
            Tất cả ({orders.length})
          </button>
          {Object.entries(orderLabels).map(([value, label]) => (
            <button
              type="button"
              key={value}
              className={`filter-button ${status === value ? 'active' : ''}`}
              onClick={() => {
                setStatus(value);
                setOrderPage(1);
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <SearchInput
          value={orderQuery}
          onChange={(value) => {
            setOrderQuery(value);
            setOrderPage(1);
          }}
          placeholder="Tìm mã đơn, bàn/phòng..."
        />
      </div>
      {filteredOrders.length === 0 ? (
        <EmptyState title="Chưa có đơn hàng phù hợp" description="Thử thay đổi bộ lọc hoặc tạo một đơn hàng mới." />
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Đơn hàng</th>
                <th>Không gian phục vụ</th>
                <th>Thời gian</th>
                <th>Số món</th>
                <th>Tổng tiền</th>
                <th>Trạng thái</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {visibleOrders.map((order) => {
                const activeOrderSession = sessions.some(
                  (session) => session.orderId === order.id && session.status === 'ACTIVE'
                );
                return (
                  <tr key={order.id}>
                    <td>
                      <span className="cell-main">{order.orderNumber}</span>
                      <div className="cell-sub">{order.sessionId ? 'Đơn phiên giờ' : 'Đơn F&B / Mang đi'}</div>
                    </td>
                    <td>
                      <div className="cell-main">
                        {resources.find((item) => item.id === order.resourceId)?.name || TAKEAWAY_LABEL}
                      </div>
                    </td>
                    <td>
                      {shortTime(order.createdAt)}
                      <div className="cell-sub">{new Date(order.createdAt).toLocaleDateString('vi-VN')}</div>
                    </td>
                    <td>{order.items.reduce((sum, item) => sum + item.quantity, 0)}</td>
                    <td className="font-semibold">
                      {money(order.totalAmount)}
                      {activeOrderSession && <div className="cell-sub">Đang tính giờ</div>}
                    </td>
                    <td>
                      <Badge tone={orderTones[order.status]}>{orderLabels[order.status]}</Badge>
                    </td>
                    <td>
                      <button
                        type="button"
                        aria-label={`Xem đơn ${order.orderNumber}`}
                        className="icon-button"
                        onClick={() => chooseOrder(order.id)}
                      >
                        <ArrowUpRight size={17} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {filteredOrders.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-4">
          <span className="text-xs text-slate-500">
            Hiển thị {(currentPage - 1) * 12 + 1}–{Math.min(currentPage * 12, filteredOrders.length)} /{' '}
            {filteredOrders.length} đơn hàng
          </span>
          <div className="flex items-center gap-3">
            <Button
              variant="secondary"
              size="sm"
              disabled={currentPage === 1}
              onClick={() => setOrderPage(currentPage - 1)}
              aria-label="Trang đơn hàng trước"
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
              onClick={() => setOrderPage(currentPage + 1)}
              aria-label="Trang đơn hàng tiếp theo"
            >
              <ChevronRight size={15} />
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}

export function OrdersPage() {
  const { session: authSession } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const profile = useQuery({
    queryKey: ['profile', authSession?.tenantId, authSession?.username],
    queryFn: getProfile,
    enabled: !!authSession,
  });
  const roles = profile.data?.roles ?? [];
  const canOperate = roles.some((role) =>
    ['ROLE_BUSINESS_OWNER', 'ROLE_BRANCH_MANAGER', 'ROLE_CASHIER', 'ROLE_STAFF'].includes(role)
  );
  const canCollectPayment = roles.some((role) =>
    ['ROLE_BUSINESS_OWNER', 'ROLE_BRANCH_MANAGER', 'ROLE_CASHIER'].includes(role)
  );
  const canCancelOrder = roles.some((role) =>
    ['ROLE_BUSINESS_OWNER', 'ROLE_BRANCH_MANAGER'].includes(role)
  );

  const activeBranchId = authSession?.activeBranchId ?? '';
  const branchesQuery = useQuery({
    queryKey: ['branches', authSession?.tenantId],
    queryFn: getBranches,
    enabled: !!authSession && canOperate,
  });
  const branchName =
    branchesQuery.data?.find((b) => b.id === activeBranchId)?.name ??
    (activeBranchId ? `Chi nhánh (${activeBranchId.slice(0, 8)})` : 'Chi nhánh hiện tại');

  const [view, setView] = useState<OrderViewMode>('POS');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('ALL');
  const [orderQuery, setOrderQuery] = useState('');
  const [status, setStatus] = useState('ALL');
  const [orderPage, setOrderPage] = useState(1);

  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');
  const [confirmCheckout, setConfirmCheckout] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');
  const [paying, setPaying] = useState(false);
  const [paymentError, setPaymentError] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState('');

  const [tick, setTick] = useState(0);

  const [orders, setOrders] = useState<OrderDto[]>([]);
  const [resources, setResources] = useState<OperationalResourceDto[]>([]);
  const [catalogItems, setCatalogItems] = useState<CatalogItemDto[]>([]);
  const [sessions, setSessions] = useState<SessionDto[]>([]);
  const [onlineStatus, setOnlineStatus] = useState<ConnectionState>('UNKNOWN');
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [submittingCreate, setSubmittingCreate] = useState(false);
  const [submittingCheckout, setSubmittingCheckout] = useState(false);
  const [submittingPayment, setSubmittingPayment] = useState(false);
  const [submittingCancel, setSubmittingCancel] = useState(false);
  const [loadingItems, setLoadingItems] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const timer = window.setInterval(() => setTick((value) => value + 1), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const loadBranchData = useCallback(
    async (silent = false) => {
      if (!canOperate || !activeBranchId) {
        setLoading(false);
        setRefreshing(false);
        return;
      }
      if (silent && orders.length === 0) {
        setLoading(true);
      } else if (!silent) {
        setRefreshing(true);
      }
      setLoadError(null);

      try {
        const [orderList, resourceList, catalogList, sessionList] = await Promise.all([
          ordersApi.listOrders(activeBranchId),
          resourcesApi.listResources(activeBranchId),
          catalogApi.listCatalogItems(),
          sessionsApi.listSessions(activeBranchId).catch(() => []),
        ]);

        setOrders(orderList);
        setResources(resourceList);
        setCatalogItems(catalogList);
        setSessions(sessionList);
        setOnlineStatus('ONLINE');
        if (!silent) setNotice(`Đã đồng bộ ${orderList.length} đơn hàng từ máy chủ.`);
      } catch (err) {
        setOnlineStatus('OFFLINE');
        const message = err instanceof Error ? err.message : 'Không thể kết nối máy chủ';
        setLoadError(message);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [activeBranchId, canOperate, orders.length]
  );

  useEffect(() => {
    void loadBranchData(true);
  }, [activeBranchId, canOperate]);

  const upsertOrder = useCallback((updated: OrderDto) => {
    setOrders((prev) => {
      const idx = prev.findIndex((o) => o.id === updated.id);
      if (idx === -1) return [updated, ...prev];
      const next = [...prev];
      next[idx] = updated;
      return next;
    });
  }, []);

  const selected = resolveSelectedOrder(orders, searchParams.get('order'));
  const resource = resources.find((item) => item.id === selected?.resourceId);
  const resourceName = resource?.name ?? 'Đơn mang đi';
  const activeSession = sessions.find(
    (session) => session.orderId === selected?.id && session.status === 'ACTIVE'
  );
  const editable = selected?.status === 'OPEN';
  const activeOrders = useMemo(
    () => orders.filter((order) => order.status === 'OPEN' || order.status === 'PENDING_PAYMENT'),
    [orders]
  );
  const activeProducts = useMemo(() => catalogItems.filter((product) => product.isActive), [catalogItems]);
  const categories = useMemo(
    () => Array.from(new Set(activeProducts.map((product) => product.category))),
    [activeProducts]
  );
  const filteredProducts = useMemo(
    () =>
      activeProducts.filter(
        (product) =>
          (category === 'ALL' || product.category === category) &&
          product.name.toLocaleLowerCase('vi').includes(query.toLocaleLowerCase('vi'))
      ),
    [activeProducts, category, query]
  );
  const filteredOrders = useMemo(
    () =>
      orders
        .filter(
          (order) =>
            (status === 'ALL' || order.status === status) &&
            `${order.orderNumber} ${resources.find((item) => item.id === order.resourceId)?.name || TAKEAWAY_LABEL}`
              .toLocaleLowerCase('vi')
              .includes(orderQuery.toLocaleLowerCase('vi'))
        )
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [orderQuery, orders, resources, status]
  );
  const pageCount = Math.max(1, Math.ceil(filteredOrders.length / 12));
  const currentPage = Math.min(orderPage, pageCount);
  const visibleOrders = filteredOrders.slice((currentPage - 1) * 12, currentPage * 12);

  const financials = calculateOrderFinancials(selected, activeSession);

  function chooseOrder(id: string) {
    setSearchParams({ order: id });
    setView('POS');
    setPaying(false);
    setConfirmCheckout(false);
    setCancelling(false);
    setActionError(null);
  }

  function downloadReceipt(order: OrderDto) {
    const text = [
      branchName,
      'PHIẾU TẠM TÍNH ĐƠN HÀNG',
      order.orderNumber,
      `Ngày: ${new Date(order.updatedAt || order.createdAt).toLocaleString('vi-VN')}`,
      `Bàn/phòng: ${resources.find((item) => item.id === order.resourceId)?.name || TAKEAWAY_LABEL}`,
      '--------------------------------------',
      ...order.items.map((item) => `${item.itemName} x ${item.quantity}: ${money(item.totalPrice)}`),
      `Cước giờ: ${money(order.timeCharge)}`,
      `Thuế: ${money(order.taxAmount)}`,
      `TỔNG CỘNG: ${money(order.totalAmount)}`,
      `Trạng thái: ${orderLabels[order.status]}`,
      '--------------------------------------',
    ].join('\n');
    const url = URL.createObjectURL(new Blob(['\uFEFF', text], { type: 'text/plain;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `${order.orderNumber}.txt`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
  }

  async function handleCreateOrder(resId: string) {
    if (submittingCreate || !activeBranchId) return;
    setSubmittingCreate(true);
    setCreateError('');
    setActionError(null);
    try {
      const targetRes = resId ? resources.find((item) => item.id === resId) : undefined;
      let createdOrderId: string;
      let orderNumberLabel = '';

      if (targetRes && targetRes.resourceType !== 'TABLE_FNB') {
        const started = await sessionsApi.startSession({
          branchId: activeBranchId,
          resourceId: targetRes.id,
        });
        createdOrderId = started.orderId;
        orderNumberLabel = targetRes.name;
      } else {
        const created = await ordersApi.createOrder({
          branchId: activeBranchId,
          resourceId: resId || undefined,
        });
        createdOrderId = created.id;
        orderNumberLabel = created.orderNumber;
      }

      setCreating(false);
      await loadBranchData(true);
      chooseOrder(createdOrderId);
      setNotice(`Đã tạo đơn hàng ${orderNumberLabel} trên máy chủ.`);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Không thể tạo đơn hàng';
      setCreateError(message);
    } finally {
      setSubmittingCreate(false);
    }
  }

  async function handleAddItem(orderId: string, product: CatalogItemDto) {
    if (loadingItems[product.id]) return;
    setLoadingItems((prev) => ({ ...prev, [product.id]: true }));
    setActionError(null);
    try {
      const existingSamePrice = selected?.items.find(
        (item) => item.catalogItemId === product.id && Number(item.unitPrice) === Number(product.basePrice)
      );
      const updatedOrder = existingSamePrice
        ? await ordersApi.updateItemQuantity(orderId, existingSamePrice.id, existingSamePrice.quantity + 1)
        : await ordersApi.addItemToOrder(orderId, { catalogItemId: product.id, quantity: 1 });
      upsertOrder(updatedOrder);
      setOnlineStatus('ONLINE');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Không thể thêm món';
      setActionError(`Lỗi thêm món: ${message}`);
    } finally {
      setLoadingItems((prev) => ({ ...prev, [product.id]: false }));
    }
  }

  async function handleQuantityChange(orderId: string, itemId: string, nextQty: number) {
    const key = `${orderId}-${itemId}`;
    if (loadingItems[key]) return;
    setLoadingItems((prev) => ({ ...prev, [key]: true }));
    setActionError(null);
    try {
      const updatedOrder =
        nextQty <= 0
          ? await ordersApi.removeItemFromOrder(orderId, itemId)
          : await ordersApi.updateItemQuantity(orderId, itemId, nextQty);
      upsertOrder(updatedOrder);
      setOnlineStatus('ONLINE');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Không thể cập nhật số lượng';
      setActionError(`Lỗi cập nhật món: ${message}`);
    } finally {
      setLoadingItems((prev) => ({ ...prev, [key]: false }));
    }
  }

  async function handleCheckout(orderId: string) {
    if (submittingCheckout) return;
    setSubmittingCheckout(true);
    setCheckoutError('');
    try {
      if (activeSession) {
        await sessionsApi.endSession(activeSession.id);
      } else {
        await ordersApi.checkoutOrder(orderId);
      }
      setConfirmCheckout(false);
      await loadBranchData(true);
      if (canCollectPayment) {
        setPaying(true);
      } else {
        setNotice('Đã chốt đơn sang trạng thái Chờ thanh toán.');
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Không thể chốt đơn hàng';
      setCheckoutError(message);
    } finally {
      setSubmittingCheckout(false);
    }
  }

  async function handlePaymentConfirm(orderId: string, method: PaymentMethod) {
    if (submittingPayment || !canCollectPayment) return;
    setSubmittingPayment(true);
    setPaymentError('');
    try {
      const idempotencyKey = `pay-${orderId}-${Date.now()}`;
      const paymentRes = await ordersApi.recordPayment(
        orderId,
        {
          paymentMethod: method,
          amountPaid: financials.total,
        },
        idempotencyKey
      );
      setPaying(false);
      await loadBranchData(true);
      setNotice(`Thanh toán thành công (Mã GD: ${paymentRes.transactionReference || paymentRes.paymentId}).`);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Không thể ghi nhận thanh toán';
      setPaymentError(message);
    } finally {
      setSubmittingPayment(false);
    }
  }

  async function handleCancelOrder(orderId: string, reason: string) {
    if (submittingCancel || !canCancelOrder) return;
    setSubmittingCancel(true);
    setCancelError('');
    try {
      if (selected?.sessionId) {
        await sessionsApi.cancelSession(selected.sessionId);
      } else {
        await ordersApi.cancelOrder(orderId, reason);
      }
      setCancelling(false);
      await loadBranchData(true);
      setNotice('Đã hủy đơn hàng trên máy chủ.');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Không thể hủy đơn hàng';
      setCancelError(message);
    } finally {
      setSubmittingCancel(false);
    }
  }

  function renderMainContent() {
    if (loading && orders.length === 0) {
      return (
        <output className="panel block p-8 text-center text-sm text-slate-500">
          Đang tải danh sách đơn hàng và thực đơn…
        </output>
      );
    }
    if (view === 'LIST') {
      return (
        <OrdersListView
          orders={orders}
          status={status}
          setStatus={setStatus}
          setOrderPage={setOrderPage}
          orderQuery={orderQuery}
          setOrderQuery={setOrderQuery}
          filteredOrders={filteredOrders}
          visibleOrders={visibleOrders}
          resources={resources}
          sessions={sessions}
          chooseOrder={chooseOrder}
          currentPage={currentPage}
          pageCount={pageCount}
        />
      );
    }
    return (
      <OrdersPosView
        selected={selected}
        resourceName={resourceName}
        activeSession={activeSession}
        editable={editable}
        canCollectPayment={canCollectPayment}
        canCancelOrder={canCancelOrder}
        activeOrders={activeOrders}
        chooseOrder={chooseOrder}
        resources={resources}
        products={catalogItems}
        categories={categories}
        query={query}
        setQuery={setQuery}
        category={category}
        setCategory={setCategory}
        filteredProducts={filteredProducts}
        loadingItems={loadingItems}
        handleAddItem={handleAddItem}
        handleQuantityChange={handleQuantityChange}
        financials={financials}
        submittingCheckout={submittingCheckout}
        submittingPayment={submittingPayment}
        setCreating={(open) => {
          setCreateError('');
          setCreating(open);
        }}
        setConfirmCheckout={(open) => {
          setCheckoutError('');
          setConfirmCheckout(open);
        }}
        openPayment={() => {
          setPaymentError('');
          setPaying(true);
        }}
        setCancelling={(open) => {
          setCancelError('');
          setCancelling(open);
        }}
        downloadReceipt={downloadReceipt}
        refreshKey={tick}
      />
    );
  }

  return (
    <div className="stack">
      <PageHeader
        eyebrow="BÁN HÀNG & THANH TOÁN"
        title="Đơn hàng"
        description="Gọi món nhanh, phục vụ liền mạch, đồng bộ số liệu chính xác từ máy chủ."
        actions={
          canOperate && activeBranchId ? (
            <>
              <div className="tabs rounded-xl border border-slate-200 bg-white p-1">
                <button type="button" className={`tab ${view === 'POS' ? 'active' : ''}`} onClick={() => setView('POS')}>
                  <LayoutGrid size={15} /> Bán hàng
                </button>
                <button type="button" className={`tab ${view === 'LIST' ? 'active' : ''}`} onClick={() => setView('LIST')}>
                  <List size={16} /> Danh sách
                </button>
              </div>
              <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-500">
                {renderOnlineStatus(onlineStatus)}
              </div>
              <Button
                variant="secondary"
                onClick={() => {
                  void loadBranchData();
                }}
                disabled={refreshing}
                title="Làm mới dữ liệu từ máy chủ backend"
                aria-label="Làm mới dữ liệu từ máy chủ"
              >
                <RefreshCw size={15} className={refreshing ? 'animate-spin' : ''} />{' '}
                {refreshing ? 'Đang tải...' : 'Làm mới'}
              </Button>
              <Button
                onClick={() => {
                  setCreateError('');
                  setCreating(true);
                }}
              >
                <Plus size={17} /> Tạo đơn
              </Button>
            </>
          ) : undefined
        }
      />

      {profile.isPending && <output className="panel block p-6">Đang kiểm tra quyền truy cập…</output>}
      {profile.isError && (
        <div role="alert" className="panel flex items-center justify-between gap-3 p-6">
          <span>Không thể kiểm tra quyền: {profile.error.message}</span>
          <Button variant="secondary" onClick={() => void profile.refetch()}>
            Thử lại
          </Button>
        </div>
      )}
      {profile.isSuccess && !canOperate && (
        <p className="panel p-6">Tài khoản không có quyền bán hàng hoặc xử lý đơn hàng tại chi nhánh.</p>
      )}
      {canOperate && !activeBranchId && (
        <p className="panel p-6">Tài khoản chưa được cấp quyền cho chi nhánh nào.</p>
      )}

      {notice && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800">
          <span>{notice}</span>
          <button type="button" className="font-medium underline" onClick={() => setNotice(null)}>
            Đóng
          </button>
        </div>
      )}

      {actionError && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
          <span className="inline-flex items-center gap-2">
            <AlertCircle size={15} /> {actionError}
          </span>
          <button type="button" className="font-medium underline" onClick={() => setActionError(null)}>
            Đóng
          </button>
        </div>
      )}

      {canOperate && activeBranchId && loadError && (
        <div role="alert" className="panel flex items-center justify-between gap-3 border-rose-200 bg-rose-50/70 p-4 text-xs text-rose-700">
          <span>Không thể đồng bộ đơn hàng từ máy chủ: {loadError}</span>
          <Button variant="secondary" size="sm" onClick={() => void loadBranchData()}>
            Thử lại
          </Button>
        </div>
      )}

      {canOperate && activeBranchId && renderMainContent()}

      <CreateOrderModal
        isOpen={creating}
        submitting={submittingCreate}
        error={createError}
        resources={resources}
        onClose={() => setCreating(false)}
        onSubmit={handleCreateOrder}
      />

      {selected && (
        <ConfirmCheckoutModal
          isOpen={confirmCheckout}
          selected={selected}
          resourceName={resourceName}
          total={financials.total}
          hasActiveSession={Boolean(activeSession)}
          submitting={submittingCheckout}
          error={checkoutError}
          onClose={() => setConfirmCheckout(false)}
          onConfirm={handleCheckout}
        />
      )}

      {canCollectPayment && selected?.status === 'PENDING_PAYMENT' && (
        <PaymentModal
          isOpen={paying}
          selected={selected}
          resourceName={resourceName}
          total={financials.total}
          submitting={submittingPayment}
          error={paymentError}
          onClose={() => setPaying(false)}
          onConfirm={handlePaymentConfirm}
        />
      )}

      {canCancelOrder && selected && (
        <CancelOrderModal
          isOpen={cancelling}
          selected={selected}
          submitting={submittingCancel}
          error={cancelError}
          onClose={() => setCancelling(false)}
          onConfirm={handleCancelOrder}
        />
      )}
    </div>
  );
}
