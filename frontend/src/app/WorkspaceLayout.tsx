import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getBranches, getMyBranches, getProfile, getTenant, type Branch } from '@/shared/api/managementApi';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { ArrowUpRight, Bell, BookOpen, ChartNoAxesCombined, CircleHelp, Command, LayoutDashboard, LayoutGrid, LogOut, Menu, Package, Search, Settings2, ShoppingBag, Timer, Users, X } from 'lucide-react';
import { useAuth } from '@/modules/auth/AuthContext';
import { useNavigationGuard } from '@/shared/store/navigationGuard';
import { Modal, SearchInput } from '@/shared/components/ui';
import { CreateBranchDialog } from '@/modules/tenant/CreateBranchDialog';
import { ManageBranchesDialog } from '@/modules/tenant/ManageBranchesDialog';
import { getAllowedResourceType, type ResourceType } from '@/modules/resources/resourcesApi';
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

const ROLE_LABELS: Array<[string, string]> = [
  ['ROLE_BUSINESS_OWNER', 'Chủ doanh nghiệp'],
  ['ROLE_BRANCH_MANAGER', 'Quản lý chi nhánh'],
  ['ROLE_CASHIER', 'Thu ngân'],
  ['ROLE_STAFF', 'Nhân viên'],
  ['ROLE_SYSTEM_ADMIN', 'Quản trị hệ thống'],
];

function resolveRoleLabel(roles: string[], isError: boolean, isSuccess: boolean) {
  for (const [role, label] of ROLE_LABELS) {
    if (roles.includes(role)) return label;
  }
  if (isError) return 'Không tải được vai trò';
  if (isSuccess) return 'Chưa xác định vai trò';
  return 'Đang kiểm tra vai trò…';
}

function resolveBusinessName(tenantName: string | undefined, hasError: boolean) {
  if (tenantName) return tenantName;
  return hasError ? 'Không tải được doanh nghiệp' : 'Doanh nghiệp';
}

function resolveInitials(fullName: string | undefined) {
  const parts = fullName?.trim().split(/\s+/).slice(-2) ?? [];
  const letters = parts.map(part => part[0]).join('').toUpperCase();
  return letters || 'U';
}

function getBlockedTarget(event: React.MouseEvent<HTMLDivElement>, dirty: boolean, currentPathAndSearch: string) {
  if (!dirty || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
    return null;
  }
  const anchor = (event.target as Element).closest('a[href]');
  if (!(anchor instanceof HTMLAnchorElement) || anchor.target === '_blank' || anchor.hasAttribute('download')) {
    return null;
  }
  const url = new URL(anchor.href);
  const nextPathAndSearch = `${url.pathname}${url.search}`;
  if (url.origin !== window.location.origin || nextPathAndSearch === currentPathAndSearch) {
    return null;
  }
  return `${nextPathAndSearch}${url.hash}`;
}

function buildNavigation(roles: string[], resourceType: ResourceType | undefined) {
  const canSeeTeam = roles.some(role => ['ROLE_BUSINESS_OWNER', 'ROLE_BRANCH_MANAGER'].includes(role));
  const isOwner = roles.includes('ROLE_BUSINESS_OWNER');
  const hasSessions = resourceType === 'TABLE_BILLIARDS' || resourceType === 'ROOM_KARAOKE';
  return baseNavigation
    .filter(item => {
      if (item.path === '/team') return canSeeTeam;
      if (item.path === '/settings') return isOwner;
      if (item.path === '/sessions') return hasSessions;
      return true;
    })
    .map(item => {
      if (item.path !== '/resources') return item;
      if (resourceType === 'ROOM_KARAOKE') return { ...item, label: 'Quản lý phòng' };
      if (resourceType) return { ...item, label: 'Quản lý bàn' };
      return item;
    });
}

function BranchHeaderControls({
  loadingBranches,
  branchIds,
  activeBranchId,
  myBranches,
  branchesData,
  isOwner,
  onSelectBranch,
  onManageBranches,
}: Readonly<{
  loadingBranches: boolean;
  branchIds: string[];
  activeBranchId: string | null;
  myBranches: Array<Pick<Branch, 'id' | 'name'>> | undefined;
  branchesData: Branch[] | undefined;
  isOwner: boolean;
  onSelectBranch: (id: string) => void;
  onManageBranches: () => void;
}>) {
  const showPlaceholder = loadingBranches && branchIds.length > 0;
  return <div className="topbar-branch-group">
    <div className="branch-picker">
      {showPlaceholder
        ? <output className="identity-placeholder identity-placeholder-branch" aria-label="Đang tải chi nhánh" />
        : <select aria-label="Chi nhánh được cấp quyền" value={activeBranchId ?? ''} onChange={(event) => onSelectBranch(event.target.value)} disabled={!branchIds.length}>
            {!branchIds.length && <option value="">Chưa được cấp chi nhánh</option>}
            {branchIds.map(id => <option key={id} value={id}>{myBranches?.find(branch => branch.id === id)?.name ?? 'Không tải được tên chi nhánh'}</option>)}
          </select>}
    </div>
    {isOwner && <button className="button button-secondary button-sm" disabled={!branchesData} onClick={onManageBranches}>Quản lý chi nhánh</button>}
  </div>;
}

function BranchAlerts({
  hasBranchError,
  hasTenantError,
  industryType,
}: Readonly<{
  hasBranchError: boolean;
  hasTenantError: boolean;
  industryType: string | undefined;
}>) {
  if (!hasBranchError && !hasTenantError && industryType !== 'ENTERTAINMENT') return null;
  return <div className="branch-notice" role="alert">
    {hasBranchError && <span>Không tải được tên chi nhánh. </span>}
    {hasTenantError && <span>Không tải được tên doanh nghiệp. </span>}
    {industryType === 'ENTERTAINMENT' && <span>Ngành doanh nghiệp chưa được phân loại. Vui lòng liên hệ quản trị để xác định bi-a hoặc karaoke.</span>}
  </div>;
}

function WorkspaceOverlays({
  overlay,
  query,
  navigation,
  onQueryChange,
  onClose,
  onNavigate,
}: Readonly<{
  overlay: 'search' | 'notifications' | 'help' | null;
  query: string;
  navigation: ReturnType<typeof buildNavigation>;
  onQueryChange: (value: string) => void;
  onClose: () => void;
  onNavigate: (path: string) => void;
}>) {
  if (overlay === 'search') {
    const matches = navigation.filter((item) => item.label.toLocaleLowerCase('vi').includes(query.toLocaleLowerCase('vi')));
    return <Modal title="Bạn muốn đi đến đâu?" description="Tìm màn hình. Phím tắt Ctrl + K." onClose={onClose}>
      <SearchInput value={query} onChange={onQueryChange} placeholder="Nhập tên màn hình…" />
      <div className="command-results">{matches.map((item) => <button key={item.path} onClick={() => onNavigate(item.path)}><item.icon size={18} /><span>{item.label}</span><ArrowUpRight size={15} /></button>)}</div>
      <p className="muted text-xs mt-4 inline"><Command size={13} /> Chọn kết quả để mở màn hình tương ứng.</p>
    </Modal>;
  }
  if (overlay === 'notifications') {
    return <Modal title="Nhật ký hoạt động" description="Chưa kết nối nhật ký hoạt động với máy chủ." onClose={onClose}><p className="muted">Tính năng đang được hoàn thiện.</p></Modal>;
  }
  if (overlay === 'help') {
    const steps = [
      ['01', 'Chọn chi nhánh', 'Dữ liệu vận hành thay đổi theo chi nhánh ở thanh trên.'],
      ['02', 'Kiểm tra bàn và phòng', 'Xem tài nguyên của chi nhánh trong Bàn & phòng.'],
      ['03', 'Quản lý danh mục', 'Thêm và cập nhật sản phẩm, dịch vụ của doanh nghiệp.'],
      ['04', 'Theo dõi kinh doanh', 'Xem các chỉ số hiện có trong Tổng quan.'],
    ];
    return <Modal title="Chào mừng đến MIMP" description="Khám phá quy trình quản lý trong vài bước." onClose={onClose}>
      <div className="help-steps">{steps.map(([n, title, detail]) => <div key={n}><span>{n}</span><div><h3>{title}</h3><p>{detail}</p></div></div>)}</div>
      <div className="info-note"><CircleHelp size={19} /><p>Một số chức năng vận hành đang được kết nối với máy chủ. Quyền truy cập do backend kiểm tra.</p></div>
      <button className="button button-primary w-full mt-5" onClick={() => onNavigate('/resources')}>Bắt đầu với bàn & phòng <ArrowUpRight size={17} /></button>
    </Modal>;
  }
  return null;
}

export function WorkspaceLayout() {
  const navigationGuard = useNavigationGuard();
  const { session, logout, selectBranch, branchNotice, reconcileProfile } = useAuth();
  const profile = useQuery({ queryKey: ['profile', session?.tenantId, session?.username], queryFn: getProfile, enabled: !!session, refetchInterval: 5000, refetchIntervalInBackground: true, refetchOnWindowFocus: 'always' });
  const roles = profile.data?.roles ?? [];
  const roleLabel = resolveRoleLabel(roles, profile.isError, profile.isSuccess);
  const canViewTenant = roles.some(role => ['ROLE_BUSINESS_OWNER', 'ROLE_SYSTEM_ADMIN'].includes(role));
  const canViewBranches = roles.some(role => ['ROLE_BUSINESS_OWNER', 'ROLE_BRANCH_MANAGER'].includes(role));
  const tenant = useQuery({ queryKey: ['tenant', session?.tenantId], queryFn: () => getTenant(session!.tenantId), enabled: !!session && canViewTenant });
  const branches = useQuery({ queryKey: ['branches', session?.tenantId], queryFn: getBranches, enabled: !!session && canViewBranches });
  const myBranches = useQuery({ queryKey: ['my-branches', session?.tenantId, session?.username, session?.branchIds.join(',')], queryFn: getMyBranches, enabled: !!session, retry: false });
  const resourceType = useQuery({ queryKey: ['allowed-resource-type', session?.tenantId], queryFn: getAllowedResourceType, enabled: !!session });
  const navigation = buildNavigation(roles, resourceType.data);
  const loadingTenant = profile.isPending || (canViewTenant && tenant.isPending);
  const loadingBranches = profile.isPending || myBranches.isPending;
  const businessName = resolveBusinessName(tenant.data?.name, profile.isError || tenant.isError);
  useEffect(() => { if (profile.data && session?.accessToken) reconcileProfile(profile.data, session.accessToken); }, [profile.data, session?.accessToken]);
  const initials = resolveInitials(session?.fullName);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [createBranchOpen, setCreateBranchOpen] = useState(false);
  const [manageBranchOpen, setManageBranchOpen] = useState(false);
  const [changePasswordOpen, setChangePasswordOpen] = useState(false);
  const [overlay, setOverlay] = useState<'search' | 'notifications' | 'help' | null>(null);
  const [query, setQuery] = useState('');
  const navigate = useNavigate(); const location = useLocation(); const main = useRef<HTMLElement>(null);
  useEffect(() => { setMobileOpen(false); main.current?.scrollTo({ top: 0 }); window.scrollTo({ top: 0 }); }, [location.pathname, session?.activeBranchId]);
  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setOverlay((current) => current === 'search' ? null : 'search');
      }
      if (event.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);
  const go = (path: string) => { setOverlay(null); navigationGuard.request(() => { void navigate(path); setQuery(''); }); };
  const current = navigation.find((item) => item.path === location.pathname);

  const handleLinkCapture = (event: React.MouseEvent<HTMLDivElement>) => {
    const target = getBlockedTarget(event, navigationGuard.dirty, `${location.pathname}${location.search}`);
    if (!target) return;
    event.preventDefault();
    navigationGuard.request(() => navigate(target));
  };

  return <div className="workspace" onClickCapture={handleLinkCapture}>
    <a href="#main-content" className="skip-link">Đi đến nội dung</a>
    {mobileOpen && <button className="sidebar-scrim" aria-label="Đóng menu" onClick={() => setMobileOpen(false)} />}
    <aside className={`sidebar ${mobileOpen ? 'sidebar-open' : ''}`}>
      <NavLink to="/dashboard" className="brand"><span className="brand-mark"><span /><span /><span /><span /></span><span>mimp<span className="brand-period">.</span><small>BUSINESS WORKSPACE</small></span></NavLink>
      <div className="business-card">
        {loadingTenant
          ? <><span className="business-avatar identity-placeholder" aria-hidden="true" /><div><output className="identity-placeholder identity-placeholder-name" aria-label="Đang tải doanh nghiệp" /><span className="identity-placeholder identity-placeholder-subtitle" aria-hidden="true" /></div></>
          : <><span className="business-avatar">{businessName.charAt(0).toUpperCase()}</span><div><strong>{businessName}</strong><small>Không gian doanh nghiệp</small></div><span className="business-dot" /></>}
      </div>
      <nav aria-label="Điều hướng chính" className="main-nav">{navigation.map(({ path, label, icon: Icon, group }) => <div key={path}>{group && <div className="nav-group">{group}</div>}<NavLink to={path} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}><Icon size={19} strokeWidth={1.8} /><span>{label}</span></NavLink></div>)}</nav>
      <div className="sidebar-bottom">
        <div className="help-card"><span className="help-card-icon"><BookOpen size={21} /></span><strong>Một nơi. Mọi hoạt động.</strong><p>Bắt đầu làm quen với không gian quản lý của bạn.</p><button onClick={() => setOverlay('help')}>Hướng dẫn nhanh <ArrowUpRight size={15} /></button></div>
        <div className="sidebar-user"><span className="avatar">{initials}</span><div><strong>{session?.fullName}</strong><small>{roleLabel}</small><button onClick={() => setChangePasswordOpen(true)}>Đổi mật khẩu</button></div><button className="icon-button" title="Đăng xuất" aria-label="Đăng xuất" onClick={() => navigationGuard.request(logout)}><LogOut size={17} /></button></div>
      </div>
    </aside>
    <div className="workspace-right">
      <header className="topbar">
        <div className="topbar-left">
          <button className="icon-button mobile-menu" aria-label="Mở menu" aria-expanded={mobileOpen} onClick={() => setMobileOpen(!mobileOpen)}><Menu size={21} /></button>
          <strong>{current?.label}</strong>
          <span className="topbar-divider topbar-branch-divider" />
          <BranchHeaderControls
            loadingBranches={loadingBranches}
            branchIds={session?.branchIds ?? []}
            activeBranchId={session?.activeBranchId ?? null}
            myBranches={myBranches.data}
            branchesData={branches.data}
            isOwner={roles.includes('ROLE_BUSINESS_OWNER')}
            onSelectBranch={id => navigationGuard.request(() => selectBranch(id))}
            onManageBranches={() => setManageBranchOpen(true)}
          />
        </div>
        <div className="topbar-actions"><button className="global-search" onClick={() => setOverlay('search')}><Search size={17} /><span>Tìm kiếm nhanh</span><kbd>Ctrl K</kbd></button><span className="topbar-divider" /><button className="icon-button" aria-label="Trợ giúp" onClick={() => setOverlay('help')}><CircleHelp size={20} /></button><button className="icon-button notification-button" aria-label="Nhật ký hoạt động" onClick={() => setOverlay('notifications')}><Bell size={20} /></button><span className="avatar avatar-small">{initials}</span></div>
      </header>
      <BranchAlerts hasBranchError={myBranches.isError || branches.isError} hasTenantError={tenant.isError} industryType={tenant.data?.industryType} />
      {roles.includes('ROLE_BUSINESS_OWNER') && branches.isSuccess && branches.data.length === 0 && (
        <section className="overview-banner" style={{ margin: '12px 28px 0' }} aria-label="Khởi tạo chi nhánh đầu tiên">
          <p>
            <strong>Chào mừng chủ doanh nghiệp!</strong>
            <span>Doanh nghiệp chưa có chi nhánh nào. Tạo chi nhánh đầu tiên để bắt đầu quản lý bàn/phòng, thực đơn và nhân sự.</span>
          </p>
          <button type="button" className="button button-primary button-sm" onClick={() => setCreateBranchOpen(true)}>Tạo chi nhánh đầu tiên</button>
        </section>
      )}
      {branchNotice && <div className="branch-notice" role="alert">Chi nhánh đang chọn không còn khả dụng. Đã chuyển sang chi nhánh còn quyền nếu có.</div>}
      <main ref={main} id="main-content" className="main-content" key={`${session?.tenantId}:${session?.activeBranchId}`}><Outlet /></main>
      <footer className="workspace-footer"><span>MIMP Workspace <span>© {new Date().getFullYear()}</span></span><span>Được thiết kế cho một ngày làm việc nhẹ nhàng hơn.</span></footer>
    </div>
    {createBranchOpen && <CreateBranchDialog onClose={() => setCreateBranchOpen(false)} />}
    {changePasswordOpen && <ChangePasswordDialog onClose={() => setChangePasswordOpen(false)} />}
    {manageBranchOpen && <ManageBranchesDialog branches={branches.data ?? []} onClose={() => setManageBranchOpen(false)} onAdd={() => { setManageBranchOpen(false); setCreateBranchOpen(true); }} onSelect={id => navigationGuard.request(() => { selectBranch(id); setManageBranchOpen(false); })} />}
    <WorkspaceOverlays overlay={overlay} query={query} navigation={navigation} onQueryChange={setQuery} onClose={() => setOverlay(null)} onNavigate={go} />
    {mobileOpen && <button className="sidebar-close icon-button" aria-label="Đóng thanh điều hướng" onClick={() => setMobileOpen(false)}><X /></button>}
  </div>;
}
