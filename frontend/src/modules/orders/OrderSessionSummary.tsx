import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getSession, parsePricingSnapshot } from '@/modules/sessions/sessionsApi';
import { Button } from '@/shared/components/ui';
import type { OrderStatus } from './ordersApi';

function time(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Không xác định' : date.toLocaleString('vi-VN');
}

function duration(seconds: number) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds % 3600 / 60);
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

export function OrderSessionSummary({ sessionId, orderId, tenantId, branchId, timeCharge, orderStatus }: Readonly<{
  sessionId: string; orderId: string; tenantId: string; branchId: string; timeCharge: number; orderStatus: OrderStatus;
}>) {
  const client = useQueryClient();
  const query = useQuery({
    queryKey: ['order-session', tenantId, branchId, sessionId, orderId],
    queryFn: async () => {
      const session = await getSession(sessionId);
      if (session.orderId !== orderId || session.branchId !== branchId || session.tenantId !== tenantId) {
        throw new Error('Thông tin phiên không khớp với đơn hàng');
      }
      return session;
    },
    staleTime: 0,
    retry: false,
  });
  if (query.isPending) return <output className="order-hint">Đang tải thông tin phiên...</output>;
  if (query.isError) return <div className="order-hint" role="alert">Không tải được thông tin phiên: {query.error.message} <Button variant="secondary" size="sm" onClick={() => void query.refetch()}>Thử lại</Button></div>;
  const session = query.data;
  const snapshot = parsePricingSnapshot(session.pricingSnapshot);
  const hasRate = snapshot && Number.isFinite(snapshot.ratePerUnit) && Number.isFinite(snapshot.unitMinutes) && snapshot.unitMinutes > 0;
  const staleOrder = session.status !== 'ACTIVE' && (orderStatus === 'OPEN' || Number(session.timeCharge) !== Number(timeCharge));
  return <section aria-label="Thông tin phiên">
    <h3 className="order-hint">Thông tin phiên</h3>
    <div className="order-total"><span>Bắt đầu</span><strong>{time(session.startTime)}</strong></div>
    <div className="order-total"><span>Kết thúc</span><strong>{session.endTime ? time(session.endTime) : 'Đang sử dụng'}</strong></div>
    {session.endTime && <div className="order-total"><span>Thời gian sử dụng</span><strong>{typeof session.elapsedSeconds === 'number' && Number.isSafeInteger(session.elapsedSeconds) && session.elapsedSeconds >= 0 ? duration(session.elapsedSeconds) : 'Chưa có thông tin'}</strong></div>}
    <div className="order-total"><span>Giá phiên{hasRate && snapshot.name ? ` · ${snapshot.name}` : ''}</span><strong>{hasRate ? `${snapshot.ratePerUnit.toLocaleString('vi-VN')} đ / ${snapshot.unitMinutes === 60 ? 'giờ' : `${snapshot.unitMinutes} phút`}` : 'Không có thông tin'}</strong></div>
    <div className="order-total"><span>Tiền giờ</span><strong>{session.status === 'ACTIVE' ? 'Chưa chốt' : Number.isFinite(session.timeCharge) ? `${session.timeCharge.toLocaleString('vi-VN')} đ` : 'Không xác định'}</strong></div>
    {staleOrder && <div className="order-hint" role="alert">Thông tin đơn chưa đồng bộ với phiên. <Button variant="secondary" size="sm" onClick={() => void client.invalidateQueries({ queryKey: ['orders', tenantId, branchId] })}>Làm mới đơn</Button></div>}
  </section>;
}
