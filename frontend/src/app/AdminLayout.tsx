import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { Activity, Building2, LayoutDashboard, LogOut, Menu, ShieldCheck, Users, X } from 'lucide-react';
import { useAuth } from '@/modules/auth/AuthContext';
import { ChangePasswordDialog } from '@/modules/auth/ChangePasswordDialog';

const adminNavigation = [
  { path: '/admin/dashboard', label: 'Tổng quan', icon: LayoutDashboard },
  { path: '/admin/tenants', label: 'Doanh nghiệp', icon: Building2 },
  { path: '/admin/owners', label: 'Chủ doanh nghiệp', icon: Users },
  { path: '/admin/audit', label: 'Nhật ký quản trị', icon: ShieldCheck },
  { path: '/admin/health', label: 'Tình trạng hệ thống', icon: Activity },
];

export function AdminLayout() {
  const { session, logout } = useAuth();
  const location = useLocation();
  const [showPassword, setShowPassword] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const current = adminNavigation.find((item) => location.pathname.startsWith(item.path));

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div className="workspace">
      <a href="#main-content" className="skip-link">Đi đến nội dung</a>
      {menuOpen && <button type="button" className="sidebar-scrim" aria-label="Đóng menu" onClick={() => setMenuOpen(false)} />}
      <aside className={`sidebar ${menuOpen ? 'sidebar-open' : ''}`}>
        <NavLink to="/admin/dashboard" className="brand">
          <span className="brand-mark"><span /><span /><span /><span /></span>
          <span>mimp<span className="brand-period">.</span><small>QUẢN TRỊ NỀN TẢNG</small></span>
        </NavLink>
        <div className="nav-group">ĐIỀU HÀNH NỀN TẢNG</div>
        <nav className="main-nav" aria-label="Điều hướng quản trị">
          {adminNavigation.map(({ path, label, icon: Icon }) => (
            <NavLink
              key={path}
              to={path}
              onClick={() => setMenuOpen(false)}
              className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
            >
              <Icon size={19} strokeWidth={1.8} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-user">
            <span className="avatar">{session?.fullName?.charAt(0).toUpperCase() ?? 'A'}</span>
            <div>
              <strong>{session?.fullName}</strong>
              <small>Quản trị nền tảng</small>
              <button type="button" className="sidebar-user-action" onClick={() => setShowPassword(true)}>Đổi mật khẩu</button>
            </div>
            <button type="button" className="icon-button" aria-label="Đăng xuất" onClick={() => void logout()}>
              <LogOut size={17} />
            </button>
          </div>
        </div>
      </aside>
      <div className="workspace-right">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="icon-button mobile-menu"
              aria-label="Mở menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen(!menuOpen)}
            >
              <Menu size={21} />
            </button>
            <strong>{current?.label ?? 'Quản trị nền tảng'}</strong>
          </div>
        </header>
        <main id="main-content" className="main-content"><Outlet /></main>
        <footer className="workspace-footer">
          <span>MIMP Platform Admin <span>© {new Date().getFullYear()}</span></span>
          <span>Khu vực quản trị độc lập dữ liệu doanh nghiệp.</span>
        </footer>
      </div>
      {showPassword && <ChangePasswordDialog onClose={() => setShowPassword(false)} />}
      {menuOpen && <button type="button" className="sidebar-close icon-button" aria-label="Đóng thanh điều hướng" onClick={() => setMenuOpen(false)}><X /></button>}
    </div>
  );
}
