import { apiClient } from '@/shared/api/apiClient';

export type CustomerIndustryType = 'FNB_RESTAURANT' | 'ENTERTAINMENT_BILLIARDS' | 'ENTERTAINMENT_KARAOKE';
export type IndustryType = CustomerIndustryType | 'ENTERTAINMENT';
export type TenantStatus = 'ACTIVE' | 'SUSPENDED' | 'CLOSED';

export interface PageResponse<T> {
  items: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface AdminDashboard {
  totalTenants: number;
  activeTenants: number;
  suspendedTenants: number;
  closedTenants: number;
  tenantsByIndustry: Record<string, number>;
  totalOwners: number;
  activeOwners: number;
  inactiveOwners: number;
  lockedOwners: number;
  totalBranches: number;
  activeBranches: number;
  recentAuditCount24h: number;
}

export interface AdminTenantSummary {
  id: string;
  code: string;
  name: string;
  industryType: IndustryType;
  status: TenantStatus;
  createdAt: string;
  branchCount: number;
  ownerCount: number;
  primaryOwnerUsername: string | null;
  primaryOwnerFullName: string | null;
}

export interface AdminOwnerSummary {
  id: string;
  tenantId: string;
  tenantCode: string;
  tenantName: string;
  username: string;
  fullName: string;
  email: string | null;
  status: string;
  mustChangePassword: boolean;
  locked: boolean;
  lockedUntil: string | null;
  createdAt: string;
}

export interface AdminTenantDetail {
  id: string;
  code: string;
  name: string;
  industryType: IndustryType;
  status: TenantStatus;
  createdAt: string;
  updatedAt: string;
  branchCount: number;
  owners: AdminOwnerSummary[];
}

export interface ProvisionTenantPayload {
  code: string;
  name: string;
  industryType: CustomerIndustryType;
  ownerFullName: string;
  ownerUsername: string;
  ownerEmail?: string;
  ownerPassword: string;
}

export interface AdminAuditEntry {
  id: string;
  actorUserId: string | null;
  actorUsername: string | null;
  targetTenantId: string | null;
  targetType: string;
  targetId: string | null;
  action: string;
  outcome: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface AdminHealth {
  status: string;
  databaseStatus: string;
  appliedMigrations: number;
  latestMigrationVersion: string;
  uptimeSeconds: number;
  checkedAt: string;
}

export const INDUSTRY_LABELS: Record<string, string> = {
  FNB_RESTAURANT: 'Nhà hàng / F&B',
  ENTERTAINMENT_BILLIARDS: 'Bi-a',
  ENTERTAINMENT_KARAOKE: 'Karaoke',
  ENTERTAINMENT: 'Giải trí (cũ)',
};

export const TENANT_STATUS_LABELS: Record<string, { label: string; tone: 'green' | 'amber' | 'neutral' }> = {
  ACTIVE: { label: 'Đang hoạt động', tone: 'green' },
  SUSPENDED: { label: 'Tạm đình chỉ', tone: 'amber' },
  CLOSED: { label: 'Đã đóng', tone: 'neutral' },
};

export const AUDIT_ACTION_LABELS: Record<string, string> = {
  TENANT_PROVISION: 'Tạo doanh nghiệp & Owner',
  TENANT_UPDATE: 'Cập nhật doanh nghiệp',
  TENANT_SUSPEND: 'Đình chỉ doanh nghiệp',
  TENANT_ACTIVATE: 'Kích hoạt lại doanh nghiệp',
  OWNER_PROVISION: 'Cấp tài khoản Owner',
  OWNER_UPDATE: 'Cập nhật Owner',
  OWNER_DEACTIVATE: 'Vô hiệu hóa Owner',
  OWNER_ACTIVATE: 'Kích hoạt lại Owner',
  OWNER_RESET_PASSWORD: 'Đặt lại mật khẩu Owner',
  OWNER_UNLOCK: 'Mở khóa tài khoản Owner',
  ADMIN_ACCESS_DENIED: 'Truy cập trái phép khu vực Admin',
};

export function formatAdminDate(iso: string | null | undefined): string {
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

export async function getAdminDashboard(): Promise<AdminDashboard> {
  return (await apiClient.get<AdminDashboard>('/admin/dashboard')).data;
}

export async function listAdminTenants(params: {
  search?: string;
  industry?: string;
  status?: string;
  page?: number;
  size?: number;
}): Promise<PageResponse<AdminTenantSummary>> {
  const clean: Record<string, string | number> = {
    page: params.page ?? 0,
    size: params.size ?? 15,
  };
  if (params.search?.trim()) clean.search = params.search.trim();
  if (params.industry) clean.industry = params.industry;
  if (params.status) clean.status = params.status;
  return (await apiClient.get<PageResponse<AdminTenantSummary>>('/admin/tenants', { params: clean })).data;
}

export async function getAdminTenant(id: string): Promise<AdminTenantDetail> {
  return (await apiClient.get<AdminTenantDetail>(`/admin/tenants/${id}`)).data;
}

export async function provisionTenant(payload: ProvisionTenantPayload): Promise<{ tenant: AdminTenantDetail; owner: AdminOwnerSummary }> {
  return (await apiClient.post('/admin/tenants', payload)).data;
}

export async function updateAdminTenant(id: string, name: string): Promise<AdminTenantDetail> {
  return (await apiClient.patch<AdminTenantDetail>(`/admin/tenants/${id}`, { name })).data;
}

export async function suspendAdminTenant(id: string): Promise<AdminTenantDetail> {
  return (await apiClient.post<AdminTenantDetail>(`/admin/tenants/${id}/suspend`)).data;
}

export async function activateAdminTenant(id: string): Promise<AdminTenantDetail> {
  return (await apiClient.post<AdminTenantDetail>(`/admin/tenants/${id}/activate`)).data;
}

export async function provisionTenantOwner(
  tenantId: string,
  payload: { fullName: string; username: string; email?: string; password: string }
): Promise<AdminOwnerSummary> {
  return (await apiClient.post<AdminOwnerSummary>(`/admin/tenants/${tenantId}/owners`, payload)).data;
}

export async function listAdminOwners(params: {
  search?: string;
  status?: string;
  tenantId?: string;
  page?: number;
  size?: number;
}): Promise<PageResponse<AdminOwnerSummary>> {
  const clean: Record<string, string | number> = {
    page: params.page ?? 0,
    size: params.size ?? 15,
  };
  if (params.search?.trim()) clean.search = params.search.trim();
  if (params.status) clean.status = params.status;
  if (params.tenantId) clean.tenantId = params.tenantId;
  return (await apiClient.get<PageResponse<AdminOwnerSummary>>('/admin/owners', { params: clean })).data;
}

export async function updateAdminOwner(id: string, payload: { fullName: string; email?: string }): Promise<AdminOwnerSummary> {
  return (await apiClient.patch<AdminOwnerSummary>(`/admin/owners/${id}`, payload)).data;
}

export async function deactivateAdminOwner(id: string): Promise<AdminOwnerSummary> {
  return (await apiClient.post<AdminOwnerSummary>(`/admin/owners/${id}/deactivate`)).data;
}

export async function activateAdminOwner(id: string): Promise<AdminOwnerSummary> {
  return (await apiClient.post<AdminOwnerSummary>(`/admin/owners/${id}/activate`)).data;
}

export async function resetAdminOwnerPassword(id: string, newPassword: string): Promise<void> {
  await apiClient.post(`/admin/owners/${id}/reset-password`, { newPassword });
}

export async function unlockAdminOwner(id: string): Promise<AdminOwnerSummary> {
  return (await apiClient.post<AdminOwnerSummary>(`/admin/owners/${id}/unlock`)).data;
}

export async function listAdminAudit(params: {
  action?: string;
  outcome?: string;
  tenantId?: string;
  page?: number;
  size?: number;
}): Promise<PageResponse<AdminAuditEntry>> {
  const clean: Record<string, string | number> = {
    page: params.page ?? 0,
    size: params.size ?? 20,
  };
  if (params.action) clean.action = params.action;
  if (params.outcome) clean.outcome = params.outcome;
  if (params.tenantId) clean.tenantId = params.tenantId;
  return (await apiClient.get<PageResponse<AdminAuditEntry>>('/admin/audit', { params: clean })).data;
}

export async function getAdminHealth(): Promise<AdminHealth> {
  return (await apiClient.get<AdminHealth>('/admin/health')).data;
}
