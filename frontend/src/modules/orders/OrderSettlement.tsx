import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Receipt } from 'lucide-react';
import { getProfile } from '@/shared/api/managementApi';
import { Button, Modal } from '@/shared/components/ui';
import { cancelOrder, checkoutOrder, recordPayment, type OrderDto, type PaymentMethod } from './ordersApi';
import { OrderReceiptModal } from './OrderReceiptModal';

const DIALOG_TITLES: Record<'checkout' | 'pay' | 'cancel', string> = {
  checkout: 'Xác nhận chốt đơn',
  pay: 'Thanh toán mô phỏng',
  cancel: 'Xác nhận hủy đơn',
};

export function OrderSettlement({ order, tenantId, branchId, username }: Readonly<{ order: OrderDto; tenantId: string; branchId: string; username: string }>) {
  const client = useQueryClient();
  const profile = useQuery({ queryKey: ['profile', tenantId, username], queryFn: getProfile });
  const roles = profile.data?.roles ?? [];
  const canPay = roles.some(role => ['ROLE_BUSINESS_OWNER', 'ROLE_BRANCH_MANAGER', 'ROLE_CASHIER'].includes(role));
  const canCancel = roles.some(role => ['ROLE_BUSINESS_OWNER', 'ROLE_BRANCH_MANAGER'].includes(role));
  const [dialog, setDialog] = useState<'checkout' | 'pay' | 'cancel' | null>(null);
  const [showReceipt, setShowReceipt] = useState(false);
  const [reason, setReason] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('CASH');
  const attempt = useRef<{ key: string; method: PaymentMethod; amount: number } | null>(null);
  const refresh = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: ['orders', tenantId, branchId] }),
      client.invalidateQueries({ queryKey: ['resources', tenantId, branchId] }),
      client.invalidateQueries({ queryKey: ['dashboard', tenantId, branchId] }),
    ]);
  };
  const action = useMutation({
    mutationFn: async (kind: 'checkout' | 'pay' | 'cancel') => {
      if (kind === 'checkout') return checkoutOrder(order.id);
      if (kind === 'cancel') return cancelOrder(order.id, reason.trim());
      if (!Number.isFinite(order.payableAmount)) throw new Error('Không xác định được số tiền thanh toán từ máy chủ');
      attempt.current ??= { key: crypto.randomUUID(), method, amount: order.payableAmount };
      return recordPayment(order.id, { paymentMethod: attempt.current.method, amountPaid: attempt.current.amount }, attempt.current.key);
    },
    onSuccess: async () => { setDialog(null); attempt.current = null; setReason(''); await refresh(); },
    onError: () => { void refresh(); },
  });
  function open(kind: 'checkout' | 'pay' | 'cancel') { action.reset(); setDialog(kind); }
  const canExportReceipt = order.status === 'COMPLETED' || order.status === 'PENDING_PAYMENT';
  const receiptButtonLabel = order.status === 'COMPLETED' ? 'Xuất hóa đơn' : 'Phiếu tạm tính';
  return <>
    {profile.isError && <p role="alert" className="order-hint">Không kiểm tra được quyền thanh toán. <Button variant="secondary" size="sm" onClick={() => void profile.refetch()}>Thử lại</Button></p>}
    {order.status === 'PENDING_PAYMENT' && !Number.isFinite(order.payableAmount) && <p role="alert" className="order-hint">Không xác định được tổng thanh toán từ máy chủ. Vui lòng làm mới đơn.</p>}
    <div className="order-settlement">
      {order.status === 'OPEN' && !order.sessionId && <Button disabled={action.isPending} onClick={() => open('checkout')}>Chốt đơn</Button>}
      {order.status === 'PENDING_PAYMENT' && canPay && <Button disabled={action.isPending || !Number.isFinite(order.payableAmount)} onClick={() => open('pay')}>Thanh toán</Button>}
      {(order.status === 'OPEN' || order.status === 'PENDING_PAYMENT') && !order.sessionId && canCancel && <Button variant="danger" disabled={action.isPending} onClick={() => open('cancel')}>Hủy đơn</Button>}
      {canExportReceipt && <Button variant="secondary" disabled={action.isPending} onClick={() => setShowReceipt(true)}><Receipt size={15} /> {receiptButtonLabel}</Button>}
    </div>
    {order.status === 'PENDING_PAYMENT' && profile.isSuccess && !canPay && (
      <p className="order-hint">Tài khoản đang đăng nhập không có quyền thu tiền (cần vai trò Thu ngân, Quản lý chi nhánh hoặc Chủ doanh nghiệp).</p>
    )}
    {showReceipt && <OrderReceiptModal orderId={order.id} orderNumber={order.orderNumber} onClose={() => setShowReceipt(false)} />}
    {dialog && <Modal title={DIALOG_TITLES[dialog]} closeOnBackdrop={false} onClose={() => { if (!action.isPending) setDialog(null); }}>
      <div className="stack">
        <p>Đơn <strong>{order.orderNumber}</strong> · Tổng thanh toán: <strong>{Number(order.payableAmount).toLocaleString('vi-VN')} đ</strong></p>
        {dialog === 'checkout' && <p>Chốt đơn để chuyển sang chờ thanh toán. Sau khi chốt không thể sửa món.</p>}
        {dialog === 'pay' && <><p>Ghi nhận thanh toán mô phỏng. Hệ thống không thực hiện chuyển tiền.</p><label className="field"><span className="label">Phương thức</span><select className="select" value={attempt.current?.method ?? method} disabled={!!attempt.current || action.isPending} onChange={event => setMethod(event.target.value as PaymentMethod)}><option value="CASH">Tiền mặt</option><option value="TRANSFER">Chuyển khoản</option><option value="CARD">Thẻ</option></select></label></>}
        {dialog === 'cancel' && <label className="field"><span className="label">Lý do hủy *</span><textarea className="input" value={reason} maxLength={500} onChange={event => setReason(event.target.value)} /></label>}
        {action.isError && <p role="alert">Chưa xác nhận được kết quả: {action.error.message}. Kiểm tra trạng thái đơn trước khi thử lại.{dialog === 'pay' && ' Lần thử lại trong hộp thoại này dùng cùng mã giao dịch.'}</p>}
        <div className="flex justify-end gap-2"><Button variant="secondary" disabled={action.isPending} onClick={() => setDialog(null)}>Quay lại</Button><Button variant={dialog === 'cancel' ? 'danger' : 'primary'} disabled={action.isPending || (dialog === 'cancel' && !reason.trim())} onClick={() => action.mutate(dialog)}>{action.isPending ? 'Đang xử lý…' : 'Xác nhận'}</Button></div>
      </div>
    </Modal>}
  </>;
}
