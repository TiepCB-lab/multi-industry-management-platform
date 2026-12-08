import { apiClient } from "@/shared/api/apiClient";

export type OrderStatus = "OPEN" | "PENDING_PAYMENT" | "COMPLETED" | "CANCELLED";
export type PaymentMethod = "CASH" | "CARD" | "TRANSFER";

export interface OrderItemDto {
  id: string;
  catalogItemId: string;
  itemName: string;
  unitPrice: number;
  quantity: number;
  totalPrice: number;
}

export interface OrderDto {
  id: string;
  orderNumber: string;
  tenantId: string;
  branchId: string;
  resourceId?: string | null;
  sessionId?: string | null;
  customerName?: string | null;
  status: OrderStatus;
  items: OrderItemDto[];
  subtotal: number;
  timeCharge: number;
  taxAmount: number;
  discountAmount: number;
  totalAmount: number;
  payableAmount: number;
  roundingAdjustment: number;
  paymentMethod?: PaymentMethod | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateOrderRequest {
  branchId?: string;
  resourceId?: string;
  customerName?: string;
  notes?: string;
}

export interface AddItemRequest {
  catalogItemId: string;
  quantity: number;
}

export interface PaymentRequest {
  paymentMethod: PaymentMethod;
  amountPaid: number;
  notes?: string;
}

export interface PaymentResponseDto {
  paymentId: string;
  orderId: string;
  transactionReference: string;
  recordedAt: string;
  orderStatus: OrderStatus;
  resourceReleased: boolean;
}

/**
 * Tạo đơn hàng mới cho F&B hoặc mang đi.
 * POST /api/v1/orders
 */
export async function createOrder(data: CreateOrderRequest): Promise<OrderDto> {
  const response = await apiClient.post<OrderDto>("/orders", data);
  return response.data;
}

/**
 * Lấy thông tin chi tiết một đơn hàng theo ID.
 * GET /api/v1/orders/{id}
 */
export async function getOrder(orderId: string): Promise<OrderDto> {
  const response = await apiClient.get<OrderDto>(`/orders/${orderId}`);
  return response.data;
}

export interface ListOrdersOptions {
  status?: OrderStatus | "ALL";
  statuses?: OrderStatus[];
  from?: string;
  to?: string;
  q?: string;
  limit?: number;
}

/**
 * Lấy danh sách đơn hàng theo chi nhánh, trạng thái, khoảng ngày và tìm kiếm.
 * GET /api/v1/orders
 */
export async function listOrders(
  branchId?: string,
  statusOrOptions?: OrderStatus | "ALL" | ListOrdersOptions
): Promise<OrderDto[]> {
  const opts: ListOrdersOptions = typeof statusOrOptions === "string"
    ? { status: statusOrOptions }
    : (statusOrOptions ?? {});
  const params: Record<string, string> = {};
  if (branchId) params.branchId = branchId;
  if (opts.status && opts.status !== "ALL") params.status = opts.status;
  if (opts.statuses?.length) params.statuses = opts.statuses.join(",");
  if (opts.from) params.from = opts.from;
  if (opts.to) params.to = opts.to;
  if (opts.q?.trim()) params.q = opts.q.trim();
  if (opts.limit) params.limit = String(opts.limit);

  const response = await apiClient.get<OrderDto[]>("/orders", { params });
  return response.data;
}

/**
 * Thêm món ăn / đồ uống / dịch vụ vào đơn hàng.
 * POST /api/v1/orders/{id}/items
 */
export async function addItemToOrder(orderId: string, item: AddItemRequest): Promise<OrderDto> {
  const response = await apiClient.post<OrderDto>(`/orders/${orderId}/items`, item);
  return response.data;
}

/**
 * Cập nhật số lượng của một món trong đơn hàng.
 * PUT /api/v1/orders/{id}/items/{itemId}
 */
export async function updateItemQuantity(
  orderId: string,
  itemId: string,
  quantity: number
): Promise<OrderDto> {
  const response = await apiClient.put<OrderDto>(`/orders/${orderId}/items/${itemId}`, { quantity });
  return response.data;
}

/**
 * Xóa một món ra khỏi đơn hàng.
 * DELETE /api/v1/orders/{id}/items/{itemId}
 */
export async function removeItemFromOrder(orderId: string, itemId: string): Promise<OrderDto> {
  const response = await apiClient.delete<OrderDto>(`/orders/${orderId}/items/${itemId}`);
  return response.data;
}

/**
 * Chốt đơn hàng để chuẩn bị thanh toán (chuyển sang trạng thái PENDING_PAYMENT).
 * POST /api/v1/orders/{id}/checkout
 */
export async function checkoutOrder(orderId: string): Promise<OrderDto> {
  const response = await apiClient.post<OrderDto>(`/orders/${orderId}/checkout`);
  return response.data;
}

/**
 * Ghi nhận thanh toán mô phỏng cho đơn hàng kèm Idempotency-Key chống thanh toán trùng lặp.
 * POST /api/v1/orders/{id}/payments
 */
export async function recordPayment(
  orderId: string,
  payment: PaymentRequest,
  idempotencyKey?: string
): Promise<PaymentResponseDto> {
  const key = idempotencyKey || `pay-${orderId}-${Date.now()}`;
  const response = await apiClient.post<PaymentResponseDto>(`/orders/${orderId}/payments`, payment, {
    headers: {
      "Idempotency-Key": key,
    },
  });
  return response.data;
}

/**
 * Hủy đơn hàng với lý do hủy.
 * POST /api/v1/orders/{id}/cancel
 */
export async function cancelOrder(orderId: string, reason: string): Promise<OrderDto> {
  const response = await apiClient.post<OrderDto>(`/orders/${orderId}/cancel`, { reason });
  return response.data;
}

export interface ReceiptLineItemDto {
  id: string;
  itemName: string;
  unitPrice: number;
  quantity: number;
  totalPrice: number;
}

export interface ReceiptSessionItemDto {
  sessionId: string;
  resourceId: string;
  resourceName?: string | null;
  startTime: string;
  endTime?: string | null;
  durationMinutes: number;
  timeCharge: number;
}

export interface ReceiptPaymentItemDto {
  paymentId: string;
  paymentMethod: PaymentMethod;
  paymentStatus: string;
  amountPaid: number;
  transactionReference?: string | null;
  recordedAt: string;
  recordedBy?: string | null;
}

export interface OrderReceiptDto {
  receiptNumber: string;
  receiptType: "OFFICIAL" | "PROVISIONAL";
  issuedAt: string;
  orderId: string;
  orderNumber: string;
  orderStatus: OrderStatus;
  businessName?: string | null;
  industryType?: string | null;
  branchName?: string | null;
  branchAddress?: string | null;
  branchPhone?: string | null;
  resourceName?: string | null;
  items: ReceiptLineItemDto[];
  sessions: ReceiptSessionItemDto[];
  subtotal: number;
  timeCharge: number;
  taxAmount: number;
  discountAmount: number;
  totalAmount: number;
  payableAmount: number;
  roundingAdjustment: number;
  payment?: ReceiptPaymentItemDto | null;
  createdBy?: string | null;
  createdAt: string;
  updatedAt: string;
}

/**
 * Lấy dữ liệu hóa đơn thanh toán hoặc phiếu tạm tính cho đơn hàng.
 * GET /api/v1/orders/{id}/receipt
 */
export async function getOrderReceipt(orderId: string): Promise<OrderReceiptDto> {
  const response = await apiClient.get<OrderReceiptDto>(`/orders/${orderId}/receipt`);
  return response.data;
}

/**
 * Đổi bàn cho đơn hàng F&B đang phục vụ.
 * POST /api/v1/orders/{id}/transfer-resource
 */
export async function transferOrderResource(orderId: string, targetResourceId: string): Promise<OrderDto> {
  const response = await apiClient.post<OrderDto>(`/orders/${orderId}/transfer-resource`, { targetResourceId });
  return response.data;
}

