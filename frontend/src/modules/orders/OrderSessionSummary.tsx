import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getSession, listOrderSessions, parsePricingSnapshot, type PricingSnapshot, type SessionDto } from '@/modules/sessions/sessionsApi';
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

function formatRate(snapshot: PricingSnapshot | null) {
  if (!snapshot || !Number.isFinite(snapshot.ratePerUnit) || !Number.isFinite(snapshot.unitMinutes) || snapshot.unitMinutes <= 0) {
    return 'Không có thông tin';
  }
  const unitLabel = snapshot.unitMinutes === 60 ? 'giờ' : `${snapshot.unitMinutes} phút`;
  return `${snapshot.ratePerUnit.toLocaleString('vi-VN')} đ / ${unitLabel}`;
}

function formatSessionCharge(session: SessionDto) {
  if (session.status === 'ACTIVE') return 'Chưa chốt';
  if (Number.isFinite(session.timeCharge)) return `${session.timeCharge.toLocaleString('vi-VN')} đ`;
  return 'Không xác định';
}

function formatElapsed(elapsedSeconds: number | null | undefined) {
  if (typeof elapsedSeconds === 'number' && Number.isSafeInteger(elapsedSeconds) && elapsedSeconds >= 0) {
    return duration(elapsedSeconds);
  }
  return 'Chưa có thông tin';
}

function computePriorCharge(segments: SessionDto[], sessionId: string, orderTimeCharge: number, currentCharge: number) {
  if (segments.length > 1) {
    return segments.filter(s => s.id !== sessionId).reduce((sum, s) => sum + Number(s.timeCharge ?? 0), 0);
  }
  return Math.max(0, Number(orderTimeCharge) - Number(currentCharge ?? 0));
}

function isOrderStale(session: SessionDto, segments: SessionDto[], orderStatus: OrderStatus, orderTimeCharge: number) {
  if (session.status === 'ACTIVE') return false;
  if (orderStatus === 'OPEN') return true;
  if (segments.length > 1) {
    const expectedTotal = segments.reduce((sum, s) => sum + Number(s.timeCharge ?? 0), 0);
    return expectedTotal !== Number(orderTimeCharge);
  }
  return Number(orderTimeCharge) < Number(session.timeCharge);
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
  const segmentsQuery = useQuery({
    queryKey: ['order-sessions', tenantId, branchId, orderId],
    queryFn: () => listOrderSessions(orderId),
    enabled: query.isSuccess,
    staleTime: 0,
    retry: false,
  });

  if (query.isPending) return <output className="order-hint">Đang tải thông tin phiên...</output>;
  if (query.isError) {
    return <div className="order-hint" role="alert">Không tải được thông tin phiên: {query.error.message} <Button variant="secondary" size="sm" onClick={() => void query.refetch()}>Thử lại</Button></div>;
  }

  const session = query.data;
  const segments = segmentsQuery.data ?? [];
  const priorCharge = computePriorCharge(segments, sessionId, timeCharge, session.timeCharge);
  const snapshot = parsePricingSnapshot(session.pricingSnapshot);
  const hasRate = Boolean(snapshot && Number.isFinite(snapshot.ratePerUnit) && Number.isFinite(snapshot.unitMinutes) && snapshot.unitMinutes > 0);
  const staleOrder = isOrderStale(session, segments, orderStatus, timeCharge);
  const titleSuffix = segments.length > 1 ? ` (${segments.length} chặng chuyển bàn)` : '';
  const priceSuffix = hasRate && snapshot?.name ? ` · ${snapshot.name}` : '';

  return <section aria-label="Thông tin phiên">
    <h3 className="order-hint">Thông tin phiên{titleSuffix}</h3>
    <div className="order-total"><span>Bắt đầu</span><strong>{time(session.startTime)}</strong></div>
    <div className="order-total"><span>Kết thúc</span><strong>{session.endTime ? time(session.endTime) : 'Đang sử dụng'}</strong></div>
    {session.endTime && <div className="order-total"><span>Thời gian sử dụng</span><strong>{formatElapsed(session.elapsedSeconds)}</strong></div>}
    <div className="order-total"><span>Giá phiên{priceSuffix}</span><strong>{formatRate(snapshot)}</strong></div>
    {priorCharge > 0 && <div className="order-total"><span>Tiền giờ chặng trước</span><strong>{priorCharge.toLocaleString('vi-VN')} đ</strong></div>}
    <div className="order-total"><span>{priorCharge > 0 ? 'Tiền giờ chặng hiện tại' : 'Tiền giờ'}</span><strong>{formatSessionCharge(session)}</strong></div>
    {priorCharge > 0 && <div className="order-total"><span>Tổng tiền giờ gộp bill</span><strong>{Number(timeCharge).toLocaleString('vi-VN')} đ</strong></div>}
    {staleOrder && <div className="order-hint" role="alert">Thông tin đơn chưa đồng bộ với phiên. <Button variant="secondary" size="sm" onClick={() => void client.invalidateQueries({ queryKey: ['orders', tenantId, branchId] })}>Làm mới đơn</Button></div>}
  </section>;
}
