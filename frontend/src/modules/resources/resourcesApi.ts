import { apiClient } from "@/shared/api/apiClient";

export type ResourceType = "TABLE_FNB" | "TABLE_BILLIARDS" | "ROOM_KARAOKE";
export type ResourceStatus = "AVAILABLE" | "OCCUPIED" | "RESERVED" | "MAINTENANCE";

export async function getAllowedResourceType(): Promise<ResourceType> {
  const { data } = await apiClient.get<{ resourceType: ResourceType }>("/resources/allowed-type");
  if (!["TABLE_FNB", "TABLE_BILLIARDS", "ROOM_KARAOKE"].includes(data.resourceType)) {
    throw new Error("Loại bàn/phòng của doanh nghiệp không được hỗ trợ");
  }
  return data.resourceType;
}

export interface OperationalResourceDto {
  id: string;
  tenantId: string;
  branchId: string;
  zoneId?: string | null;
  code: string;
  name: string;
  resourceType: ResourceType;
  capacity: number;
  status: ResourceStatus;
  pricingPolicyId?: string | null;
  currentSessionId?: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface ResourceRequest {
  branchId: string;
  code: string;
  name: string;
  resourceType: ResourceType;
  capacity: number;
  status: ResourceStatus;
  pricingPolicyId?: string;
}

export interface ResourceOperationalView {
  serverTime: string;
  resources: { resourceId: string; state: ResourceStatus | 'PENDING_PAYMENT' | 'INCONSISTENT'; orderId: string | null; sessionId: string | null; startTime: string | null }[];
}

export async function getOperationalView(branchId: string): Promise<ResourceOperationalView> {
  const { data } = await apiClient.get<ResourceOperationalView>(`/branches/${branchId}/resource-operational-view`);
  return data;
}

/**
 * Lấy danh sách tài nguyên vận hành (bàn/phòng) của một chi nhánh.
 * GET /api/v1/resources?branchId={branchId}&status={status}&resourceType={resourceType}
 */
export async function listResources(
  branchId: string,
  status?: ResourceStatus,
  resourceType?: ResourceType
): Promise<OperationalResourceDto[]> {
  const params: Record<string, string> = { branchId };
  if (status) params.status = status;
  if (resourceType) params.resourceType = resourceType;

  const response = await apiClient.get<OperationalResourceDto[]>("/resources", { params });
  return response.data;
}

/**
 * Lấy thông tin chi tiết một tài nguyên vận hành theo ID.
 * GET /api/v1/resources/{id}
 */
export async function getResource(id: string): Promise<OperationalResourceDto> {
  const response = await apiClient.get<OperationalResourceDto>(`/resources/${id}`);
  return response.data;
}

/**
 * Tạo mới một bàn/phòng vận hành (Yêu cầu BUSINESS_OWNER hoặc BRANCH_MANAGER).
 * POST /api/v1/resources
 */
export async function createResource(data: ResourceRequest): Promise<OperationalResourceDto> {
  const response = await apiClient.post<OperationalResourceDto>("/resources", data);
  return response.data;
}

/**
 * Cập nhật thông tin bàn/phòng (Yêu cầu BUSINESS_OWNER hoặc BRANCH_MANAGER).
 * PUT /api/v1/resources/{id}
 */
export async function updateResource(id: string, data: ResourceRequest): Promise<OperationalResourceDto> {
  const response = await apiClient.put<OperationalResourceDto>(`/resources/${id}`, data);
  return response.data;
}

/**
 * Xóa một bàn/phòng không có lịch sử phiên hoặc đơn hàng.
 * DELETE /api/v1/resources/{id}
 */
export async function deleteResource(id: string): Promise<void> {
  await apiClient.delete(`/resources/${id}`);
}

