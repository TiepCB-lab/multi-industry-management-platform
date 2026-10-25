import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { createSeed } from './seed';
import { orderTotal, sessionCharge, type WorkspaceState, type Resource, type ResourceStatus, type Product, type Member, type Settings, type PaymentMethod, type Order, type FloorPlan } from './model';
import { validateFloorPlan } from '@/shared/lib/floorPlan';
export * from './model';

const STORAGE_KEY = 'mimp.workspace.demo.v1';
const BRANCH_KEY = 'mimp.workspace.branch';
function restore(): WorkspaceState {
  try { const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as WorkspaceState | null; if (saved?.version === 1 && saved.branches?.length && Array.isArray(saved.orders) && Array.isArray(saved.resources) && Array.isArray(saved.sessions) && Array.isArray(saved.products) && Array.isArray(saved.members) && Array.isArray(saved.activities) && saved.settings) return saved; } catch { /* Unavailable or old demo storage starts a fresh workspace. */ }
  return createSeed();
}
function useWorkspaceState() {
  const [state, setState] = useState(restore);
  const stateRef = useRef(state);
  const [branchId, setBranch] = useState(() => { try { return localStorage.getItem(BRANCH_KEY) ?? 'central'; } catch { return 'central'; } });
  const [toast, setToast] = useState<{ id: number; message: string } | null>(null);
  const [storageWarning, setStorageWarning] = useState(false);
  const notify = useCallback((message: string) => setToast({ id: Date.now(), message }), []);
  useEffect(() => { if (!toast) return; const timer = window.setTimeout(() => setToast(null), 4500); return () => window.clearTimeout(timer); }, [toast]);
  useEffect(() => { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); setStorageWarning(false); } catch { setStorageWarning(true); } }, [state]);
  const branch = state.branches.find((item) => item.id === branchId) ?? state.branches[0];
  const activeBranch = branch.id;
  const setBranchId = (id: string) => { if (!state.branches.some((b) => b.id === id)) return; setBranch(id); try { localStorage.setItem(BRANCH_KEY, id); } catch { setStorageWarning(true); } };
  const commit = <T,>(operation: (draft: WorkspaceState) => T): T | undefined => {
    try { const draft = structuredClone(stateRef.current); const result = operation(draft); stateRef.current = draft; setState(draft); return result; }
    catch (error) { notify(error instanceof Error ? error.message : 'Không thể thực hiện thao tác.'); return undefined; }
  };
  const activity = (draft: WorkspaceState, text: string) => { draft.activities.unshift({ id: crypto.randomUUID(), branchId: activeBranch, text, at: new Date().toISOString() }); draft.activities = draft.activities.slice(0, 50); };
  const getOrder = (draft: WorkspaceState, id: string) => { const order = draft.orders.find((item) => item.id === id && item.branchId === activeBranch); if (!order) throw new Error('Không tìm thấy đơn hàng trong chi nhánh này.'); return order; };
  const newOrder = (draft: WorkspaceState, customer = 'Khách lẻ', resourceId?: string): Order => {
    const id = crypto.randomUUID();
    const order: Order = { id, code: `DH-${String(Date.now()).slice(-7)}-${id.slice(0, 3).toUpperCase()}`, branchId: activeBranch, resourceId, customer: customer.trim() || 'Khách lẻ', createdAt: new Date().toISOString(), status: 'OPEN', items: [], timeCharge: 0, taxRate: draft.settings.taxRate };
    draft.orders.unshift(order); return order;
  };
  const actions = {
    saveFloorPlan(plan: FloorPlan) {
      return commit((draft) => {
        if (plan.branchId !== activeBranch) throw new Error('Chỉ lưu sơ đồ của chi nhánh đang làm việc.');
        const error = validateFloorPlan(plan, draft.resources);
        if (error) throw new Error(error);
        const saved = { ...structuredClone(plan), updatedAt: new Date().toISOString() };
        draft.floorPlans ??= [];
        const index = draft.floorPlans.findIndex((item) => item.branchId === activeBranch && item.zone === plan.zone);
        if (index < 0) draft.floorPlans.push(saved); else draft.floorPlans[index] = saved;
        activity(draft, `Lưu sơ đồ mặt bằng · ${plan.zone}`);
        notify('Đã lưu bố trí bàn/phòng cho khu vực này');
        return true;
      }) ?? false;
    },
    startResource(resourceId: string, customer?: string) {
      return commit((draft) => { const resource = draft.resources.find((item) => item.id === resourceId && item.branchId === activeBranch); if (!resource || !['AVAILABLE', 'RESERVED'].includes(resource.status)) throw new Error('Bàn/phòng này hiện không sẵn sàng.');
        const order = newOrder(draft, customer, resourceId); resource.status = 'OCCUPIED';
        if (resource.type !== 'TABLE') draft.sessions.unshift({ id: crypto.randomUUID(), branchId: activeBranch, resourceId, orderId: order.id, startedAt: order.createdAt, status: 'ACTIVE', hourlyRate: resource.hourlyRate, blockMinutes: draft.settings.blockMinutes, minimumMinutes: draft.settings.minimumMinutes });
        activity(draft, `Mở phục vụ ${resource.name}`); notify(`Đã mở ${resource.name}`); return order.id;
      });
    },
    createOrder(customer?: string) { return commit((draft) => { const order = newOrder(draft, customer); activity(draft, `Tạo đơn mang đi ${order.code}`); notify('Đã tạo đơn mang đi'); return order.id; }) ?? ''; },
    addItem(orderId: string, productId: string) { commit((draft) => { const order = getOrder(draft, orderId); if (order.status !== 'OPEN') throw new Error('Đơn hàng đã chốt, không thể thay đổi món.'); const product = draft.products.find((p) => p.id === productId && p.active); if (!product) throw new Error('Sản phẩm đang ngừng bán.'); const item = order.items.find((i) => i.productId === productId); if (item) { if (item.quantity >= 999) throw new Error('Tối đa 999 đơn vị mỗi món.'); item.quantity++; } else order.items.push({ productId, name: product.name, price: product.price, quantity: 1 }); }); },
    changeQuantity(orderId: string, productId: string, quantity: number) { commit((draft) => { const order = getOrder(draft, orderId); if (order.status !== 'OPEN') throw new Error('Đơn hàng đã chốt.'); if (!Number.isInteger(quantity) || quantity < 0 || quantity > 999) throw new Error('Số lượng cần từ 0 đến 999.'); const item = order.items.find((i) => i.productId === productId); if (item) item.quantity = quantity; order.items = order.items.filter((i) => i.quantity > 0); }); },
    checkout(orderId: string) { return commit((draft) => { const order = getOrder(draft, orderId); if (order.status !== 'OPEN') throw new Error('Chỉ có thể chốt đơn đang phục vụ.'); const session = draft.sessions.find((s) => s.orderId === order.id && s.status === 'ACTIVE'); if (session) { session.endedAt = new Date().toISOString(); session.status = 'COMPLETED'; order.timeCharge = sessionCharge(session); } if (orderTotal(order) <= 0) throw new Error('Thêm ít nhất một món trước khi thanh toán.'); order.status = 'PENDING_PAYMENT'; activity(draft, `Chốt đơn ${order.code}, chờ thanh toán`); notify('Đã chốt đơn. Bàn được giải phóng khi thanh toán thành công.'); return true; }) ?? false; },
    payOrder(orderId: string, method: PaymentMethod) { return commit((draft) => { const order = getOrder(draft, orderId); if (order.status !== 'PENDING_PAYMENT') throw new Error('Đơn này chưa chốt hoặc đã thanh toán.'); if (!['CASH', 'CARD', 'TRANSFER'].includes(method)) throw new Error('Phương thức không hợp lệ.'); order.status = 'COMPLETED'; order.paymentMethod = method; order.paidAt = new Date().toISOString(); const resource = draft.resources.find((r) => r.id === order.resourceId); if (resource) resource.status = 'AVAILABLE'; activity(draft, `Thanh toán mẫu thành công · ${order.code}`); notify('Thanh toán mô phỏng thành công'); return true; }) ?? false; },
    cancelOrder(orderId: string, reason: string) { return commit((draft) => { const order = getOrder(draft, orderId); if (!['OPEN', 'PENDING_PAYMENT'].includes(order.status)) throw new Error('Đơn hàng không thể hủy.'); if (!reason.trim()) throw new Error('Vui lòng nhập lý do hủy.'); order.status = 'CANCELLED'; order.cancelReason = reason.trim(); const session = draft.sessions.find((s) => s.orderId === orderId && s.status === 'ACTIVE'); if (session) { session.status = 'CANCELLED'; session.endedAt = new Date().toISOString(); } const resource = draft.resources.find((r) => r.id === order.resourceId); if (resource) resource.status = 'AVAILABLE'; activity(draft, `Hủy ${order.code}: ${reason.trim()}`); notify('Đã hủy đơn mẫu'); return true; }) ?? false; },
    setResourceStatus(id: string, status: ResourceStatus) { commit((draft) => { const resource = draft.resources.find((r) => r.id === id && r.branchId === activeBranch); if (!resource) throw new Error('Không tìm thấy tài nguyên.'); if (resource.status === 'OCCUPIED' || status === 'OCCUPIED') throw new Error('Hãy xử lý phiên hoặc đơn hàng của bàn trước.'); const allowed: Record<string, string[]> = { AVAILABLE: ['RESERVED', 'MAINTENANCE'], RESERVED: ['AVAILABLE'], MAINTENANCE: ['AVAILABLE'] }; if (!allowed[resource.status]?.includes(status)) throw new Error('Chuyển trạng thái không hợp lệ.'); resource.status = status; activity(draft, `Cập nhật trạng thái ${resource.name}`); notify('Đã cập nhật trạng thái'); }); },
    addResource(resource: Omit<Resource, 'id' | 'branchId'>) { return commit((draft) => { if (!resource.name.trim() || resource.capacity < 1 || resource.hourlyRate < 0) throw new Error('Kiểm tra tên, sức chứa và giá giờ.'); if (draft.resources.some((r) => r.branchId === activeBranch && r.name.toLowerCase() === resource.name.trim().toLowerCase())) throw new Error('Tên bàn/phòng đã tồn tại.'); draft.resources.push({ ...resource, name: resource.name.trim(), status: 'AVAILABLE', id: crypto.randomUUID(), branchId: activeBranch }); activity(draft, `Thêm ${resource.name}`); notify('Đã thêm bàn/phòng'); return true; }) ?? false; },
    saveProduct(product: Product) { commit((draft) => { if (!product.name.trim() || !Number.isFinite(product.price) || product.price < 0) throw new Error('Tên và giá sản phẩm không hợp lệ.'); const index = draft.products.findIndex((p) => p.id === product.id); if (index >= 0) draft.products[index] = product; else draft.products.push(product); activity(draft, `Cập nhật danh mục: ${product.name}`); notify('Đã lưu sản phẩm'); }); },
    deleteProduct(id: string) { commit((draft) => { const product = draft.products.find((p) => p.id === id); if (product) product.active = false; notify('Đã ngừng bán sản phẩm; lịch sử đơn hàng được giữ lại'); }); },
    saveMember(member: Member) { commit((draft) => { if (!member.name.trim() || !member.email.includes('@') || !member.branchIds.length) throw new Error('Kiểm tra thông tin và chi nhánh nhân viên.'); if (draft.members.some((m) => m.id !== member.id && m.email.toLowerCase() === member.email.toLowerCase())) throw new Error('Email đã được sử dụng.'); const owners = draft.members.filter((m) => m.id !== member.id && m.role === 'OWNER' && m.active); if (!owners.length && !(member.role === 'OWNER' && member.active)) throw new Error('Cần giữ ít nhất một chủ doanh nghiệp hoạt động.'); const index = draft.members.findIndex((m) => m.id === member.id); if (index >= 0) draft.members[index] = member; else draft.members.push(member); activity(draft, `Cập nhật nhân sự: ${member.name}`); notify('Đã lưu nhân viên mẫu'); }); },
    saveSettings(settings: Settings) { commit((draft) => { if (!settings.businessName.trim() || !Number.isFinite(settings.hourlyRate) || settings.hourlyRate < 0 || !Number.isFinite(settings.blockMinutes) || settings.blockMinutes < 1 || !Number.isFinite(settings.minimumMinutes) || settings.minimumMinutes < 0 || !Number.isFinite(settings.taxRate) || settings.taxRate < 0 || settings.taxRate > 100) throw new Error('Vui lòng kiểm tra thông số cấu hình.'); draft.settings = settings; activity(draft, 'Lưu cấu hình doanh nghiệp mẫu'); notify('Đã lưu cấu hình cho các đơn và phiên mới'); }); },
    addBranch(branchData: { name: string; address: string }) { commit((draft) => { if (!branchData.name.trim()) throw new Error('Vui lòng nhập tên chi nhánh.'); draft.branches.push({ ...branchData, id: crypto.randomUUID() }); notify('Đã thêm chi nhánh. Bạn có thể chuyển sang chi nhánh mới để thêm bàn/phòng.'); }); },
    resetDemo() { const fresh = createSeed(); stateRef.current = fresh; setState(fresh); setBranchId('central'); notify('Đã khôi phục dữ liệu mẫu'); },
  };
  return { state, branchId: activeBranch, branch, setBranchId, resources: state.resources.filter((r) => r.branchId === activeBranch), orders: state.orders.filter((o) => o.branchId === activeBranch), sessions: state.sessions.filter((s) => s.branchId === activeBranch), products: state.products, notify, actions, toast, storageWarning };
}
const WorkspaceContext = createContext<ReturnType<typeof useWorkspaceState> | null>(null);
export function WorkspaceProvider({ children }: { children: ReactNode }) { const workspace = useWorkspaceState(); return <WorkspaceContext.Provider value={workspace}>{children}</WorkspaceContext.Provider>; }
export function useWorkspace() { const context = useContext(WorkspaceContext); if (!context) throw new Error('WorkspaceProvider is required'); return context; }
