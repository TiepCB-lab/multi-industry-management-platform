import { apiClient } from "@/shared/api/apiClient";

export type SessionStatus = "ACTIVE" | "COMPLETED" | "CANCELLED";

export interface PricingSnapshot {
  policyId?: string;
  name?: string;
  ratePerUnit: number;
  unitMinutes: number;
  minimumMinutes: number;
  roundingMode: "CEILING" | "EXACT" | "FLOOR" | "HALF_UP" | "PRORATED";
}

export interface SessionDto {
  id: string;
  tenantId: string;
  branchId: string;
  resourceId: string;
  orderId: string;
  pricingPolicyId?: string | null;
  pricingSnapshot?: string | null;
  startTime: string;
  endTime?: string | null;
  durationMinutes: number;
  elapsedSeconds?: number | null;
  timeCharge: number;
  status: SessionStatus;
  createdAt: string;
  updatedAt: string;
}

export interface StartSessionRequest {
  resourceId: string;
  pricingPolicyId: string;
  branchId?: string;
}

export interface TransferSessionRequest {
  targetResourceId: string;
  pricingPolicyId?: string;
}

/**
 * Phân tích snapshot cấu hình giá được server lưu lại tại thời điểm mở phiên.
 */
export function parsePricingSnapshot(raw?: string | null): PricingSnapshot | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as PricingSnapshot;
  } catch {
    return null;
  }
}

/**
 * Tính thời lượng và cước giờ tạm tính hiển thị trên UI.
 * Lưu ý: Con số này chỉ mang tính tham khảo hiển thị; cước và thời lượng chính thức
 * luôn do máy chủ backend quyết định tại thời điểm chốt phiên (endSession).
 */
export function calculateUiTimeCharge(
  startTime: string,
  endTime?: string | null,
  snapshot?: PricingSnapshot | null
): { elapsedMinutes: number; estimatedCharge: number } {
  const start = new Date(startTime).getTime();
  const end = endTime ? new Date(endTime).getTime() : Date.now();
  const elapsedMinutes = Math.max(0, Math.floor((end - start) / 60000));

  if (!snapshot?.ratePerUnit || !snapshot.unitMinutes) {
    return { elapsedMinutes, estimatedCharge: 0 };
  }

  const effectiveMinutes = Math.max(snapshot.minimumMinutes || 0, elapsedMinutes);
  const unitMinutes = snapshot.unitMinutes || 60;
  const ratePerUnit = snapshot.ratePerUnit;

  let billedUnits = 0;
  if (snapshot.roundingMode === "EXACT") {
    billedUnits = effectiveMinutes / unitMinutes;
  } else if (snapshot.roundingMode === "FLOOR") {
    billedUnits = Math.floor(effectiveMinutes / unitMinutes);
  } else {
    // CEILING mặc định
    billedUnits = Math.ceil(effectiveMinutes / unitMinutes);
  }

  const estimatedCharge = Math.round(billedUnits * ratePerUnit);
  return { elapsedMinutes, estimatedCharge };
}

/**
 * Bắt đầu phiên chơi mới cho bàn bi-a hoặc phòng karaoke.
 * POST /api/v1/sessions/start
 */
export async function startSession(data: StartSessionRequest): Promise<SessionDto> {
  const response = await apiClient.post<SessionDto>("/sessions/start", data);
  return response.data;
}

/**
 * Kết thúc phiên sử dụng, chốt thời gian và cước giờ vào đơn hàng.
 * POST /api/v1/sessions/{id}/end
 */
export async function endSession(id: string): Promise<SessionDto> {
  const response = await apiClient.post<SessionDto>(`/sessions/${id}/end`);
  return response.data;
}

/**
 * Hủy phiên sử dụng (chỉ được hủy khi đơn hàng chưa có món hoặc đã xóa hết món).
 * POST /api/v1/sessions/{id}/cancel
 */
export async function cancelSession(id: string): Promise<SessionDto> {
  const response = await apiClient.post<SessionDto>(`/sessions/${id}/cancel`);
  return response.data;
}

/**
 * Lấy thông tin chi tiết một phiên sử dụng.
 * GET /api/v1/sessions/{id}
 */
export async function getSession(id: string): Promise<SessionDto> {
  const response = await apiClient.get<SessionDto>(`/sessions/${id}`);
  return response.data;
}

export interface ListSessionsOptions {
  status?: SessionStatus | "ALL";
  statuses?: SessionStatus[];
  from?: string;
  to?: string;
  limit?: number;
}

/**
 * Lấy danh sách các phiên sử dụng của một chi nhánh theo trạng thái và khoảng ngày.
 * GET /api/v1/sessions?branchId={branchId}&status={status}&statuses={statuses}&from={from}&to={to}&limit={limit}
 */
export async function listSessions(
  branchId: string,
  statusOrOptions?: SessionStatus | "ALL" | ListSessionsOptions
): Promise<SessionDto[]> {
  const opts: ListSessionsOptions = typeof statusOrOptions === "string"
    ? { status: statusOrOptions }
    : (statusOrOptions ?? {});
  const params: Record<string, string> = { branchId };
  if (opts.status && opts.status !== "ALL") params.status = opts.status;
  if (opts.statuses?.length) params.statuses = opts.statuses.join(",");
  if (opts.from) params.from = opts.from;
  if (opts.to) params.to = opts.to;
  if (opts.limit) params.limit = String(opts.limit);

  const response = await apiClient.get<SessionDto[]>("/sessions", { params });
  return response.data;
}

/**
 * Chuyển phiên đang hoạt động sang bàn/phòng khác và giữ chung 1 hóa đơn.
 * POST /api/v1/sessions/{id}/transfer
 */
export async function transferSession(id: string, data: TransferSessionRequest): Promise<SessionDto> {
  const response = await apiClient.post<SessionDto>(`/sessions/${id}/transfer`, data);
  return response.data;
}

/**
 * Lấy lịch sử các chặng phiên thuộc cùng một hóa đơn.
 * GET /api/v1/sessions/order/{orderId}
 */
export async function listOrderSessions(orderId: string): Promise<SessionDto[]> {
  const response = await apiClient.get<SessionDto[]>(`/sessions/order/${orderId}`);
  return response.data;
}

