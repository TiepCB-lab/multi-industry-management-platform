import { apiClient } from '@/shared/api/apiClient';
import type { FloorPlanItem } from '@/shared/store/model';

export interface ServerFloorPlan {
  zoneId: string;
  width: number;
  height: number;
  schemaVersion: number;
  version: number;
  items: FloorPlanItem[];
  updatedAt: string;
}
export async function getFloorPlan(branchId: string, zoneId: string): Promise<ServerFloorPlan | null> {
  try {
    return (await apiClient.get<ServerFloorPlan>(`/branches/${branchId}/floor-plans/${zoneId}`)).data;
  } catch (error) {
    if (error instanceof Error && (error.cause as { code?: string } | undefined)?.code === 'FLOOR_PLAN_NOT_FOUND') return null;
    throw error;
  }
}
export async function saveFloorPlan(branchId: string, zoneId: string, value: Omit<ServerFloorPlan, 'zoneId' | 'updatedAt' | 'version'> & { version: number | null }): Promise<ServerFloorPlan> {
  return (await apiClient.put<ServerFloorPlan>(`/branches/${branchId}/floor-plans/${zoneId}`, value)).data;
}
export async function deleteFloorPlan(branchId: string, zoneId: string, version: number): Promise<void> {
  await apiClient.delete(`/branches/${branchId}/floor-plans/${zoneId}`, { params: { version } });
}
