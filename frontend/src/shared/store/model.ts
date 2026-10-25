export type ResourceStatus = 'AVAILABLE' | 'OCCUPIED' | 'RESERVED' | 'MAINTENANCE';
export interface Branch { id: string; name: string; address: string }
export interface Resource { id: string; branchId: string; name: string; type: 'TABLE' | 'BILLIARDS' | 'KARAOKE'; zone: string; capacity: number; status: ResourceStatus; hourlyRate: number }
export interface Product { id: string; name: string; category: string; price: number; unit: string; active: boolean; color: string; icon: string }
export interface OrderItem { productId: string; name: string; price: number; quantity: number }
export type PaymentMethod = 'CASH' | 'CARD' | 'TRANSFER';
export interface Order { id: string; code: string; branchId: string; resourceId?: string; customer: string; createdAt: string; status: 'OPEN' | 'PENDING_PAYMENT' | 'COMPLETED' | 'CANCELLED'; items: OrderItem[]; timeCharge: number; taxRate?: number; paymentMethod?: PaymentMethod; paidAt?: string; cancelReason?: string }
export interface Session { id: string; branchId: string; resourceId: string; orderId: string; startedAt: string; endedAt?: string; status: 'ACTIVE' | 'COMPLETED' | 'CANCELLED'; hourlyRate: number; blockMinutes: number; minimumMinutes: number }
export interface Member { id: string; name: string; email: string; role: 'OWNER' | 'MANAGER' | 'CASHIER' | 'STAFF'; branchIds: string[]; active: boolean }
export interface Settings { businessName: string; phone: string; address: string; industry: 'MIXED' | 'FNB' | 'BILLIARDS' | 'KARAOKE'; hourlyRate: number; blockMinutes: number; minimumMinutes: number; taxRate: number }
export interface Activity { id: string; branchId: string; text: string; at: string }
export type FloorItemKind = 'RESOURCE' | 'WALL' | 'ENTRANCE' | 'COUNTER' | 'STAIRS' | 'RESTROOM' | 'LABEL';
export interface FloorPlanItem { id: string; kind: FloorItemKind; resourceId?: string; label: string; x: number; y: number; width: number; height: number; rotation: 0 | 90 | 180 | 270; shape: 'RECT' | 'ROUND' }
export interface FloorPlan { id: string; branchId: string; zone: string; width: number; height: number; items: FloorPlanItem[]; updatedAt: string }
export interface WorkspaceState { version: 1; branches: Branch[]; resources: Resource[]; products: Product[]; orders: Order[]; sessions: Session[]; members: Member[]; settings: Settings; activities: Activity[]; floorPlans?: FloorPlan[] }

export const money = (value: number) => new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(value);
export const shortTime = (value: string) => new Date(value).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
export function duration(start: string, end = new Date().toISOString()) { const mins = Math.max(0, Math.floor((+new Date(end) - +new Date(start)) / 60000)); return `${Math.floor(mins / 60).toString().padStart(2, '0')}:${(mins % 60).toString().padStart(2, '0')}`; }
export function orderTotal(order: Order) { const subtotal = order.items.reduce((sum, item) => sum + item.price * item.quantity, 0) + order.timeCharge; return Math.round(subtotal * (1 + (order.taxRate ?? 0) / 100)); }
export function sessionCharge(session: Session, end = session.endedAt ?? new Date().toISOString()) { const minutes = Math.max(session.minimumMinutes, (+new Date(end) - +new Date(session.startedAt)) / 60000); return Math.round(Math.ceil(minutes / session.blockMinutes) * session.blockMinutes * session.hourlyRate / 60); }
