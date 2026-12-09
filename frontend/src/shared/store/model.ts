export type ResourceStatus = 'AVAILABLE' | 'OCCUPIED' | 'RESERVED' | 'MAINTENANCE';
export interface Resource { id: string; branchId: string; name: string; type: 'TABLE' | 'BILLIARDS' | 'KARAOKE'; zone: string; capacity: number; status: ResourceStatus; hourlyRate: number }
export type FloorItemKind = 'RESOURCE' | 'WALL' | 'ENTRANCE' | 'COUNTER' | 'STAIRS' | 'RESTROOM' | 'LABEL';
export interface FloorPlanItem { id: string; kind: FloorItemKind; resourceId?: string; label: string; x: number; y: number; width: number; height: number; rotation: 0 | 90 | 180 | 270; shape: 'RECT' | 'ROUND' }
export interface FloorPlan { id: string; branchId: string; zone: string; width: number; height: number; items: FloorPlanItem[]; updatedAt: string }
