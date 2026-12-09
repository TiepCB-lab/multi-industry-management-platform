import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getBranches, getMyBranches, getProfile, getTenant, type Branch } from '@/shared/api/managementApi';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { ArrowUpRight, Bell, ChartNoAxesCombined, CircleHelp, Command, LayoutDashboard, LayoutGrid, LogOut, Menu, Package, Search, Settings2, ShoppingBag, Timer, Users, X } from 'lucide-react';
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
  const canViewAnalytics = roles.some(role => ['ROLE_BUSINESS_OWNER', 'ROLE_BRANCH_MANAGER'].includes(role));
  const isOwner = roles.includes('ROLE_BUSINESS_OWNER');
  const hasSessions = resourceType === 'TABLE_BILLIARDS' || resourceType === 'ROOM_KARAOKE';
  return baseNavigation
    .filter(item => {
      if (item.path === '/dashboard' || item.path === '/reports') return canViewAnalytics;
      if (item.path === '/team') return canViewAnalytics;
      if (item.path === '/settings') return isOwner;
      if (item.path === '/sessions') return hasSessions;
      return true;
    })
    .map((item, index) => {
      let label = item.label;
      if (item.path === '/resources') {
        if (resourceType === 'ROOM_KARAOKE') label = 'Quản lý phòng';
        else if (resourceType) label = 'Quản lý bàn';
      }
      let group = canViewAnalytics ? item.group : undefined;
      if (index === 0) group = 'KHÔNG GIAN LÀM VIỆC';
      return { ...item, label, group };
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

export interface QuickGuideStep {
  number: string;
  title: string;
  detail: string;
  path?: string;
}

export interface QuickGuideContent {
  steps: QuickGuideStep[];
  ctaLabel: string;
  ctaPath: string;
}

function resolveResourceUnit(resourceType: ResourceType | undefined) {
  if (resourceType === 'ROOM_KARAOKE') return 'phòng';
  if (resourceType) return 'bàn';
  return 'bàn & phòng';
}

export function buildQuickGuide(roles: string[], resourceType: ResourceType | undefined): QuickGuideContent {
  const isOwner = roles.includes('ROLE_BUSINESS_OWNER');
  const isManager = isOwner || roles.includes('ROLE_BRANCH_MANAGER');
  const hasSessions = resourceType === 'TABLE_BILLIARDS' || resourceType === 'ROOM_KARAOKE';
  const unit = resolveResourceUnit(resourceType);

  if (hasSessions && isManager) {
    return {
      steps: [
        { number: '01', title: `Kiểm tra sơ đồ ${unit}`, detail: `Xem trạng thái sẵn sàng, đang phục vụ và bố trí ${unit} theo chi nhánh đang chọn.`, path: '/resources' },
        { number: '02', title: isOwner ? 'Thiết lập bảng giá giờ & thực đơn' : 'Quản lý danh mục món & dịch vụ', detail: isOwner ? 'Cấu hình bảng giá tính giờ, ngành kinh doanh và danh sách sản phẩm bán kèm.' : 'Cập nhật sản phẩm, đồ uống và giá bán áp dụng trong chi nhánh.', path: isOwner ? '/settings' : '/catalog' },
        { number: '03', title: `Mở phiên & gọi món theo ${unit}`, detail: 'Bắt đầu phiên tính giờ, thêm món phát sinh và chốt thanh toán gộp cho khách.', path: '/sessions' },
        { number: '04', title: 'Xem tổng quan & chốt sổ ngày', detail: 'Theo dõi doanh thu tách riêng Tiền mặt, Chuyển khoản, Thẻ và báo cáo định kỳ.', path: '/reports' },
      ],
      ctaLabel: `Mở quản lý ${unit}`,
      ctaPath: '/resources',
    };
  }
  if (hasSessions) {
    return {
      steps: [
        { number: '01', title: 'Chọn chi nhánh làm việc', detail: 'Dữ liệu vận hành hiển thị theo chi nhánh bạn đang chọn ở thanh trên.' },
        { number: '02', title: `Xem trạng thái ${unit}`, detail: `Kiểm tra nhanh ${unit} sẵn sàng hoặc đang phục vụ trên danh sách và sơ đồ.`, path: '/resources' },
        { number: '03', title: 'Mở phiên & phục vụ khách', detail: 'Chọn bảng giá giờ, thêm đồ uống hoặc dịch vụ trong lúc khách sử dụng.', path: '/sessions' },
        { number: '04', title: 'Chốt đơn & thu tiền', detail: 'Kết thúc phiên, ghi nhận thanh toán Tiền mặt, Chuyển khoản hoặc Thẻ.', path: '/orders' },
      ],
      ctaLabel: 'Mở phiên sử dụng',
      ctaPath: '/sessions',
    };
  }
  if (isManager) {
    return {
      steps: [
        { number: '01', title: `Kiểm tra sơ đồ ${unit}`, detail: `Quản lý khu vực, trạng thái sẵn sàng và bố trí ${unit} của chi nhánh.`, path: '/resources' },
        { number: '02', title: 'Quản lý thực đơn & giá bán', detail: 'Thêm, chỉnh sửa món ăn, đồ uống và cập nhật giá bán theo chi nhánh.', path: '/catalog' },
        { number: '03', title: 'Tạo đơn & thanh toán tại bàn', detail: 'Gọi món, chốt đơn và thu tiền Tiền mặt, Chuyển khoản hoặc Thẻ.', path: '/orders' },
        { number: '04', title: 'Xem tổng quan & chốt sổ ngày', detail: 'Đối chiếu doanh thu theo phương thức thanh toán và hiệu quả bán hàng.', path: '/reports' },
      ],
      ctaLabel: `Mở quản lý ${unit}`,
      ctaPath: '/resources',
    };
  }
  return {
    steps: [
      { number: '01', title: 'Chọn chi nhánh làm việc', detail: 'Dữ liệu vận hành hiển thị theo chi nhánh bạn đang chọn ở thanh trên.' },
      { number: '02', title: `Xem trạng thái ${unit}`, detail: `Kiểm tra nhanh ${unit} trống hoặc đang có khách trên sơ đồ chi nhánh.`, path: '/resources' },
      { number: '03', title: 'Gọi món & tạo đơn hàng', detail: 'Chọn sản phẩm từ thực đơn và gắn đơn hàng trực tiếp vào bàn phục vụ.', path: '/orders' },
      { number: '04', title: 'Thu tiền & giải phóng bàn', detail: 'Ghi nhận thanh toán Tiền mặt, Chuyển khoản hoặc Thẻ để hoàn tất đơn.', path: '/orders' },
    ],
    ctaLabel: 'Bắt đầu bán hàng',
    ctaPath: '/orders',
  };
}

export function WorkspaceOverlays({
  overlay,
  query,
  navigation,
  roles,
  resourceType,
  onQueryChange,
  onClose,
  onNavigate,
}: Readonly<{
  overlay: 'search' | 'help' | null;
  query: string;
  navigation: ReturnType<typeof buildNavigation>;
  roles: string[];
  resourceType: ResourceType | undefined;
  onQueryChange: (value: string) => void;
  onClose: () => void;
  onNavigate: (path: string) => void;
}>) {
  if (overlay === 'search') {
    const matches = navigation.filter((item) => item.label.toLocaleLowerCase('vi').includes(query.toLocaleLowerCase('vi')));
    return <Modal title="Bạn muốn đi đến đâu?" description="Tìm màn hình. Phím tắt Ctrl + K." instant onClose={onClose}>
      <SearchInput value={query} onChange={onQueryChange} placeholder="Nhập tên màn hình…" autoFocus />
      <div className="command-results">{matches.map((item) => <button key={item.path} onClick={() => onNavigate(item.path)}><item.icon size={18} /><span>{item.label}</span><ArrowUpRight size={15} /></button>)}</div>
      <p className="muted text-xs mt-4 inline"><Command size={13} /> Chọn kết quả để mở màn hình tương ứng.</p>
    </Modal>;
  }
  if (overlay === 'help') {
    const guide = buildQuickGuide(roles, resourceType);
    return <Modal title="Hướng dẫn nhanh" description="Quy trình thao tác theo ngành và vai trò hiện tại của bạn. Chọn một bước để đi tới ngay." onClose={onClose}>
      <div className="help-steps">
        {guide.steps.map((step) => {
          const targetPath = step.path;
          return targetPath
            ? <button key={step.number} type="button" className="help-step-item help-step-button" onClick={() => onNavigate(targetPath)}>
                <span className="help-step-num">{step.number}</span>
                <div className="help-step-body"><h3>{step.title}</h3><p>{step.detail}</p></div>
                <ArrowUpRight size={16} className="help-step-arrow" aria-hidden="true" />
              </button>
            : <div key={step.number} className="help-step-item">
                <span className="help-step-num">{step.number}</span>
                <div className="help-step-body"><h3>{step.title}</h3><p>{step.detail}</p></div>
              </div>;
        })}
      </div>
      <div className="info-note"><Command size={17} /><p>Mẹo: nhấn <kbd>Ctrl + K</kbd> để tìm nhanh bất kỳ màn hình nào. Danh sách tính năng tự điều chỉnh theo vai trò và chi nhánh đang chọn.</p></div>
      <button type="button" className="button button-primary w-full mt-5" onClick={() => onNavigate(guide.ctaPath)}>{guide.ctaLabel} <ArrowUpRight size={17} /></button>
    </Modal>;
  }
  return null;
}

function NotificationBell({
  open,
  onToggle,
  onClose,
}: Readonly<{
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
}>) {
  const anchorRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const handleOutside = (event: MouseEvent) => {
      if (anchorRef.current && event.target instanceof Node && !anchorRef.current.contains(event.target)) {
        onClose();
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open, onClose]);

  return (
    <div className="notification-anchor" ref={anchorRef}>
      <button type="button" className="icon-button notification-button" aria-label="Nhật ký hoạt động" aria-expanded={open} onClick={onToggle}>
        <Bell size={20} />
      </button>
      {open && (
        <section className="notification-popover" aria-label="Nhật ký hoạt động">
          <div className="notification-popover-head">
            <strong>Nhật ký hoạt động</strong>
            <span className="notification-tag">Sắp phát triển</span>
            <button type="button" className="icon-button" aria-label="Đóng thông báo" onClick={onClose}><X size={15} /></button>
          </div>
          <p>Lịch sử mở phiên, thanh toán và thay đổi vận hành theo chi nhánh đang nằm trong kế hoạch phát triển.</p>
        </section>
      )}
    </div>
  );
}

export function WorkspaceLayout() {
  const navigationGuard = useNavigationGuard();
  const { session, logout, selectBranch, branchNotice, reconcileProfile } = useAuth();
  const tenantId = session?.tenantId ?? '';
  const profile = useQuery({ queryKey: ['profile', tenantId, session?.username], queryFn: getProfile, enabled: !!session, refetchInterval: 5000, refetchIntervalInBackground: true, refetchOnWindowFocus: 'always' });
  const roles = profile.data?.roles ?? [];
  const roleLabel = resolveRoleLabel(roles, profile.isError, profile.isSuccess);
  const canViewTenant = roles.some(role => ['ROLE_BUSINESS_OWNER', 'ROLE_SYSTEM_ADMIN'].includes(role));
  const canViewBranches = roles.some(role => ['ROLE_BUSINESS_OWNER', 'ROLE_BRANCH_MANAGER'].includes(role));
  const tenant = useQuery({ queryKey: ['tenant', tenantId], queryFn: () => getTenant(tenantId), enabled: !!tenantId && canViewTenant });
  const branches = useQuery({ queryKey: ['branches', tenantId], queryFn: getBranches, enabled: !!session && canViewBranches });
  const myBranches = useQuery({ queryKey: ['my-branches', tenantId, session?.username, session?.branchIds.join(',')], queryFn: getMyBranches, enabled: !!session, retry: false });
  const resourceType = useQuery({ queryKey: ['allowed-resource-type', tenantId], queryFn: getAllowedResourceType, enabled: !!session });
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
  const [overlay, setOverlay] = useState<'search' | 'help' | null>(null);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const navigate = useNavigate(); const location = useLocation(); const main = useRef<HTMLElement>(null);
  useEffect(() => { setMobileOpen(false); setNotificationsOpen(false); main.current?.scrollTo({ top: 0 }); window.scrollTo({ top: 0 }); }, [location.pathname, session?.activeBranchId]);
  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setNotificationsOpen(false);
        setOverlay((current) => current === 'search' ? null : 'search');
      }
      if (event.key === 'Escape') {
        setMobileOpen(false);
        setNotificationsOpen(false);
      }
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
      <NavLink to={canViewBranches ? '/dashboard' : '/orders'} className="brand"><span className="brand-mark"><span /><span /><span /><span /></span><span>mimp<span className="brand-period">.</span><small>BUSINESS WORKSPACE</small></span></NavLink>
      <div className="business-card">
        {loadingTenant
          ? <><span className="business-avatar identity-placeholder" aria-hidden="true" /><div><output className="identity-placeholder identity-placeholder-name" aria-label="Đang tải doanh nghiệp" /><span className="identity-placeholder identity-placeholder-subtitle" aria-hidden="true" /></div></>
          : <><span className="business-avatar">{businessName.charAt(0).toUpperCase()}</span><div><strong>{businessName}</strong><small>Không gian doanh nghiệp</small></div><span className="business-dot" /></>}
      </div>
      <nav aria-label="Điều hướng chính" className="main-nav">{navigation.map(({ path, label, icon: Icon, group }) => <div key={path}>{group && <div className="nav-group">{group}</div>}<NavLink to={path} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}><Icon size={19} strokeWidth={1.8} /><span>{label}</span></NavLink></div>)}</nav>
      <div className="sidebar-bottom">
        <div className="sidebar-user"><span className="avatar">{initials}</span><div><strong>{session?.fullName}</strong><small>{roleLabel}</small><button type="button" className="sidebar-user-action" onClick={() => setChangePasswordOpen(true)}>Đổi mật khẩu</button></div><button type="button" className="icon-button" title="Đăng xuất" aria-label="Đăng xuất" onClick={() => navigationGuard.request(logout)}><LogOut size={17} /></button></div>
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
        <div className="topbar-actions">
          <button type="button" className="global-search" onClick={() => { setNotificationsOpen(false); setOverlay('search'); }}><Search size={17} /><span>Tìm kiếm nhanh</span><kbd>Ctrl K</kbd></button>
          <span className="topbar-divider" />
          <button type="button" className="icon-button" aria-label="Trợ giúp" onClick={() => { setNotificationsOpen(false); setOverlay('help'); }}><CircleHelp size={20} /></button>
          <NotificationBell
            open={notificationsOpen}
            onToggle={() => setNotificationsOpen((open) => !open)}
            onClose={() => setNotificationsOpen(false)}
          />
          <span className="avatar avatar-small">{initials}</span>
        </div>
      </header>
      <BranchAlerts hasBranchError={myBranches.isError || branches.isError} hasTenantError={tenant.isError} industryType={tenant.data?.industryType} />
      {roles.includes('ROLE_BUSINESS_OWNER') && branches.isSuccess && branches.data.length === 0 && (
        <section className="overview-banner workspace-banner" aria-label="Khởi tạo chi nhánh đầu tiên">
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
    <WorkspaceOverlays overlay={overlay} query={query} navigation={navigation} roles={roles} resourceType={resourceType.data} onQueryChange={setQuery} onClose={() => setOverlay(null)} onNavigate={go} />
    {mobileOpen && <button className="sidebar-close icon-button" aria-label="Đóng thanh điều hướng" onClick={() => setMobileOpen(false)}><X /></button>}
  </div>;
}
