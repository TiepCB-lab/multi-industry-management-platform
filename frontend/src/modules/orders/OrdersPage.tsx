import { useEffect, useState, type SyntheticEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ArrowUpRight,
  Banknote,
  CakeSlice,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Coffee,
  CreditCard,
  Croissant,
  CupSoda,
  Download,
  GlassWater,
  LayoutGrid,
  List,
  Loader2,
  Minus,
  Plus,
  ReceiptText,
  RefreshCw,
  Sandwich,
  ShoppingBag,
  Trash2,
  Utensils,
  Wallet,
  Wifi,
  WifiOff,
  X,
  type LucideIcon,
} from 'lucide-react';
import { Badge, Button, EmptyState, Modal, PageHeader, SearchInput } from '@/shared/components/ui';
import {
  duration,
  money,
  orderTotal,
  sessionCharge,
  shortTime,
  useWorkspace,
  type Order,
  type PaymentMethod,
  type Product,
  type Resource,
  type Session,
} from '@/shared/store/workspace';
import * as ordersApi from './ordersApi';
import type { OrderStatus } from './ordersApi';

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

const productIcons: Record<string, LucideIcon> = {
  Coffee,
  CupSoda,
  GlassWater,
  Utensils,
  Sandwich,
  CakeSlice,
  Croissant,
};

const paymentMethodIcons: Record<PaymentMethod, LucideIcon> = {
  CASH: Banknote,
  CARD: CreditCard,
  TRANSFER: Wallet,
};

function renderOnlineStatus(status: 'ONLINE' | 'OFFLINE' | 'UNKNOWN') {
  if (status === 'ONLINE') {
    return (
      <span className="flex items-center gap-1.5 font-medium text-emerald-600">
        <Wifi size={14} /> Backend Online
      </span>
    );
  }
  if (status === 'OFFLINE') {
    return (
      <span className="flex items-center gap-1.5 text-slate-400">
        <WifiOff size={14} /> Chế độ Offline
      </span>
    );
  }
  return (
    <span className="flex items-center gap-1.5 text-slate-400">
      <Wifi size={14} /> Đang dò kết nối
    </span>
  );
}

function resolveSelectedOrder(orders: readonly Order[], requestedId: string | null): Order | undefined {
  if (requestedId) {
    const match = orders.find((order) => order.id === requestedId);
    if (match) return match;
  }
  const active = orders.find((order) => order.status === 'OPEN' || order.status === 'PENDING_PAYMENT');
  if (active) return active;
  return orders[0];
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
  readonly total: number;
  readonly itemCount: number;
}

function calculateOrderFinancials(
  selected: Order | undefined,
  serverOrder: ordersApi.OrderDto | undefined,
  activeSession: Session | undefined
): OrderFinancials {
  if (!selected) {
    return { itemSubtotal: 0, timeCharge: 0, tax: 0, total: 0, itemCount: 0 };
  }

  const itemSubtotal =
    serverOrder?.subtotal ?? selected.items.reduce((sum, item) => sum + item.price * item.quantity, 0);

  let timeCharge = 0;
  if (serverOrder?.timeCharge !== undefined) {
    timeCharge = serverOrder.timeCharge;
  } else if (activeSession) {
    timeCharge = sessionCharge(activeSession);
  } else {
    timeCharge = selected.timeCharge ?? 0;
  }

  const tax =
    serverOrder?.taxAmount ?? Math.round(((itemSubtotal + timeCharge) * (selected.taxRate ?? 0)) / 100);
  const total = serverOrder?.totalAmount ?? itemSubtotal + timeCharge + tax;
  const itemCount = selected.items.reduce((count, item) => count + item.quantity, 0);

  return { itemSubtotal, timeCharge, tax, total, itemCount };
}

interface CreateOrderModalProps {
  readonly isOpen: boolean;
  readonly submitting: boolean;
  readonly resources: readonly Resource[];
  readonly onClose: () => void;
  readonly onSubmit: (resourceId: string, customer: string) => Promise<void>;
}

function CreateOrderModal({
  isOpen,
  submitting,
  resources,
  onClose,
  onSubmit,
}: Readonly<CreateOrderModalProps>) {
  const [resourceId, setResourceId] = useState('');
  const [customer, setCustomer] = useState('');

  if (!isOpen) return null;

  const selectedRes = resourceId ? resources.find((item) => item.id === resourceId) : undefined;
  const isTimeBilled = selectedRes?.type ? selectedRes.type !== 'TABLE' : false;

  const handleSubmit = (event: SyntheticEvent) => {
    event.preventDefault();
    void onSubmit(resourceId, customer);
  };

  return (
    <Modal
      title="Tạo đơn hàng"
      description="Chọn hình thức phục vụ cho đơn hàng mới."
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
                  {item.name} · {item.zone}
                  {item.type !== 'TABLE' ? ` · ${money(item.hourlyRate)}/giờ` : ''}
                </option>
              ))}
          </select>
        </label>
        <label className="field">
          <span className="label">
            Tên khách hàng <span className="font-normal text-slate-400">(không bắt buộc)</span>
          </span>
          <input
            disabled={submitting}
            className="input"
            value={customer}
            onChange={(event) => setCustomer(event.target.value)}
            placeholder="Khách lẻ"
            maxLength={100}
          />
        </label>
        {isTimeBilled && (
          <p className="rounded-lg bg-amber-50 p-3 text-xs leading-relaxed text-amber-700">
            Phiên tính giờ sẽ bắt đầu ngay khi tạo đơn cho bàn bi-a hoặc phòng karaoke này.
          </p>
        )}
        <Button type="submit" className="w-full" disabled={submitting}>
          {submitting ? (
            <span className="flex items-center justify-center gap-2">
              <Loader2 size={16} className="animate-spin" /> Đang tạo đơn...
            </span>
          ) : (
            <span className="flex items-center justify-center gap-2">
              <Plus size={16} /> Tạo đơn & gọi món
            </span>
          )}
        </Button>
      </form>
    </Modal>
  );
}

interface ConfirmCheckoutModalProps {
  readonly isOpen: boolean;
  readonly selected: Order;
  readonly resourceName: string;
  readonly total: number;
  readonly hasActiveSession: boolean;
  readonly submitting: boolean;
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
  onClose,
  onConfirm,
}: Readonly<ConfirmCheckoutModalProps>) {
  if (!isOpen) return null;

  return (
    <Modal
      title={hasActiveSession ? 'Chốt phiên & đơn hàng' : 'Chốt đơn hàng'}
      description="Kiểm tra lần cuối trước khi chuyển sang thanh toán."
      onClose={() => {
        if (!submitting) onClose();
      }}
    >
      <div className="stack">
        <div className="rounded-xl bg-slate-50 p-5">
          <div className="flex justify-between text-sm">
            <span>{selected.code}</span>
            <span>{resourceName}</span>
          </div>
          <div className="mt-5 flex justify-between">
            <span className="muted">Tổng tạm tính</span>
            <strong className="text-xl text-teal-700">{money(total)}</strong>
          </div>
        </div>
        <p className="text-sm leading-relaxed text-slate-500">
          Sau khi chốt, đơn không thể thêm hoặc sửa món.
          {hasActiveSession &&
            ' Đồng hồ của phiên sẽ dừng và cước giờ được tính tại thời điểm xác nhận.'}{' '}
          Bàn / phòng được trả trống khi thanh toán thành công.
        </p>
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
  readonly selected: Order;
  readonly resourceName: string;
  readonly total: number;
  readonly submitting: boolean;
  readonly onClose: () => void;
  readonly onConfirm: (orderId: string, method: PaymentMethod) => Promise<void>;
}

function PaymentModal({
  isOpen,
  selected,
  resourceName,
  total,
  submitting,
  onClose,
  onConfirm,
}: Readonly<PaymentModalProps>) {
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('CASH');
  const [cashReceived, setCashReceived] = useState(String(total));

  if (!isOpen) return null;

  const cashAmount = Number(cashReceived);
  const isCashInsufficient = Number.isFinite(cashAmount) && cashAmount < total;
  const isPaymentDisabled =
    submitting || (paymentMethod === 'CASH' && (!Number.isFinite(cashAmount) || cashAmount < total));

  return (
    <Modal
      title="Thanh toán đơn hàng"
      description={`${selected.code} · ${resourceName}`}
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
            {isCashInsufficient && (
              <p className="text-xs text-amber-700">Số tiền khách đưa chưa đủ thanh toán.</p>
            )}
          </>
        )}
        <p className="rounded-lg border border-amber-100 bg-amber-50 p-3 text-xs leading-relaxed text-amber-800">
          Đây là thanh toán mô phỏng kết nối API Backend kèm khóa chống trùng lặp Idempotency-Key.
        </p>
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
  readonly selected: Order;
  readonly submitting: boolean;
  readonly onClose: () => void;
  readonly onConfirm: (orderId: string, reason: string) => Promise<void>;
}

function CancelOrderModal({
  isOpen,
  selected,
  submitting,
  onClose,
  onConfirm,
}: Readonly<CancelOrderModalProps>) {
  const [cancelReason, setCancelReason] = useState('');

  if (!isOpen) return null;

  const handleSubmit = (event: SyntheticEvent) => {
    event.preventDefault();
    void onConfirm(selected.id, cancelReason);
  };

  return (
    <Modal
      title="Hủy đơn hàng"
      description="Thao tác hủy đơn qua API với lý do cụ thể."
      onClose={() => {
        if (!submitting) onClose();
      }}
    >
      <form className="stack" onSubmit={handleSubmit}>
        <p className="text-sm leading-relaxed text-slate-500">
          Hủy đơn {selected.code} sẽ dừng phiên đang chạy và trả bàn / phòng về trạng thái sẵn sàng. Lý
          do hủy được ghi nhận vào lịch sử kiểm toán.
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

interface OrdersCartPanelProps {
  readonly selected: Order | undefined;
  readonly resourceName: string;
  readonly activeSession: Session | undefined;
  readonly editable: boolean;
  readonly financials: OrderFinancials;
  readonly serverOrder: ordersApi.OrderDto | undefined;
  readonly loadingItems: Record<string, boolean>;
  readonly handleQuantityChange: (orderId: string, productId: string, nextQty: number) => Promise<void>;
  readonly submittingCheckout: boolean;
  readonly submittingPayment: boolean;
  readonly setCreating: (c: boolean) => void;
  readonly setConfirmCheckout: (c: boolean) => void;
  readonly openPayment: () => void;
  readonly setCancelling: (c: boolean) => void;
  readonly downloadReceipt: (order: Order) => void;
  readonly refreshKey: number;
}

function OrdersCartPanel({
  selected,
  resourceName,
  activeSession,
  editable,
  financials,
  serverOrder,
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

  const { itemSubtotal, timeCharge, tax, total, itemCount } = financials;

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
          <span className="font-semibold text-slate-600">{selected.code}</span>
          <span className="text-slate-400">{shortTime(selected.createdAt)}</span>
        </div>
        <div className="mt-1.5 text-xs text-slate-500">
          {selected.customer || 'Khách lẻ'} · {itemCount} món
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
          <span className="font-mono font-semibold">{duration(activeSession.startedAt)}</span>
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
            const itemBusy = loadingItems[`${selected.id}-${item.productId}`];
            return (
              <div key={item.productId} className="cart-item">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-medium text-slate-700">{item.name}</h3>
                    <span className="text-xs text-slate-400">{money(item.price)} / món</span>
                  </div>
                  <strong className="whitespace-nowrap text-sm font-semibold">
                    {money(item.price * item.quantity)}
                  </strong>
                </div>
                <div className="mt-2.5 flex items-center justify-between">
                  {editable ? (
                    <div className="qty-control">
                      <button
                        disabled={itemBusy}
                        aria-label={`Giảm ${item.name}`}
                        onClick={() => {
                          void handleQuantityChange(selected.id, item.productId, item.quantity - 1);
                        }}
                      >
                        <Minus size={12} />
                      </button>
                      <span>{item.quantity}</span>
                      <button
                        disabled={itemBusy}
                        aria-label={`Tăng ${item.name}`}
                        onClick={() => {
                          void handleQuantityChange(selected.id, item.productId, item.quantity + 1);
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
                      disabled={itemBusy}
                      className="text-slate-300 hover:text-red-500 disabled:opacity-50"
                      aria-label={`Xóa ${item.name}`}
                      onClick={() => {
                        void handleQuantityChange(selected.id, item.productId, 0);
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
        {(selected.taxRate ?? 0) > 0 && (
          <div className="summary-line">
            <span>Thuế ({selected.taxRate}%)</span>
            <span>{money(tax)}</span>
          </div>
        )}
        <div className="my-4 flex items-center justify-between border-t border-slate-100 pt-4">
          <div>
            <span className="text-sm font-semibold">
              {activeSession ? 'Tạm tính' : 'Tổng thanh toán'}
            </span>
            {serverOrder ? (
              <div className="mt-0.5 flex items-center gap-1 text-[11px] font-medium text-emerald-600">
                <CheckCircle2 size={12} /> Số liệu từ máy chủ
              </div>
            ) : (
              <div className="mt-0.5 text-[11px] text-slate-400">Tạm tính cục bộ</div>
            )}
          </div>
          <strong className="text-2xl tracking-tight text-teal-700">{money(total)}</strong>
        </div>

        {selected.status === 'OPEN' && (
          <Button
            className="w-full"
            disabled={total <= 0 || submittingCheckout}
            onClick={() => setConfirmCheckout(true)}
          >
            <ReceiptText size={17} />{' '}
            {activeSession ? 'Chốt phiên & thanh toán' : 'Chốt đơn & thanh toán'}
          </Button>
        )}
        {selected.status === 'PENDING_PAYMENT' && (
          <Button className="w-full" onClick={openPayment} disabled={submittingPayment}>
            <Wallet size={17} /> Thanh toán {money(orderTotal(selected))}
          </Button>
        )}
        {selected.status === 'COMPLETED' && (
          <div className="mb-3 flex items-center justify-center gap-2 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">
            <CheckCheck size={18} /> Đã thanh toán ·{' '}
            {selected.paymentMethod ? paymentLabels[selected.paymentMethod] : 'Giao dịch mẫu'}
          </div>
        )}
        {selected.status === 'CANCELLED' && (
          <div className="mb-3 rounded-xl bg-red-50 p-3 text-sm text-red-600">
            Đơn đã hủy{selected.cancelReason ? `: ${selected.cancelReason}` : ''}
          </div>
        )}
        <div className="mt-3 flex justify-between gap-2">
          {(selected.status === 'OPEN' || selected.status === 'PENDING_PAYMENT') && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setCancelling(true);
              }}
            >
              <X size={14} /> Hủy đơn
            </Button>
          )}
          {!activeSession && selected.status !== 'CANCELLED' && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => downloadReceipt(selected)}
            >
              <Download size={14} /> Tải phiếu mẫu
            </Button>
          )}
        </div>
      </div>
    </aside>
  );
}

interface OrdersPosViewProps {
  readonly selected: Order | undefined;
  readonly resourceName: string;
  readonly activeSession: Session | undefined;
  readonly editable: boolean;
  readonly activeOrders: readonly Order[];
  readonly chooseOrder: (id: string) => void;
  readonly resources: readonly Resource[];
  readonly products: readonly Product[];
  readonly categories: readonly string[];
  readonly query: string;
  readonly setQuery: (q: string) => void;
  readonly category: string;
  readonly setCategory: (c: string) => void;
  readonly filteredProducts: readonly Product[];
  readonly loadingItems: Record<string, boolean>;
  readonly handleAddItem: (orderId: string, productId: string) => Promise<void>;
  readonly handleQuantityChange: (orderId: string, productId: string, nextQty: number) => Promise<void>;
  readonly financials: OrderFinancials;
  readonly serverOrder: ordersApi.OrderDto | undefined;
  readonly submittingCheckout: boolean;
  readonly submittingPayment: boolean;
  readonly setCreating: (c: boolean) => void;
  readonly setConfirmCheckout: (c: boolean) => void;
  readonly openPayment: () => void;
  readonly setCancelling: (c: boolean) => void;
  readonly downloadReceipt: (order: Order) => void;
  readonly refreshKey: number;
}

function OrdersPosView({
  selected,
  resourceName,
  activeSession,
  editable,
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
  serverOrder,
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
        <select
          className="select"
          value={selected?.id ?? ''}
          onChange={(event) => chooseOrder(event.target.value)}
        >
          {selected && !activeOrders.some((order) => order.id === selected.id) && (
            <option value={selected.id}>
              {selected.code} · {orderLabels[selected.status]}
            </option>
          )}
          {activeOrders.map((order) => (
            <option key={order.id} value={order.id}>
              {resources.find((item) => item.id === order.resourceId)?.name ?? 'Mang đi'} · {order.code} ·{' '}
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
              {resources.find((item) => item.id === order.resourceId)?.name || 'Mang đi'}
            </span>
            <span className="text-xs opacity-65">{order.code}</span>
          </button>
        ))}
        {activeOrders.length === 0 && (
          <span className="text-sm text-slate-500">
            Chưa có đơn đang phục vụ. Tạo đơn mới để bắt đầu.
          </span>
        )}
      </div>
      <div className="pos-layout">
        <section className="panel self-start">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">Thực đơn</h2>
              <p className="mt-1 text-xs text-slate-400">
                {products.filter((product) => product.active).length} món đang phục vụ
              </p>
            </div>
            <SearchInput value={query} onChange={setQuery} placeholder="Tìm món, đồ uống..." />
          </div>
          <div className="filters overflow-x-auto px-5 pb-4">
            <button
              className={`filter-button ${category === 'ALL' ? 'active' : ''}`}
              onClick={() => setCategory('ALL')}
            >
              Tất cả
            </button>
            {categories.map((item) => (
              <button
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
              Đơn đã {getStatusActionText(selected.status)}. Tạo hoặc chọn đơn đang phục vụ để gọi
              món.
            </div>
          )}
          {filteredProducts.length === 0 ? (
            <EmptyState
              title="Không tìm thấy món"
              description="Thử một từ khóa khác hoặc chọn danh mục khác."
            />
          ) : (
            <div className="product-grid px-5 pb-5">
              {filteredProducts.map((product) => {
                const Icon = productIcons[product.icon] || Coffee;
                const quantity =
                  selected?.items.find((item) => item.productId === product.id)?.quantity ?? 0;
                const isAdding = loadingItems[product.id];
                return (
                  <button
                    key={product.id}
                    className="product-card group text-left disabled:cursor-not-allowed disabled:opacity-60"
                    disabled={!editable || isAdding}
                    onClick={() => {
                      if (selected) {
                        void handleAddItem(selected.id, product.id);
                      }
                    }}
                    aria-label={`Thêm ${product.name}, ${money(product.price)}`}
                  >
                    <div className="product-art" style={{ backgroundColor: product.color }}>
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
                      <h3 className="min-h-10 text-sm font-semibold leading-5 text-slate-800">
                        {product.name}
                      </h3>
                      <div className="mt-3 flex items-center justify-between">
                        <span className="text-sm font-semibold text-teal-700">
                          {money(product.price)}
                        </span>
                        <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-slate-100 text-slate-600 group-hover:bg-teal-700 group-hover:text-white">
                          {isAdding ? (
                            <Loader2 size={13} className="animate-spin" />
                          ) : (
                            <Plus size={14} />
                          )}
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
          financials={financials}
          serverOrder={serverOrder}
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
  readonly orders: readonly Order[];
  readonly status: string;
  readonly setStatus: (s: string) => void;
  readonly orderPage: number;
  readonly setOrderPage: (p: number) => void;
  readonly orderQuery: string;
  readonly setOrderQuery: (q: string) => void;
  readonly filteredOrders: readonly Order[];
  readonly visibleOrders: readonly Order[];
  readonly resources: readonly Resource[];
  readonly sessions: readonly Session[];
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
          placeholder="Tìm mã đơn, khách, bàn..."
        />
      </div>
      {filteredOrders.length === 0 ? (
        <EmptyState
          title="Chưa có đơn hàng phù hợp"
          description="Thử thay đổi bộ lọc hoặc tạo một đơn hàng mới."
        />
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Đơn hàng</th>
                <th>Khách hàng / Không gian</th>
                <th>Thời gian</th>
                <th>Số món</th>
                <th>Tổng tiền</th>
                <th>Trạng thái</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {visibleOrders.map((order) => (
                <tr key={order.id}>
                  <td>
                    <span className="cell-main">{order.code}</span>
                    <div className="cell-sub">
                      {order.paymentMethod ? paymentLabels[order.paymentMethod] : 'Chưa thanh toán'}
                    </div>
                  </td>
                  <td>
                    <div className="cell-main">{order.customer}</div>
                    <div className="cell-sub">
                      {resources.find((item) => item.id === order.resourceId)?.name || 'Mang đi'}
                    </div>
                  </td>
                  <td>
                    {shortTime(order.createdAt)}
                    <div className="cell-sub">
                      {new Date(order.createdAt).toLocaleDateString('vi-VN')}
                    </div>
                  </td>
                  <td>{order.items.reduce((sum, item) => sum + item.quantity, 0)}</td>
                  <td className="font-semibold">
                    {money(orderTotal(order))}
                    {sessions.some(
                      (session) => session.orderId === order.id && session.status === 'ACTIVE'
                    ) && <div className="cell-sub">Chưa chốt cước giờ</div>}
                  </td>
                  <td>
                    <Badge tone={orderTones[order.status]}>{orderLabels[order.status]}</Badge>
                  </td>
                  <td>
                    <button
                      aria-label={`Xem đơn ${order.code}`}
                      className="icon-button"
                      onClick={() => chooseOrder(order.id)}
                    >
                      <ArrowUpRight size={17} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {filteredOrders.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-4">
          <span className="text-xs text-slate-500">
            Hiển thị {(currentPage - 1) * 12 + 1}–
            {Math.min(currentPage * 12, filteredOrders.length)} / {filteredOrders.length} đơn hàng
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
  const { branch, resources, orders, products, sessions, actions, notify } = useWorkspace();
  const [searchParams, setSearchParams] = useSearchParams();
  const [view, setView] = useState<'POS' | 'LIST'>('POS');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('ALL');
  const [orderQuery, setOrderQuery] = useState('');
  const [status, setStatus] = useState('ALL');
  const [orderPage, setOrderPage] = useState(1);

  // Modal display states
  const [creating, setCreating] = useState(false);
  const [confirmCheckout, setConfirmCheckout] = useState(false);
  const [paying, setPaying] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  // Tick timer used to refresh the activeSession timer every 30s
  const [tick, setTick] = useState(0);

  // Trạng thái kết nối và đồng bộ với máy chủ Backend
  const [serverOrders, setServerOrders] = useState<Record<string, ordersApi.OrderDto>>({});
  const [onlineStatus, setOnlineStatus] = useState<'ONLINE' | 'OFFLINE' | 'UNKNOWN'>('UNKNOWN');
  const [refreshing, setRefreshing] = useState(false);
  const [submittingCreate, setSubmittingCreate] = useState(false);
  const [submittingCheckout, setSubmittingCheckout] = useState(false);
  const [submittingPayment, setSubmittingPayment] = useState(false);
  const [submittingCancel, setSubmittingCancel] = useState(false);
  const [loadingItems, setLoadingItems] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const timer = window.setInterval(() => setTick((value) => value + 1), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  // Tự động kiểm tra kết nối và làm mới đơn hàng từ máy chủ khi đổi chi nhánh
  useEffect(() => {
    let active = true;
    ordersApi
      .listOrders(branch.id)
      .then((serverList) => {
        if (!active) return;
        const map: Record<string, ordersApi.OrderDto> = {};
        serverList.forEach((ord) => {
          map[ord.id] = ord;
        });
        setServerOrders((prev) => ({ ...prev, ...map }));
        setOnlineStatus('ONLINE');
      })
      .catch(() => {
        if (!active) return;
        setOnlineStatus('OFFLINE');
      });
    return () => {
      active = false;
    };
  }, [branch.id]);

  const selected = resolveSelectedOrder(orders, searchParams.get('order'));
  const resource = resources.find((item) => item.id === selected?.resourceId);
  const resourceName = resource?.name ?? 'Đơn mang đi';
  const activeSession = sessions.find(
    (session) => session.orderId === selected?.id && session.status === 'ACTIVE'
  );
  const editable = selected?.status === 'OPEN';
  const activeOrders = orders.filter(
    (order) => order.status === 'OPEN' || order.status === 'PENDING_PAYMENT'
  );
  const categories = Array.from(
    new Set(products.filter((product) => product.active).map((product) => product.category))
  );
  const filteredProducts = products.filter(
    (product) =>
      product.active &&
      (category === 'ALL' || product.category === category) &&
      product.name.toLocaleLowerCase('vi').includes(query.toLocaleLowerCase('vi'))
  );
  const filteredOrders = orders
    .filter(
      (order) =>
        (status === 'ALL' || order.status === status) &&
        `${order.code} ${order.customer} ${resources.find((item) => item.id === order.resourceId)?.name || 'Mang đi'}`
          .toLocaleLowerCase('vi')
          .includes(orderQuery.toLocaleLowerCase('vi'))
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const pageCount = Math.max(1, Math.ceil(filteredOrders.length / 12));
  const currentPage = Math.min(orderPage, pageCount);
  const visibleOrders = filteredOrders.slice((currentPage - 1) * 12, currentPage * 12);

  // Hiển thị tổng tiền từ máy chủ nếu đã có phản hồi authoritative từ Backend
  const serverOrder = selected ? serverOrders[selected.id] : undefined;
  const financials = calculateOrderFinancials(selected, serverOrder, activeSession);

  function chooseOrder(id: string) {
    setSearchParams({ order: id });
    setView('POS');
    setPaying(false);
    setConfirmCheckout(false);
    setCancelling(false);
  }

  function openPayment() {
    setPaying(true);
  }

  function downloadReceipt(order: Order) {
    const subtotal = order.items.reduce((sum, item) => sum + item.price * item.quantity, 0);
    const receiptTax = Math.round(((subtotal + order.timeCharge) * (order.taxRate ?? 0)) / 100);
    const text = [
      branch.name,
      'PHIẾU THANH TOÁN MẪU — KHÔNG PHẢI HÓA ĐƠN THUẾ',
      order.code,
      `Ngày: ${new Date(order.paidAt || order.createdAt).toLocaleString('vi-VN')}`,
      `Khách hàng: ${order.customer}`,
      `Bàn/phòng: ${resources.find((item) => item.id === order.resourceId)?.name || 'Mang đi'}`,
      '--------------------------------------',
      ...order.items.map((item) => `${item.name} x ${item.quantity}: ${money(item.price * item.quantity)}`),
      `Cước giờ: ${money(order.timeCharge)}`,
      `Thuế (${order.taxRate ?? 0}%): ${money(receiptTax)}`,
      `TỔNG CỘNG: ${money(orderTotal(order))}`,
      `Trạng thái: ${orderLabels[order.status]}`,
      order.paymentMethod ? `Phương thức: ${paymentLabels[order.paymentMethod]}` : '',
      '--------------------------------------',
      'Dữ liệu mô phỏng phục vụ trải nghiệm giao diện.',
    ].join('\n');
    const url = URL.createObjectURL(new Blob(['\uFEFF', text], { type: 'text/plain;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `${order.code}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function handleRefreshOrders() {
    setRefreshing(true);
    try {
      const serverList = await ordersApi.listOrders(branch.id);
      const map: Record<string, ordersApi.OrderDto> = {};
      serverList.forEach((ord) => {
        map[ord.id] = ord;
      });
      setServerOrders((prev) => ({ ...prev, ...map }));
      setOnlineStatus('ONLINE');
      notify(`Đã làm mới ${serverList.length} đơn hàng từ máy chủ`);
    } catch (error) {
      setOnlineStatus('OFFLINE');
      const message = error instanceof Error ? error.message : 'Không thể kết nối máy chủ';
      notify(`Không thể kết nối máy chủ: ${message}. Tiếp tục với dữ liệu cục bộ.`);
    } finally {
      setRefreshing(false);
    }
  }

  async function handleCreateOrder(resId: string, cust: string) {
    if (submittingCreate) return;
    setSubmittingCreate(true);
    const trimmedCust = cust.trim() || undefined;
    const localId = resId ? actions.startResource(resId, trimmedCust) : actions.createOrder(trimmedCust);
    if (localId) {
      setCreating(false);
      chooseOrder(localId);
    }
    try {
      const serverCreated = await ordersApi.createOrder({
        branchId: branch.id,
        resourceId: resId || undefined,
        customerName: cust.trim() || 'Khách lẻ',
      });
      if (serverCreated) {
        setServerOrders((prev) => ({ ...prev, [serverCreated.id]: serverCreated }));
        setOnlineStatus('ONLINE');
        notify(`Tạo đơn ${serverCreated.orderNumber || ''} thành công trên máy chủ`);
      }
    } catch (error) {
      setOnlineStatus('OFFLINE');
      const message = error instanceof Error ? error.message : 'Không thể kết nối máy chủ';
      notify(`Cảnh báo kết nối: ${message}. Đã lưu đơn hàng ở chế độ cục bộ.`);
    } finally {
      setSubmittingCreate(false);
    }
  }

  async function handleAddItem(orderId: string, productId: string) {
    if (loadingItems[productId]) return;
    setLoadingItems((prev) => ({ ...prev, [productId]: true }));
    actions.addItem(orderId, productId);
    try {
      const updatedOrder = await ordersApi.addItemToOrder(orderId, { catalogItemId: productId, quantity: 1 });
      if (updatedOrder) {
        setServerOrders((prev) => ({ ...prev, [updatedOrder.id]: updatedOrder }));
        setOnlineStatus('ONLINE');
      }
    } catch (error) {
      setOnlineStatus('OFFLINE');
      const message = error instanceof Error ? error.message : 'Lỗi kết nối';
      notify(`Cảnh báo kết nối khi gọi món: ${message}. Đã ghi nhận cục bộ.`);
    } finally {
      setLoadingItems((prev) => ({ ...prev, [productId]: false }));
    }
  }

  async function handleQuantityChange(orderId: string, productId: string, nextQty: number) {
    const key = `${orderId}-${productId}`;
    if (loadingItems[key]) return;
    setLoadingItems((prev) => ({ ...prev, [key]: true }));
    actions.changeQuantity(orderId, productId, nextQty);
    try {
      let updatedOrder: ordersApi.OrderDto;
      if (nextQty <= 0) {
        updatedOrder = await ordersApi.removeItemFromOrder(orderId, productId);
      } else {
        updatedOrder = await ordersApi.updateItemQuantity(orderId, productId, nextQty);
      }
      if (updatedOrder) {
        setServerOrders((prev) => ({ ...prev, [updatedOrder.id]: updatedOrder }));
        setOnlineStatus('ONLINE');
      }
    } catch (error) {
      setOnlineStatus('OFFLINE');
      const message = error instanceof Error ? error.message : 'Lỗi kết nối';
      notify(`Cảnh báo kết nối: ${message}. Đã cập nhật trên giao diện.`);
    } finally {
      setLoadingItems((prev) => ({ ...prev, [key]: false }));
    }
  }

  async function handleCheckout(orderId: string) {
    if (submittingCheckout) return;
    setSubmittingCheckout(true);
    if (actions.checkout(orderId)) {
      setConfirmCheckout(false);
      setPaying(true);
    }
    try {
      const checkedOut = await ordersApi.checkoutOrder(orderId);
      if (checkedOut) {
        setServerOrders((prev) => ({ ...prev, [checkedOut.id]: checkedOut }));
        setOnlineStatus('ONLINE');
        notify(`Đã chốt đơn ${checkedOut.orderNumber || ''} trên máy chủ`);
      }
    } catch (error) {
      setOnlineStatus('OFFLINE');
      const message = error instanceof Error ? error.message : 'Lỗi kết nối máy chủ';
      notify(`Cảnh báo kết nối: ${message}. Đã chốt đơn ở chế độ cục bộ.`);
    } finally {
      setSubmittingCheckout(false);
    }
  }

  async function handlePaymentConfirm(orderId: string, method: PaymentMethod) {
    if (submittingPayment) return;
    setSubmittingPayment(true);
    const success = actions.payOrder(orderId, method);
    if (success) {
      setPaying(false);
    }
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
      setOnlineStatus('ONLINE');
      notify(`Thanh toán thành công qua máy chủ (Mã GD: ${paymentRes.transactionReference || paymentRes.paymentId})`);
    } catch (error) {
      setOnlineStatus('OFFLINE');
      const message = error instanceof Error ? error.message : 'Lỗi kết nối máy chủ';
      notify(`Đã ghi nhận thanh toán mô phỏng cục bộ (${message}).`);
    } finally {
      setSubmittingPayment(false);
    }
  }

  async function handleCancelOrder(orderId: string, reason: string) {
    if (submittingCancel) return;
    setSubmittingCancel(true);
    const success = actions.cancelOrder(orderId, reason);
    if (success) {
      setCancelling(false);
    }
    try {
      const cancelled = await ordersApi.cancelOrder(orderId, reason);
      if (cancelled) {
        setServerOrders((prev) => ({ ...prev, [cancelled.id]: cancelled }));
        setOnlineStatus('ONLINE');
        notify('Đã hủy đơn hàng trên máy chủ.');
      }
    } catch (error) {
      setOnlineStatus('OFFLINE');
      const message = error instanceof Error ? error.message : 'Lỗi kết nối';
      notify(`Đã hủy đơn ở chế độ cục bộ (${message}).`);
    } finally {
      setSubmittingCancel(false);
    }
  }

  return (
    <div className="stack">
      <PageHeader
        eyebrow="BÁN HÀNG & THANH TOÁN"
        title="Đơn hàng"
        description="Gọi món nhanh, phục vụ liền mạch, thanh toán rõ ràng."
        actions={
          <>
            <div className="tabs rounded-xl border border-slate-200 bg-white p-1">
              <button
                className={`tab ${view === 'POS' ? 'active' : ''}`}
                onClick={() => setView('POS')}
              >
                <LayoutGrid size={15} /> Bán hàng
              </button>
              <button
                className={`tab ${view === 'LIST' ? 'active' : ''}`}
                onClick={() => setView('LIST')}
              >
                <List size={16} /> Danh sách
              </button>
            </div>
            <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-500">
              {renderOnlineStatus(onlineStatus)}
            </div>
            <Button
              variant="secondary"
              onClick={() => {
                void handleRefreshOrders();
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
                setCreating(true);
              }}
            >
              <Plus size={17} /> Tạo đơn
            </Button>
          </>
        }
      />

      {view === 'POS' ? (
        <OrdersPosView
          selected={selected}
          resourceName={resourceName}
          activeSession={activeSession}
          editable={editable}
          activeOrders={activeOrders}
          chooseOrder={chooseOrder}
          resources={resources}
          products={products}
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
          serverOrder={serverOrder}
          submittingCheckout={submittingCheckout}
          submittingPayment={submittingPayment}
          setCreating={setCreating}
          setConfirmCheckout={setConfirmCheckout}
          openPayment={openPayment}
          setCancelling={setCancelling}
          downloadReceipt={downloadReceipt}
          refreshKey={tick}
        />
      ) : (
        <OrdersListView
          orders={orders}
          status={status}
          setStatus={setStatus}
          orderPage={orderPage}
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
      )}

      {/* Modal Tạo đơn */}
      <CreateOrderModal
        isOpen={creating}
        submitting={submittingCreate}
        resources={resources}
        onClose={() => setCreating(false)}
        onSubmit={handleCreateOrder}
      />

      {/* Modal Xác nhận chốt */}
      {selected && (
        <ConfirmCheckoutModal
          isOpen={confirmCheckout}
          selected={selected}
          resourceName={resourceName}
          total={financials.total}
          hasActiveSession={Boolean(activeSession)}
          submitting={submittingCheckout}
          onClose={() => setConfirmCheckout(false)}
          onConfirm={handleCheckout}
        />
      )}

      {/* Modal Thanh toán */}
      {selected?.status === 'PENDING_PAYMENT' && (
        <PaymentModal
          isOpen={paying}
          selected={selected}
          resourceName={resourceName}
          total={financials.total}
          submitting={submittingPayment}
          onClose={() => setPaying(false)}
          onConfirm={handlePaymentConfirm}
        />
      )}

      {/* Modal Hủy đơn */}
      {selected && (
        <CancelOrderModal
          isOpen={cancelling}
          selected={selected}
          submitting={submittingCancel}
          onClose={() => setCancelling(false)}
          onConfirm={handleCancelOrder}
        />
      )}
    </div>
  );
}
