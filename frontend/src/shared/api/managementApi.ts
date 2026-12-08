import { apiClient } from './apiClient';

import type { CurrentUser } from '@/modules/auth/authApi';
export interface DashboardSummary {
  revenue: number;
  completed: number;
  occupied: number;
  resources: number;
  pending: number;
  fetchedAt: string;
  cashRevenue?: number;
  cashCount?: number;
  transferRevenue?: number;
  transferCount?: number;
  cardRevenue?: number;
  cardCount?: number;
}
export interface PricingPolicy { id: string; name: string }
export interface TimePricingPolicy extends PricingPolicy { unitDurationMinutes: number; minimumDurationMinutes: number; ratePerUnit: number; roundingMode: 'CEILING' | 'FLOOR' | 'HALF_UP' | 'PRORATED'; active: boolean }
export type TimePricingInput = Omit<TimePricingPolicy, 'id' | 'active'>;
export interface FsmRule { from: string; event: string; to: string }
export interface ConfigurationData {
  enabledModules: Record<string, boolean>;
  resourceTypes: Array<{ code: string; supportsSession: boolean; defaultPricingPolicyId?: string }>;
  fsmRules: FsmRule[];
  [key: string]: unknown;
}
export interface Configuration { id: string; version: string; activatedAt: string | null; schemaData: string }
export interface Branch { id: string; code: string; name: string; address: string | null; phone: string | null; isActive: boolean }
export type BranchInput = { code: string; name: string; address: string; phone: string; isActive: boolean };

export const getProfile = async () => (await apiClient.get<CurrentUser>('/auth/me')).data;
export const getTenant = async (tenantId: string) => (await apiClient.get<{ name: string; industryType: string }>(`/tenants/${tenantId}`)).data;
export const getBranches = async () => (await apiClient.get<Branch[]>('/branches')).data;
export const getMyBranches = async () => (await apiClient.get<Array<Pick<Branch, 'id' | 'name'>>>('/branches/mine')).data;
export const createBranch = async (data: BranchInput) => (await apiClient.post<Branch>('/branches', data)).data;
export const updateBranch = async (id: string, data: BranchInput) => (await apiClient.put<Branch>(`/branches/${id}`, data)).data;
export const getDashboard = async (branchId: string) => (await apiClient.get<DashboardSummary>('/analytics/dashboard', { params: { branchId } })).data;
export const getPolicies = async () => (await apiClient.get<PricingPolicy[]>('/configurations/pricing-policies')).data;
export const listTimePricingPolicies = async () => (await apiClient.get<TimePricingPolicy[]>('/pricing-policies')).data;
export const saveTimePricingPolicy = async (data: TimePricingInput, id?: string) => (id ? await apiClient.put<TimePricingPolicy>(`/pricing-policies/${id}`, data) : await apiClient.post<TimePricingPolicy>('/pricing-policies', data)).data;
export const setTimePricingPolicyStatus = async (id: string, active: boolean) => (await apiClient.patch<TimePricingPolicy>(`/pricing-policies/${id}/status`, { active })).data;
export const deleteTimePricingPolicy = async (id: string) => { await apiClient.delete(`/pricing-policies/${id}`); };
export async function getActiveConfiguration(): Promise<Configuration | null> {
  try { return (await apiClient.get<Configuration>('/configurations/active')).data; }
  catch (error) {
    if (error instanceof Error && (error.cause as { status?: number } | undefined)?.status === 404) return null;
    throw error;
  }
}
export async function activateTemplate(schemaData: ConfigurationData, expectedActiveId: string | null) {
  const version = `v${Date.now()}.0`;
  const draft = await apiClient.post<Configuration>('/configurations/drafts', { version, schemaData });
  try { return (await apiClient.post<Configuration>(`/configurations/${draft.data.id}/activate`, null,
    { headers: { 'X-Expected-Configuration': expectedActiveId ?? 'none' } })).data; }
  catch (error) { throw new Error(`Đã tạo bản nháp ${version}, nhưng kích hoạt thất bại: ${error instanceof Error ? error.message : 'lỗi không xác định'}`); }
}
