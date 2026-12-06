import { apiClient } from '@/shared/api/apiClient';

export interface ResourceZone { id: string; name: string; sortOrder: number; version: number }
export interface ResourceZoneList { revision: number; zones: ResourceZone[] }

export async function listZones(branchId: string): Promise<ResourceZoneList> {
  return (await apiClient.get<ResourceZoneList>(`/branches/${branchId}/zones`)).data;
}
export async function createZone(branchId: string, name: string, revision: number): Promise<ResourceZoneList> {
  return (await apiClient.post<ResourceZoneList>(`/branches/${branchId}/zones`, { name, revision })).data;
}
export async function renameZone(branchId: string, zone: ResourceZone, name: string): Promise<void> {
  await apiClient.patch(`/branches/${branchId}/zones/${zone.id}`, { name, version: zone.version });
}
export async function reorderZones(branchId: string, zoneIds: string[], revision: number): Promise<ResourceZoneList> {
  return (await apiClient.put<ResourceZoneList>(`/branches/${branchId}/zones/order`, { zoneIds, revision })).data;
}
export async function deleteZone(branchId: string, zone: ResourceZone, revision: number): Promise<void> {
  await apiClient.delete(`/branches/${branchId}/zones/${zone.id}`, { params: { version: zone.version, revision } });
}
export async function assignZone(resourceId: string, zoneId: string | null, version: number): Promise<void> {
  await apiClient.put(`/resources/${resourceId}/zone`, { zoneId, version });
}
