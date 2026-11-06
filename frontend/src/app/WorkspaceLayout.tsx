import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { ArrowUpRight, Bell, BookOpen, Building2, ChartNoAxesCombined, Check, ChevronDown, CircleHelp, Command, LayoutDashboard, LayoutGrid, LogOut, Menu, Package, Search, Settings2, ShoppingBag, Timer, Users, X } from 'lucide-react';
import { useAuth } from '@/modules/auth/AuthContext';
import { useWorkspace, shortTime } from '@/shared/store/workspace';
import { useNavigationGuard } from '@/shared/store/navigationGuard';
import { Modal, SearchInput } from '@/shared/components/ui';

const navigation = [
  { path: '/dashboard', label: 'Tổng quan', icon: LayoutDashboard, group: 'KHÔNG GIAN LÀM VIỆC' },
  { path: '/resources', label: 'Bàn & phòng', icon: LayoutGrid },
  { path: '/sessions', label: 'Phiên sử dụng', icon: Timer },
  { path: '/orders', label: 'Bán hàng & đơn hàng', icon: ShoppingBag },
  { path: '/catalog', label: 'Sản phẩm & dịch vụ', icon: Package, group: 'QUẢN LÝ KINH DOANH' },
  { path: '/reports', label: 'Báo cáo & phân tích', icon: ChartNoAxesCombined },
  { path: '/team', label: 'Nhân viên', icon: Users },
  { path: '/settings', label: 'Cấu hình', icon: Settings2 },
];
export function WorkspaceLayout() {
  const { state, branchId, setBranchId, sessions, orders, toast, storageWarning } = useWorkspace();
  const navigationGuard = useNavigationGuard();
  const { session, logout, selectBranch } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [overlay, setOverlay] = useState<'search' | 'notifications' | 'help' | null>(null);
  const [query, setQuery] = useState('');
  const [seenAt, setSeenAt] = useState('');
  const navigate = useNavigate(); const location = useLocation(); const main = useRef<HTMLElement>(null);
  const activeSessions = sessions.filter((s) => s.status === 'ACTIVE').length;
  const activities = state.activities.filter((a) => a.branchId === branchId);
  const unread = activities.filter((a) => a.at > seenAt).length;
  useEffect(() => { setMobileOpen(false); main.current?.scrollTo({ top: 0 }); window.scrollTo({ top: 0 }); }, [location.pathname, branchId]);
  useEffect(() => { const listener = (event: KeyboardEvent) => { if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); setOverlay((current) => current === 'search' ? null : 'search'); } if (event.key === 'Escape') setMobileOpen(false); }; window.addEventListener('keydown', listener); return () => window.removeEventListener('keydown', listener); }, []);
  const go = (path: string) => { setOverlay(null); navigationGuard.request(() => { navigate(path); setQuery(''); }); };
  const current = navigation.find((item) => item.path === location.pathname);
  return <div className="workspace" onClickCapture={(event) => {
    if (!navigationGuard.dirty || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const anchor = (event.target as Element).closest('a[href]');
    if (!(anchor instanceof HTMLAnchorElement) || anchor.target === '_blank' || anchor.hasAttribute('download')) return;
    const url = new URL(anchor.href);
    if (url.origin !== window.location.origin || `${url.pathname}${url.search}` === `${location.pathname}${location.search}`) return;
    event.preventDefault(); navigationGuard.request(() => navigate(`${url.pathname}${url.search}${url.hash}`));
  }}>
    <a href="#main-content" className="skip-link">Đi đến nội dung</a>
    {mobileOpen && <button className="sidebar-scrim" aria-label="Đóng menu" onClick={() => setMobileOpen(false)} />}
    <aside className={`sidebar ${mobileOpen ? 'sidebar-open' : ''}`}>
      <NavLink to="/dashboard" className="brand"><span className="brand-mark"><span /><span /><span /><span /></span><span>mimp<span className="brand-period">.</span><small>BUSINESS WORKSPACE</small></span></NavLink>
      <div className="business-card"><span className="business-avatar">M</span><div><strong>{state.settings.businessName}</strong><small>Không gian doanh nghiệp</small></div><span className="business-dot" /></div>
      <nav aria-label="Điều hướng chính" className="main-nav">{navigation.map(({ path, label, icon: Icon, group }) => <div key={path}>{group && <div className="nav-group">{group}</div>}<NavLink to={path} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}><Icon size={19} strokeWidth={1.8} /><span>{label}</span>{path === '/sessions' && activeSessions > 0 && <span className="nav-count">{activeSessions}</span>}</NavLink></div>)}</nav>
      <div className="sidebar-bottom"><div className="help-card"><span className="help-card-icon"><BookOpen size={21} /></span><strong>Một nơi. Mọi hoạt động.</strong><p>Bắt đầu làm quen với không gian quản lý của bạn.</p><button onClick={() => setOverlay('help')}>Hướng dẫn nhanh <ArrowUpRight size={15} /></button></div><div className="sidebar-user"><span className="avatar">MA</span><div><strong>{session?.fullName}</strong><small>{session?.username}</small></div><button className="icon-button" title="Đăng xuất" aria-label="Đăng xuất" onClick={() => navigationGuard.request(logout)}><LogOut size={17} /></button></div></div>
    </aside>
    <div className="workspace-right">
      <header className="topbar"><div className="topbar-left"><button className="icon-button mobile-menu" aria-label="Mở menu" aria-expanded={mobileOpen} onClick={() => setMobileOpen(!mobileOpen)}><Menu size={21} /></button><span className="topbar-section">Không gian làm việc</span><span className="breadcrumb-slash">/</span><strong>{current?.label}</strong></div><div className="topbar-actions"><button className="global-search" onClick={() => setOverlay('search')}><Search size={17} /><span>Tìm kiếm nhanh</span><kbd>Ctrl K</kbd></button><span className="topbar-divider" /><button className="icon-button" aria-label="Trợ giúp" onClick={() => setOverlay('help')}><CircleHelp size={20} /></button><button className="icon-button notification-button" aria-label={`Nhật ký hoạt động, ${unread} mục mới`} onClick={() => { setOverlay('notifications'); setSeenAt(new Date().toISOString()); }}><Bell size={20} />{unread > 0 && <i />}</button><span className="avatar avatar-small">MA</span></div></header>
      <div className="contextbar"><div className="branch-picker"><label>Chi nhánh API <select aria-label="Chi nhánh được cấp quyền" value={session?.activeBranchId ?? ''} onChange={(event) => selectBranch(event.target.value)} disabled={!session?.branchIds.length}>{!session?.branchIds.length && <option value="">Chưa được cấp chi nhánh</option>}{session?.branchIds.map((id) => <option key={id} value={id}>{id}</option>)}</select></label></div><div className="branch-picker"><span>Dữ liệu mẫu:</span><Building2 size={17} /><select aria-label="Chi nhánh dữ liệu mẫu" value={branchId} onChange={(event) => { const next = event.target.value; navigationGuard.request(() => setBranchId(next)); }}>{state.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select><ChevronDown size={14} /></div><div className="demo-indicator"><span />Bản trải nghiệm <span className="demo-secondary">· Dữ liệu mẫu trên thiết bị</span></div></div>
      <main ref={main} id="main-content" className="main-content" key={branchId}>{storageWarning && <div role="alert" className="storage-warning">Trình duyệt không thể lưu dữ liệu. Các thay đổi hiện chỉ được giữ trong phiên này.</div>}<Outlet /></main>
      <footer className="workspace-footer"><span>MIMP Workspace <span>© {new Date().getFullYear()}</span></span><span>Được thiết kế cho một ngày làm việc nhẹ nhàng hơn.</span></footer>
    </div>
    {toast && <div key={toast.id} role="status" className="toast"><span><Check size={18} /></span>{toast.message}</div>}
    {overlay === 'search' && <Modal title="Bạn muốn đi đến đâu?" description="Tìm màn hình, bàn/phòng hoặc đơn đang phục vụ. Phím tắt Ctrl + K." onClose={() => setOverlay(null)}><SearchInput value={query} onChange={setQuery} placeholder="Nhập tên màn hình, bàn hoặc mã đơn…" /><div className="command-results">{navigation.filter((item) => item.label.toLocaleLowerCase('vi').includes(query.toLocaleLowerCase('vi'))).map((item) => <button key={item.path} onClick={() => go(item.path)}><item.icon size={18} /><span>{item.label}</span><ArrowUpRight size={15} /></button>)}{query && state.resources.filter((r) => r.branchId === branchId && r.name.toLowerCase().includes(query.toLowerCase())).slice(0, 5).map((r) => <button key={r.id} onClick={() => go(`/resources?q=${encodeURIComponent(r.name)}`)}><LayoutGrid size={18} /><span>{r.name} · {r.zone}</span><ArrowUpRight size={15} /></button>)}{query && orders.filter((o) => ['OPEN', 'PENDING_PAYMENT'].includes(o.status) && `${o.code} ${o.customer}`.toLowerCase().includes(query.toLowerCase())).slice(0, 5).map((o) => <button key={o.id} onClick={() => go(`/orders?order=${o.id}`)}><ShoppingBag size={18} /><span>{o.code} · {o.customer}</span><ArrowUpRight size={15} /></button>)}</div><p className="muted text-xs mt-4 inline"><Command size={13} /> Chọn kết quả để mở màn hình tương ứng.</p></Modal>}
    {overlay === 'notifications' && <Modal title="Nhật ký hoạt động" description="Các thao tác mẫu gần đây tại chi nhánh đang chọn." onClose={() => setOverlay(null)}><div className="activity-list">{activities.length ? activities.slice(0, 15).map((a) => <div key={a.id}><span className="activity-icon"><Check size={15} /></span><div><strong>{a.text}</strong><small>{new Date(a.at).toLocaleDateString('vi-VN')} · {shortTime(a.at)}</small></div></div>) : <p className="muted">Chưa có hoạt động tại chi nhánh này.</p>}</div></Modal>}
    {overlay === 'help' && <Modal title="Chào mừng đến MIMP" description="Khám phá quy trình quản lý trong vài bước." onClose={() => setOverlay(null)}><div className="help-steps">{[['01', 'Chọn chi nhánh', 'Dữ liệu vận hành thay đổi theo chi nhánh ở thanh trên.'], ['02', 'Mở bàn hoặc tạo đơn', 'Vào Bàn & phòng để phục vụ tại chỗ, hoặc Bán hàng để tạo đơn mang đi.'], ['03', 'Gọi món và thanh toán', 'Thêm món, chốt đơn hoặc kết thúc phiên, sau đó xác nhận thanh toán mô phỏng.'], ['04', 'Theo dõi kinh doanh', 'Xem doanh thu, sản phẩm bán chạy và hiệu suất tại Báo cáo & phân tích.']].map(([n, title, detail]) => <div key={n}><span>{n}</span><div><h3>{title}</h3><p>{detail}</p></div></div>)}</div><div className="info-note"><CircleHelp size={19} /><p>Dữ liệu vận hành trong không gian này là dữ liệu mẫu. Quyền truy cập và các nghiệp vụ thực tế do backend kiểm tra. Bạn có thể khôi phục dữ liệu mẫu trong Cấu hình.</p></div><button className="button button-primary w-full mt-5" onClick={() => go('/resources')}>Bắt đầu với bàn & phòng <ArrowUpRight size={17} /></button></Modal>}
    {mobileOpen && <button className="sidebar-close icon-button" aria-label="Đóng thanh điều hướng" onClick={() => setMobileOpen(false)}><X /></button>}
  </div>;
}
