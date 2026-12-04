import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getBranches, getMyBranches, getProfile, getTenant } from '@/shared/api/managementApi';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { ArrowUpRight, Bell, BookOpen, ChartNoAxesCombined, CircleHelp, Command, LayoutDashboard, LayoutGrid, LogOut, Menu, Package, Search, Settings2, ShoppingBag, Timer, Users, X } from 'lucide-react';
import { useAuth } from '@/modules/auth/AuthContext';
import { useNavigationGuard } from '@/shared/store/navigationGuard';
import { Modal, SearchInput } from '@/shared/components/ui';
import { CreateBranchDialog } from '@/modules/tenant/CreateBranchDialog';
import { ManageBranchesDialog } from '@/modules/tenant/ManageBranchesDialog';
import { getAllowedResourceType } from '@/modules/resources/resourcesApi';
import { ChangePasswordDialog } from '@/modules/auth/ChangePasswordDialog';

const baseNavigation = [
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
  const navigationGuard = useNavigationGuard();
  const { session, logout, selectBranch, branchNotice, reconcileProfile } = useAuth();
  const profile = useQuery({ queryKey: ['profile', session?.tenantId, session?.username], queryFn: getProfile, enabled: !!session, refetchInterval: 5000, refetchIntervalInBackground: true, refetchOnWindowFocus: 'always' });
  const roles = profile.data?.roles ?? [];
  const roleName = roles.includes('ROLE_BUSINESS_OWNER') ? 'Chủ doanh nghiệp'
    : roles.includes('ROLE_BRANCH_MANAGER') ? 'Quản lý chi nhánh'
    : roles.includes('ROLE_CASHIER') ? 'Thu ngân'
    : roles.includes('ROLE_STAFF') ? 'Nhân viên'
    : roles.includes('ROLE_SYSTEM_ADMIN') ? 'Quản trị hệ thống' : null;
  const canViewTenant = roles.some(role => ['ROLE_BUSINESS_OWNER', 'ROLE_SYSTEM_ADMIN'].includes(role));
  const canViewBranches = roles.some(role => ['ROLE_BUSINESS_OWNER', 'ROLE_BRANCH_MANAGER'].includes(role));
  const tenant = useQuery({ queryKey: ['tenant', session?.tenantId], queryFn: () => getTenant(session!.tenantId), enabled: !!session && canViewTenant });
  const branches = useQuery({ queryKey: ['branches', session?.tenantId], queryFn: getBranches, enabled: !!session && canViewBranches });
  const myBranches = useQuery({ queryKey: ['my-branches', session?.tenantId, session?.username, session?.branchIds.join(',')], queryFn: getMyBranches, enabled: !!session, retry: false });
  const resourceType = useQuery({ queryKey: ['allowed-resource-type', session?.tenantId], queryFn: getAllowedResourceType, enabled: !!session });
  const navigation = baseNavigation.filter(item => (item.path !== '/team' || roles.some(role => ['ROLE_BUSINESS_OWNER', 'ROLE_BRANCH_MANAGER'].includes(role))) &&
    (item.path !== '/settings' || roles.includes('ROLE_BUSINESS_OWNER')) &&
    (item.path !== '/sessions' || resourceType.data === 'TABLE_BILLIARDS' || resourceType.data === 'ROOM_KARAOKE')).map(item => item.path === '/resources'
    ? { ...item, label: resourceType.data === 'ROOM_KARAOKE' ? 'Quản lý phòng' : resourceType.data ? 'Quản lý bàn' : item.label }
    : item);
  const loadingTenant = profile.isPending || (canViewTenant && tenant.isPending);
  const loadingBranches = profile.isPending || myBranches.isPending;
  const businessName = tenant.data?.name ?? (profile.isError || tenant.isError ? 'Không tải được doanh nghiệp' : 'Doanh nghiệp');
  useEffect(() => { if (profile.data && session?.accessToken) reconcileProfile(profile.data, session.accessToken); }, [profile.data, session?.accessToken]);
  const initials = session?.fullName?.trim().split(/\s+/).slice(-2).map(part => part[0]).join('').toUpperCase() || 'U';
  const [mobileOpen, setMobileOpen] = useState(false);
  const [createBranchOpen, setCreateBranchOpen] = useState(false);
  const [manageBranchOpen, setManageBranchOpen] = useState(false);
  const [changePasswordOpen, setChangePasswordOpen] = useState(false);
  const [overlay, setOverlay] = useState<'search' | 'notifications' | 'help' | null>(null);
  const [query, setQuery] = useState('');
  const navigate = useNavigate(); const location = useLocation(); const main = useRef<HTMLElement>(null);
  useEffect(() => { setMobileOpen(false); main.current?.scrollTo({ top: 0 }); window.scrollTo({ top: 0 }); }, [location.pathname, session?.activeBranchId]);
  useEffect(() => { const listener = (event: KeyboardEvent) => { if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); setOverlay((current) => current === 'search' ? null : 'search'); } if (event.key === 'Escape') setMobileOpen(false); }; window.addEventListener('keydown', listener); return () => window.removeEventListener('keydown', listener); }, []);
  const go = (path: string) => { setOverlay(null); navigationGuard.request(() => { void navigate(path); setQuery(''); }); };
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
      <div className="business-card">{loadingTenant ? <><span className="business-avatar identity-placeholder" aria-hidden="true" /><div><output className="identity-placeholder identity-placeholder-name" aria-label="Đang tải doanh nghiệp" /><span className="identity-placeholder identity-placeholder-subtitle" aria-hidden="true" /></div></> : <><span className="business-avatar">{businessName.charAt(0).toUpperCase()}</span><div><strong>{businessName}</strong><small>Không gian doanh nghiệp</small></div><span className="business-dot" /></>}</div>
      <nav aria-label="Điều hướng chính" className="main-nav">{navigation.map(({ path, label, icon: Icon, group }) => <div key={path}>{group && <div className="nav-group">{group}</div>}<NavLink to={path} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}><Icon size={19} strokeWidth={1.8} /><span>{label}</span></NavLink></div>)}</nav>
      <div className="sidebar-bottom"><div className="help-card"><span className="help-card-icon"><BookOpen size={21} /></span><strong>Một nơi. Mọi hoạt động.</strong><p>Bắt đầu làm quen với không gian quản lý của bạn.</p><button onClick={() => setOverlay('help')}>Hướng dẫn nhanh <ArrowUpRight size={15} /></button></div><div className="sidebar-user"><span className="avatar">{initials}</span><div><strong>{session?.fullName}</strong><small>{roleName ?? (profile.isError ? 'Không tải được vai trò' : profile.isSuccess ? 'Chưa xác định vai trò' : 'Đang kiểm tra vai trò…')}</small><button onClick={() => setChangePasswordOpen(true)}>Đổi mật khẩu</button></div><button className="icon-button" title="Đăng xuất" aria-label="Đăng xuất" onClick={() => navigationGuard.request(logout)}><LogOut size={17} /></button></div></div>
    </aside>
    <div className="workspace-right">
      <header className="topbar"><div className="topbar-left"><button className="icon-button mobile-menu" aria-label="Mở menu" aria-expanded={mobileOpen} onClick={() => setMobileOpen(!mobileOpen)}><Menu size={21} /></button><span className="topbar-section">Không gian làm việc</span><span className="breadcrumb-slash">/</span><strong>{current?.label}</strong></div><div className="topbar-actions"><button className="global-search" onClick={() => setOverlay('search')}><Search size={17} /><span>Tìm kiếm nhanh</span><kbd>Ctrl K</kbd></button><span className="topbar-divider" /><button className="icon-button" aria-label="Trợ giúp" onClick={() => setOverlay('help')}><CircleHelp size={20} /></button><button className="icon-button notification-button" aria-label="Nhật ký hoạt động" onClick={() => setOverlay('notifications')}><Bell size={20} /></button><span className="avatar avatar-small">{initials}</span></div></header>
      <div className="contextbar">
        <div className="branch-current"><span className="branch-current-label">CHI NHÁNH ĐANG LÀM VIỆC</span><div className="branch-picker">{loadingBranches && session?.branchIds.length ? <output className="identity-placeholder identity-placeholder-branch" aria-label="Đang tải chi nhánh" /> : <select aria-label="Chi nhánh được cấp quyền" value={session?.activeBranchId ?? ''} onChange={(event) => { const id = event.target.value; navigationGuard.request(() => selectBranch(id)); }} disabled={!session?.branchIds.length}>{!session?.branchIds.length && <option value="">Chưa được cấp chi nhánh</option>}{session?.branchIds.map(id => <option key={id} value={id}>{myBranches.data?.find(branch => branch.id === id)?.name ?? 'Không tải được tên chi nhánh'}</option>)}</select>}</div></div>
        {roles.includes('ROLE_BUSINESS_OWNER') && <div className="branch-actions"><button className="button button-secondary button-sm" disabled={!branches.data} onClick={() => setManageBranchOpen(true)}>Quản lý chi nhánh</button><button className="button button-primary button-sm" onClick={() => setCreateBranchOpen(true)}>+ Thêm chi nhánh</button></div>}
        {(myBranches.isError || branches.isError) && <span role="alert">Không tải được tên chi nhánh.</span>}{tenant.isError && <span role="alert">Không tải được tên doanh nghiệp.</span>}{tenant.data?.industryType === 'ENTERTAINMENT' && <span role="alert">Ngành doanh nghiệp chưa được phân loại. Vui lòng liên hệ quản trị để xác định bi-a hoặc karaoke.</span>}
      </div>
      {branchNotice && <div className="branch-notice" role="alert">Chi nhánh đang chọn không còn khả dụng. Đã chuyển sang chi nhánh còn quyền nếu có.</div>}
      <main ref={main} id="main-content" className="main-content" key={`${session?.tenantId}:${session?.activeBranchId}`}><Outlet /></main>
      <footer className="workspace-footer"><span>MIMP Workspace <span>© {new Date().getFullYear()}</span></span><span>Được thiết kế cho một ngày làm việc nhẹ nhàng hơn.</span></footer>
    </div>
    {createBranchOpen && <CreateBranchDialog onClose={() => setCreateBranchOpen(false)} />}
    {changePasswordOpen && <ChangePasswordDialog onClose={() => setChangePasswordOpen(false)} />}
    {manageBranchOpen && <ManageBranchesDialog branches={branches.data ?? []} onClose={() => setManageBranchOpen(false)} onAdd={() => { setManageBranchOpen(false); setCreateBranchOpen(true); }} onSelect={id => navigationGuard.request(() => { selectBranch(id); setManageBranchOpen(false); })} />}
    {overlay === 'search' && <Modal title="Bạn muốn đi đến đâu?" description="Tìm màn hình. Phím tắt Ctrl + K." onClose={() => setOverlay(null)}><SearchInput value={query} onChange={setQuery} placeholder="Nhập tên màn hình…" /><div className="command-results">{navigation.filter((item) => item.label.toLocaleLowerCase('vi').includes(query.toLocaleLowerCase('vi'))).map((item) => <button key={item.path} onClick={() => go(item.path)}><item.icon size={18} /><span>{item.label}</span><ArrowUpRight size={15} /></button>)}</div><p className="muted text-xs mt-4 inline"><Command size={13} /> Chọn kết quả để mở màn hình tương ứng.</p></Modal>}
    {overlay === 'notifications' && <Modal title="Nhật ký hoạt động" description="Chưa kết nối nhật ký hoạt động với máy chủ." onClose={() => setOverlay(null)}><p className="muted">Tính năng đang được hoàn thiện.</p></Modal>}
    {overlay === 'help' && <Modal title="Chào mừng đến MIMP" description="Khám phá quy trình quản lý trong vài bước." onClose={() => setOverlay(null)}><div className="help-steps">{[['01', 'Chọn chi nhánh', 'Dữ liệu vận hành thay đổi theo chi nhánh ở thanh trên.'], ['02', 'Kiểm tra bàn và phòng', 'Xem tài nguyên của chi nhánh trong Bàn & phòng.'], ['03', 'Quản lý danh mục', 'Thêm và cập nhật sản phẩm, dịch vụ của doanh nghiệp.'], ['04', 'Theo dõi kinh doanh', 'Xem các chỉ số hiện có trong Tổng quan.']].map(([n, title, detail]) => <div key={n}><span>{n}</span><div><h3>{title}</h3><p>{detail}</p></div></div>)}</div><div className="info-note"><CircleHelp size={19} /><p>Một số chức năng vận hành đang được kết nối với máy chủ. Quyền truy cập do backend kiểm tra.</p></div><button className="button button-primary w-full mt-5" onClick={() => go('/resources')}>Bắt đầu với bàn & phòng <ArrowUpRight size={17} /></button></Modal>}
    {mobileOpen && <button className="sidebar-close icon-button" aria-label="Đóng thanh điều hướng" onClick={() => setMobileOpen(false)}><X /></button>}
  </div>;
}
