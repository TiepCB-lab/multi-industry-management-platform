import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Banknote, CreditCard, Landmark, Receipt } from 'lucide-react';
import { getProfile } from '@/shared/api/managementApi';
import { Button, Modal } from '@/shared/components/ui';
import { cancelOrder, checkoutOrder, recordPayment, type OrderDto, type PaymentMethod } from './ordersApi';
import { OrderReceiptModal } from './OrderReceiptModal';

type SettlementDialogKind = 'checkout' | 'pay' | 'cancel';

const DIALOG_TITLES: Record<SettlementDialogKind, string> = {
  checkout: 'Xác nhận chốt đơn',
  pay: 'Thanh toán đơn hàng',
  cancel: 'Xác nhận hủy đơn',
};

const PAYMENT_METHODS: ReadonlyArray<{ id: PaymentMethod; label: string; icon: typeof Banknote }> = [
  { id: 'CASH', label: 'Tiền mặt', icon: Banknote },
  { id: 'TRANSFER', label: 'Chuyển khoản', icon: Landmark },
  { id: 'CARD', label: 'Thẻ', icon: CreditCard },
];

const STANDARD_BILLS = [50_000, 100_000, 200_000, 500_000, 1_000_000];
const ROUND_STEPS = [10_000, 50_000, 100_000, 200_000, 500_000];

export function buildCashSuggestions(payableAmount: number): number[] {
  if (!Number.isFinite(payableAmount) || payableAmount <= 0) return [0];
  const exact = Math.round(payableAmount);
  const candidates = new Set<number>([exact]);
  for (const step of ROUND_STEPS) {
    const rounded = Math.ceil(exact / step) * step;
    if (rounded > exact) candidates.add(rounded);
  }
  for (const bill of STANDARD_BILLS) {
    if (bill > exact) candidates.add(bill);
  }
  return [...candidates].sort((a, b) => a - b).slice(0, 5);
}

export function parseCashInput(raw: string): number | null {
  const digits = raw.replaceAll(/[\s.,]/g, '');
  if (!/^\d+$/.test(digits)) return null;
  const parsed = Number(digits);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

export function calculateCashChange(payableAmount: number, cashReceived: number | null): { valid: boolean; change: number; shortage: number } {
  const required = Number.isFinite(payableAmount) ? Math.max(0, Math.round(payableAmount)) : 0;
  if (cashReceived === null) return { valid: false, change: 0, shortage: required };
  if (cashReceived < required) return { valid: false, change: 0, shortage: required - cashReceived };
  return { valid: true, change: cashReceived - required, shortage: 0 };
}

function formatVnd(value: number): string {
  return `${Math.round(value).toLocaleString('vi-VN')} đ`;
}

function CashChangeSection({
  payableAmount,
  cashInput,
  disabled,
  onCashInputChange,
}: Readonly<{
  payableAmount: number;
  cashInput: string;
  disabled: boolean;
  onCashInputChange: (value: string) => void;
}>) {
  const cashReceived = parseCashInput(cashInput);
  const cashSummary = calculateCashChange(payableAmount, cashReceived);
  const cashSuggestions = buildCashSuggestions(payableAmount);

  return (
    <div className="cash-change-panel">
      <label className="field">
        <span className="label">Tiền khách đưa (đồng)</span>
        <input
          className="input cash-amount-input"
          type="text"
          inputMode="numeric"
          value={cashInput}
          disabled={disabled}
          placeholder="Nhập số tiền khách đưa…"
          onChange={(event) => onCashInputChange(event.target.value)}
        />
      </label>
      <fieldset className="cash-suggestion-row" aria-label="Gợi ý mệnh giá tiền mặt">
        {cashSuggestions.map((amount, idx) => {
          const selected = cashReceived === amount;
          const chipLabel = idx === 0 ? `Đủ tiền (${amount.toLocaleString('vi-VN')})` : `${amount.toLocaleString('vi-VN')} đ`;
          return (
            <button
              key={amount}
              type="button"
              className={`filter-chip ${selected ? 'active' : ''}`}
              disabled={disabled}
              onClick={() => onCashInputChange(amount.toLocaleString('vi-VN'))}
            >
              {chipLabel}
            </button>
          );
        })}
      </fieldset>
      {cashSummary.valid ? (
        <div className="cash-change-result">
          <span>Tiền thừa trả khách</span>
          <strong>{formatVnd(cashSummary.change)}</strong>
        </div>
      ) : (
        <div className="cash-change-result cash-change-shortage" role="alert">
          <span>Còn thiếu</span>
          <strong>{formatVnd(cashSummary.shortage)}</strong>
        </div>
      )}
    </div>
  );
}

function PaymentFields({
  payableAmount,
  activeMethod,
  methodLocked,
  cashInput,
  isPending,
  onMethodChange,
  onCashInputChange,
}: Readonly<{
  payableAmount: number;
  activeMethod: PaymentMethod;
  methodLocked: boolean;
  cashInput: string;
  isPending: boolean;
  onMethodChange: (method: PaymentMethod) => void;
  onCashInputChange: (value: string) => void;
}>) {
  return (
    <>
      <div className="field">
        <span className="label">Phương thức thanh toán</span>
        <fieldset className="tabs payment-method-tabs" aria-label="Phương thức thanh toán">
          {PAYMENT_METHODS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              aria-pressed={activeMethod === id}
              className={`tab ${activeMethod === id ? 'active' : ''}`}
              disabled={methodLocked || isPending}
              onClick={() => onMethodChange(id)}
            >
              <Icon size={15} aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </fieldset>
      </div>
      {activeMethod === 'CASH' && (
        <CashChangeSection
          payableAmount={payableAmount}
          cashInput={cashInput}
          disabled={isPending}
          onCashInputChange={onCashInputChange}
        />
      )}
      <p className="muted text-xs m-0">Thanh toán được ghi nhận vào doanh thu theo phương thức đã chọn.</p>
    </>
  );
}

function SettlementActionModal({
  dialog,
  order,
  activeMethod,
  methodLocked,
  cashInput,
  reason,
  isPending,
  isError,
  errorMessage,
  confirmDisabled,
  onMethodChange,
  onCashInputChange,
  onReasonChange,
  onClose,
  onConfirm,
}: Readonly<{
  dialog: SettlementDialogKind;
  order: OrderDto;
  activeMethod: PaymentMethod;
  methodLocked: boolean;
  cashInput: string;
  reason: string;
  isPending: boolean;
  isError: boolean;
  errorMessage: string | undefined;
  confirmDisabled: boolean;
  onMethodChange: (method: PaymentMethod) => void;
  onCashInputChange: (value: string) => void;
  onReasonChange: (value: string) => void;
  onClose: () => void;
  onConfirm: () => void;
}>) {
  return (
    <Modal title={DIALOG_TITLES[dialog]} closeOnBackdrop={false} onClose={() => { if (!isPending) onClose(); }}>
      <div className="stack">
        <p className="m-0">Đơn <strong>{order.orderNumber}</strong> · Tổng thanh toán: <strong>{formatVnd(Number(order.payableAmount))}</strong></p>
        {dialog === 'checkout' && <p className="m-0">Chốt đơn để chuyển sang chờ thanh toán. Sau khi chốt không thể sửa món.</p>}
        {dialog === 'pay' && (
          <PaymentFields
            payableAmount={order.payableAmount}
            activeMethod={activeMethod}
            methodLocked={methodLocked}
            cashInput={cashInput}
            isPending={isPending}
            onMethodChange={onMethodChange}
            onCashInputChange={onCashInputChange}
          />
        )}
        {dialog === 'cancel' && (
          <label className="field">
            <span className="label">Lý do hủy *</span>
            <textarea className="input" value={reason} maxLength={500} onChange={event => onReasonChange(event.target.value)} />
          </label>
        )}
        {isError && (
          <p role="alert" className="text-rose-700 m-0">
            Chưa xác nhận được kết quả: {errorMessage}. Kiểm tra trạng thái đơn trước khi thử lại.
            {dialog === 'pay' && ' Lần thử lại trong hộp thoại này dùng cùng mã giao dịch.'}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" disabled={isPending} onClick={onClose}>Quay lại</Button>
          <Button variant={dialog === 'cancel' ? 'danger' : 'primary'} disabled={confirmDisabled} onClick={onConfirm}>
            {isPending ? 'Đang xử lý…' : 'Xác nhận'}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

function isSettlementConfirmDisabled(
  dialog: SettlementDialogKind | null,
  isPending: boolean,
  reason: string,
  activeMethod: PaymentMethod,
  cashValid: boolean,
): boolean {
  if (isPending) return true;
  if (dialog === 'cancel') return !reason.trim();
  if (dialog === 'pay' && activeMethod === 'CASH') return !cashValid;
  return false;
}

export function OrderSettlement({ order, tenantId, branchId, username }: Readonly<{ order: OrderDto; tenantId: string; branchId: string; username: string }>) {
  const client = useQueryClient();
  const profile = useQuery({ queryKey: ['profile', tenantId, username], queryFn: getProfile });
  const roles = profile.data?.roles ?? [];
  const canPay = roles.some(role => ['ROLE_BUSINESS_OWNER', 'ROLE_BRANCH_MANAGER', 'ROLE_CASHIER'].includes(role));
  const canCancel = roles.some(role => ['ROLE_BUSINESS_OWNER', 'ROLE_BRANCH_MANAGER'].includes(role));
  const [dialog, setDialog] = useState<SettlementDialogKind | null>(null);
  const [showReceipt, setShowReceipt] = useState(false);
  const [reason, setReason] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('CASH');
  const [cashInput, setCashInput] = useState('');
  const attempt = useRef<{ key: string; method: PaymentMethod; amount: number } | null>(null);

  const refresh = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: ['orders', tenantId, branchId] }),
      client.invalidateQueries({ queryKey: ['orders-history', tenantId, branchId] }),
      client.invalidateQueries({ queryKey: ['order-detail', tenantId, branchId, order.id] }),
      client.invalidateQueries({ queryKey: ['resources', tenantId, branchId] }),
      client.invalidateQueries({ queryKey: ['dashboard', tenantId, branchId] }),
    ]);
  };

  const executeSettlement = async (kind: SettlementDialogKind) => {
    if (kind === 'checkout') return checkoutOrder(order.id);
    if (kind === 'cancel') return cancelOrder(order.id, reason.trim());
    if (!Number.isFinite(order.payableAmount)) throw new Error('Không xác định được số tiền thanh toán từ máy chủ');
    attempt.current ??= { key: crypto.randomUUID(), method, amount: order.payableAmount };
    return recordPayment(order.id, { paymentMethod: attempt.current.method, amountPaid: attempt.current.amount }, attempt.current.key);
  };

  const action = useMutation({
    mutationFn: executeSettlement,
    onSuccess: async () => { setDialog(null); attempt.current = null; setReason(''); await refresh(); },
    onError: () => { void refresh(); },
  });

  function open(kind: SettlementDialogKind) {
    action.reset();
    if (kind === 'pay' && Number.isFinite(order.payableAmount)) {
      setCashInput(Math.round(order.payableAmount).toLocaleString('vi-VN'));
    }
    setDialog(kind);
  }

  const activeMethod = attempt.current?.method ?? method;
  const cashSummary = calculateCashChange(order.payableAmount, parseCashInput(cashInput));
  const confirmDisabled = isSettlementConfirmDisabled(dialog, action.isPending, reason, activeMethod, cashSummary.valid);
  const canCheckout = order.status === 'OPEN' && !order.sessionId;
  const canCollect = order.status === 'PENDING_PAYMENT' && canPay;
  const canCancelOrder = (order.status === 'OPEN' || order.status === 'PENDING_PAYMENT') && !order.sessionId && canCancel;
  const canExportReceipt = order.status === 'COMPLETED' || order.status === 'PENDING_PAYMENT';
  const receiptButtonLabel = order.status === 'COMPLETED' ? 'Xuất hóa đơn' : 'Phiếu tạm tính';

  return <>
    {profile.isError && <p role="alert" className="order-hint">Không kiểm tra được quyền thanh toán. <Button variant="secondary" size="sm" onClick={() => void profile.refetch()}>Thử lại</Button></p>}
    {order.status === 'PENDING_PAYMENT' && !Number.isFinite(order.payableAmount) && <p role="alert" className="order-hint">Không xác định được tổng thanh toán từ máy chủ. Vui lòng làm mới đơn.</p>}
    <div className="order-settlement">
      {canCheckout && <Button disabled={action.isPending} onClick={() => open('checkout')}>Chốt đơn</Button>}
      {canCollect && <Button disabled={action.isPending || !Number.isFinite(order.payableAmount)} onClick={() => open('pay')}>Thanh toán</Button>}
      {canCancelOrder && <Button variant="danger" disabled={action.isPending} onClick={() => open('cancel')}>Hủy đơn</Button>}
      {canExportReceipt && <Button variant="secondary" disabled={action.isPending} onClick={() => setShowReceipt(true)}><Receipt size={15} /> {receiptButtonLabel}</Button>}
    </div>
    {order.status === 'PENDING_PAYMENT' && profile.isSuccess && !canPay && (
      <p className="order-hint">Tài khoản đang đăng nhập không có quyền thu tiền (cần vai trò Thu ngân, Quản lý chi nhánh hoặc Chủ doanh nghiệp).</p>
    )}
    {showReceipt && <OrderReceiptModal orderId={order.id} orderNumber={order.orderNumber} onClose={() => setShowReceipt(false)} />}
    {dialog && (
      <SettlementActionModal
        dialog={dialog}
        order={order}
        activeMethod={activeMethod}
        methodLocked={!!attempt.current}
        cashInput={cashInput}
        reason={reason}
        isPending={action.isPending}
        isError={action.isError}
        errorMessage={action.error?.message}
        confirmDisabled={confirmDisabled}
        onMethodChange={setMethod}
        onCashInputChange={setCashInput}
        onReasonChange={setReason}
        onClose={() => setDialog(null)}
        onConfirm={() => action.mutate(dialog)}
      />
    )}
  </>;
}
