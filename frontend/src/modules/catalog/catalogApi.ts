import { apiClient } from "@/shared/api/apiClient";

export type ItemType = "PRODUCT" | "SERVICE";

export interface CatalogItemDto {
  id: string;
  tenantId: string;
  code: string;
  name: string;
  category: string;
  unit: string;
  basePrice: number;
  itemType: ItemType;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CatalogItemRequest {
  code: string;
  name: string;
  category: string;
  unit: string;
  basePrice: number;
  itemType: ItemType;
  isActive: boolean;
}

/**
 * Lấy danh sách mặt hàng / dịch vụ của tenant hiện tại.
 * GET /api/v1/catalog/items
 */
export async function listCatalogItems(): Promise<CatalogItemDto[]> {
  const response = await apiClient.get<CatalogItemDto[]>("/catalog/items");
  return response.data;
}

/**
 * Lấy thông tin chi tiết một mặt hàng theo ID.
 * GET /api/v1/catalog/items/{id}
 */
export async function getCatalogItem(id: string): Promise<CatalogItemDto> {
  const response = await apiClient.get<CatalogItemDto>(`/catalog/items/${id}`);
  return response.data;
}

/**
 * Tạo mới mặt hàng hoặc dịch vụ trong danh mục (Yêu cầu vai trò BUSINESS_OWNER).
 * POST /api/v1/catalog/items
 */
export async function createCatalogItem(data: CatalogItemRequest): Promise<CatalogItemDto> {
  const response = await apiClient.post<CatalogItemDto>("/catalog/items", data);
  return response.data;
}

/**
 * Cập nhật thông tin mặt hàng trong danh mục.
 * PUT /api/v1/catalog/items/{id}
 */
export async function updateCatalogItem(id: string, data: CatalogItemRequest): Promise<CatalogItemDto> {
  const response = await apiClient.put<CatalogItemDto>(`/catalog/items/${id}`, data);
  return response.data;
}

/**
 * Ngưng hoạt động (deactivate) mặt hàng trong danh mục.
 * DELETE /api/v1/catalog/items/{id}
 */
export async function deactivateCatalogItem(id: string): Promise<void> {
  await apiClient.delete(`/catalog/items/${id}`);
}

export async function deleteCatalogItemPermanently(id: string): Promise<void> {
  await apiClient.delete(`/catalog/items/${id}/permanent`);
}

