import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useQuery } from '@tanstack/react-query';
import { Printer } from 'lucide-react';
import { Badge, Button, Modal } from '@/shared/components/ui';
import { getOrderReceipt, type OrderReceiptDto, type PaymentMethod } from './ordersApi';

const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  CASH: 'Tiền mặt',
  TRANSFER: 'Chuyển khoản',
  CARD: 'Thẻ',
};

function formatCurrency(value: number | undefined | null): string {
  return `${Number(value ?? 0).toLocaleString('vi-VN')} đ`;
}

function formatDateTime(iso: string | undefined | null): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function resolveReceiptTitle(receiptType: OrderReceiptDto['receiptType']): string {
  return receiptType === 'OFFICIAL' ? 'HÓA ĐƠN THANH TOÁN' : 'PHIẾU TẠM TÍNH';
}

function resolvePaymentLabel(method: PaymentMethod): string {
  return PAYMENT_METHOD_LABELS[method] ?? method;
}

function ReceiptSessionsSection({ sessions, fallbackResource }: Readonly<{ sessions: OrderReceiptDto['sessions']; fallbackResource: string }>) {
  if (sessions.length === 0) return null;
  return (
    <div className="receipt-section">
      <h4>Chi tiết giờ sử dụng</h4>
      <table className="receipt-table">
        <thead>
          <tr><th>Bàn / Phòng</th><th className="num">Thời lượng</th><th className="num">Tiền giờ</th></tr>
        </thead>
        <tbody>
          {sessions.map((seg) => (
            <tr key={seg.sessionId}>
              <td>
                <div>{seg.resourceName || fallbackResource}</div>
                <small className="muted">{formatDateTime(seg.startTime)} → {formatDateTime(seg.endTime)}</small>
              </td>
              <td className="num">{seg.durationMinutes} phút</td>
              <td className="num">{formatCurrency(seg.timeCharge)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ReceiptItemsSection({ items }: Readonly<{ items: OrderReceiptDto['items'] }>) {
  if (items.length === 0) return null;
  return (
    <div className="receipt-section">
      <h4>Chi tiết món / dịch vụ</h4>
      <table className="receipt-table">
        <thead>
          <tr><th>Món</th><th className="num">SL</th><th className="num">Đơn giá</th><th className="num">Thành tiền</th></tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.id}>
              <td>{item.itemName}</td>
              <td className="num">{item.quantity}</td>
              <td className="num">{formatCurrency(item.unitPrice)}</td>
              <td className="num">{formatCurrency(item.totalPrice)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ReceiptContent({ receipt }: Readonly<{ receipt: OrderReceiptDto }>) {
  const isOfficial = receipt.receiptType === 'OFFICIAL';
  const resourceLabel = receipt.resourceName || 'Mang đi';
  return (
    <div className="receipt-sheet">
      <div className="receipt-head">
        <strong>{receipt.businessName || 'Cửa hàng'}</strong>
        {receipt.branchName && <p>{receipt.branchName}</p>}
        {receipt.branchAddress && <p className="muted">{receipt.branchAddress}</p>}
        {receipt.branchPhone && <p className="muted">ĐT: {receipt.branchPhone}</p>}
        <h3>{resolveReceiptTitle(receipt.receiptType)}</h3>
        <div className="receipt-badge-row">
          <Badge tone={isOfficial ? 'green' : 'amber'}>
            {isOfficial ? 'Đã thanh toán' : 'Tạm tính (Chờ thanh toán)'}
          </Badge>
        </div>
      </div>

      <div className="receipt-body">
        <div className="receipt-meta">
          <div><span>Số chứng từ</span><strong>{receipt.receiptNumber}</strong></div>
          <div><span>Mã đơn</span><span>{receipt.orderNumber}</span></div>
          <div><span>Bàn / Phòng</span><span>{resourceLabel}</span></div>
          <div><span>Thời gian lập</span><span>{formatDateTime(receipt.issuedAt)}</span></div>
          {receipt.createdBy && <div><span>Nhân viên tạo</span><span>{receipt.createdBy}</span></div>}
        </div>

        <ReceiptSessionsSection sessions={receipt.sessions} fallbackResource={resourceLabel} />
        <ReceiptItemsSection items={receipt.items} />

        <div className="receipt-totals">
          <div className="summary-line"><span>Tiền hàng</span><span>{formatCurrency(receipt.subtotal)}</span></div>
          {receipt.timeCharge > 0 && <div className="summary-line"><span>Tiền giờ</span><span>{formatCurrency(receipt.timeCharge)}</span></div>}
          {receipt.taxAmount > 0 && <div className="summary-line"><span>Thuế</span><span>{formatCurrency(receipt.taxAmount)}</span></div>}
          {receipt.discountAmount > 0 && <div className="summary-line"><span>Giảm giá</span><span>-{formatCurrency(receipt.discountAmount)}</span></div>}
          {receipt.roundingAdjustment !== 0 && <div className="summary-line"><span>Làm tròn</span><span>{formatCurrency(receipt.roundingAdjustment)}</span></div>}
          <div className="summary-line receipt-grand"><span>Tổng thanh toán</span><strong>{formatCurrency(receipt.payableAmount)}</strong></div>
        </div>

        {receipt.payment && (
          <div className="receipt-payment-box">
            <div><span>Phương thức</span><strong>{resolvePaymentLabel(receipt.payment.paymentMethod)}</strong></div>
            <div><span>Số tiền thu</span><strong>{formatCurrency(receipt.payment.amountPaid)}</strong></div>
            {receipt.payment.transactionReference && <div><span>Mã giao dịch</span><span>{receipt.payment.transactionReference}</span></div>}
            {receipt.payment.recordedBy && <div><span>Thu ngân</span><span>{receipt.payment.recordedBy}</span></div>}
          </div>
        )}

        <p className="receipt-footer">Cảm ơn quý khách và hẹn gặp lại!</p>
      </div>
    </div>
  );
}

export function OrderReceiptModal({
  orderId,
  orderNumber,
  onClose,
}: Readonly<{
  orderId: string;
  orderNumber: string;
  onClose: () => void;
}>) {
  const receiptQuery = useQuery({
    queryKey: ['order-receipt', orderId],
    queryFn: () => getOrderReceipt(orderId),
  });

  const receipt = receiptQuery.data;

  useEffect(() => {
    if (!receipt || typeof document === 'undefined') return;
    document.body.classList.add('has-receipt-print');
    return () => {
      document.body.classList.remove('has-receipt-print');
    };
  }, [receipt]);

  return (
    <>
      <Modal title={`Hóa đơn · ${orderNumber}`} onClose={onClose} wide>
        <div className="receipt-modal-body">
          <div className="receipt-scroll">
            {receiptQuery.isPending && <p className="muted">Đang tải dữ liệu hóa đơn…</p>}
            {receiptQuery.isError && (
              <div role="alert" className="order-hint">
                <span>Không tải được hóa đơn: {receiptQuery.error.message}</span>
                <Button variant="secondary" size="sm" onClick={() => void receiptQuery.refetch()}>Thử lại</Button>
              </div>
            )}
            {receipt && <ReceiptContent receipt={receipt} />}
          </div>
          {receipt && (
            <div className="no-print receipt-actions">
              <Button onClick={() => globalThis.print()}>
                <Printer size={15} /> In / Lưu PDF
              </Button>
            </div>
          )}
        </div>
      </Modal>
      {receipt && typeof document !== 'undefined' && createPortal(
        <div className="receipt-print-root">
          <ReceiptContent receipt={receipt} />
        </div>,
        document.body
      )}
    </>
  );
}
