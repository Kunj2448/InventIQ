import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { RouteLoader } from '@/components/common/RouteLoader';
import { ErrorBoundary } from '@/components/common/ErrorBoundary';
import { NavLink, Outlet, useLocation, useNavigate, Link } from 'react-router-dom';
import {
  LayoutDashboard,
  Building2,
  Users,
  UserCheck,
  BarChart3,
  Activity,
  ShieldAlert,
  KeyRound,
  ScrollText,
  Settings,
  UserCog,
  LogOut,
  Sun,
  Moon,
  Menu,
  X,
  Search,
  Bell,
  ChevronLeft,
  ChevronRight,
  Shield,
  ChevronDown,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { notificationService } from '@/services/notificationService';
import { Button } from '@/components/ui/Button';
import { APP_INFO } from '@/config/appInfo';

const NAV_GROUPS = [
  {
    label: 'OVERVIEW',
    items: [{ to: '/platform/dashboard', label: 'Dashboard', icon: LayoutDashboard }],
  },
  {
    label: 'MANAGEMENT',
    items: [
      { to: '/platform/companies', label: 'Companies', icon: Building2 },
      { to: '/platform/users', label: 'Users', icon: Users },
      { to: '/platform/memberships', label: 'Memberships', icon: UserCheck },
    ],
  },
  {
    label: 'MONITORING',
    items: [
      { to: '/platform/analytics', label: 'Analytics', icon: BarChart3 },
      { to: '/platform/system-health', label: 'System Health', icon: Activity },
    ],
  },
  {
    label: 'SECURITY',
    items: [
      { to: '/platform/security', label: 'Security Events', icon: ShieldAlert },
      { to: '/platform/sessions', label: 'Active Sessions', icon: KeyRound },
      { to: '/platform/audit-logs', label: 'Audit Logs', icon: ScrollText },
    ],
  },
  {
    label: 'CONFIGURATION',
    items: [{ to: '/platform/settings', label: 'Platform Settings', icon: Settings }],
  },
  {
    label: 'ACCOUNT',
    items: [{ to: '/platform/profile', label: 'My Profile & Security', icon: UserCog }],
  },
];

const ROUTE_LABELS = {
  platform: 'Platform',
  dashboard: 'Dashboard',
  companies: 'Companies',
  users: 'Users',
  memberships: 'Memberships',
  analytics: 'Analytics',
  'system-health': 'System Health',
  security: 'Security Events',
  sessions: 'Active Sessions',
  'audit-logs': 'Audit Logs',
  settings: 'Platform Settings',
  profile: 'My Profile & Security',
};

export function PlatformLayout() {
  const { user, logout } = useAuth();
  const { resolvedTheme, toggleTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchTarget, setSearchTarget] = useState('companies');
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [platformAlerts, setPlatformAlerts] = useState([]);
  const [platformUnread, setPlatformUnread] = useState(0);
  const notifContainerRef = useRef(null);
  const profileContainerRef = useRef(null);

  useEffect(() => {
    if (!notificationsOpen && !profileMenuOpen) return undefined;
    const handleOutside = (e) => {
      if (notificationsOpen && notifContainerRef.current && !notifContainerRef.current.contains(e.target)) {
        setNotificationsOpen(false);
      }
      if (profileMenuOpen && profileContainerRef.current && !profileContainerRef.current.contains(e.target)) {
        setProfileMenuOpen(false);
      }
    };
    const handleKey = (e) => {
      if (e.key === 'Escape') {
        setNotificationsOpen(false);
        setProfileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [notificationsOpen, profileMenuOpen]);

  useEffect(() => {
    let active = true;
    if (typeof notificationService?.getPlatformNotifications !== 'function') return undefined;
    notificationService
      .getPlatformNotifications({ limit: 5 })
      .then((res) => {
        if (!active || !res?.success) return;
        setPlatformAlerts(Array.isArray(res.data?.notifications) ? res.data.notifications : []);
        setPlatformUnread(Number(res.data?.unreadCount || 0));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [location.pathname]);

  const breadcrumbs = useMemo(() => {
    const parts = location.pathname.split('/').filter(Boolean);
    return parts.map((part, idx) => {
      const path = `/${parts.slice(0, idx + 1).join('/')}`;
      const label = ROUTE_LABELS[part] || (part.length > 16 ? `${part.slice(0, 8)}...` : part);
      return { path, label, isLast: idx === parts.length - 1 };
    });
  }, [location.pathname]);

  const handleSignOut = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const handleGlobalSearch = (e) => {
    e.preventDefault();
    const q = searchQuery.trim();
    const base =
      searchTarget === 'users'
        ? '/platform/users'
        : searchTarget === 'memberships'
          ? '/platform/memberships'
          : searchTarget === 'audit-logs'
            ? '/platform/audit-logs'
            : '/platform/companies';
    navigate(q ? `${base}?search=${encodeURIComponent(q)}` : base);
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside
        aria-label="Platform Administration Navigation"
        className={`hidden md:flex md:flex-col border-r border-border bg-surface shrink-0 transition-all duration-200 ${
          collapsed ? 'md:w-16' : 'md:w-64'
        }`}
      >
        <div className="h-14 px-3 border-b border-border flex items-center justify-between gap-2">
          <Link to="/platform/dashboard" className="flex items-center gap-2.5 min-w-0">
            <div className="h-8 w-8 rounded-[6px] bg-primary text-primary-foreground flex items-center justify-center shrink-0">
              <Shield className="h-4 w-4" aria-hidden="true" />
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <div className="text-sm font-semibold tracking-tight text-foreground truncate">
                  InventIQ
                </div>
                <div className="text-[11px] text-muted-foreground truncate">
                  Platform Administration
                </div>
              </div>
            )}
          </Link>
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="p-1.5 rounded-[6px] text-muted-foreground hover:text-foreground hover:bg-muted/50 shrink-0"
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4">
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              {!collapsed && (
                <div className="px-2.5 mb-1.5 text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
                  {group.label}
                </div>
              )}
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      title={collapsed ? item.label : undefined}
                      className={({ isActive }) =>
                        `flex items-center gap-2.5 px-2.5 py-2 rounded-[6px] text-sm font-medium transition-colors ${
                          isActive
                            ? 'bg-primary/10 text-primary'
                            : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'
                        } ${collapsed ? 'justify-center' : ''}`
                      }
                    >
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      {!collapsed && <span className="truncate">{item.label}</span>}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="p-3 border-t border-border space-y-2">
          {!collapsed && (
            <div className="px-2 py-1 flex items-center justify-between text-[11px] text-muted-foreground">
              <span>{APP_INFO.edition}</span>
              <span className="font-mono">{APP_INFO.version}</span>
            </div>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            className={`w-full ${collapsed ? 'justify-center px-0' : 'justify-start'}`}
            onClick={handleSignOut}
            title="Sign Out"
          >
            <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {!collapsed && <span className="ml-2">Sign Out</span>}
          </Button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header */}
        <header className="h-14 border-b border-border bg-surface px-4 sm:px-6 flex items-center justify-between gap-3 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="md:hidden p-2 rounded-[6px] border border-border text-foreground hover:bg-muted/50"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>

            <nav aria-label="Breadcrumb" className="hidden sm:flex items-center gap-1.5 text-xs min-w-0">
              <span className="font-semibold text-foreground shrink-0">
                InventIQ Platform Administration
              </span>
              {breadcrumbs.slice(1).map((bc) => (
                <React.Fragment key={bc.path}>
                  <span className="text-muted-foreground" aria-hidden="true">
                    /
                  </span>
                  {bc.isLast ? (
                    <span className="font-medium text-foreground truncate">{bc.label}</span>
                  ) : (
                    <Link
                      to={bc.path}
                      className="text-muted-foreground hover:text-foreground truncate"
                    >
                      {bc.label}
                    </Link>
                  )}
                </React.Fragment>
              ))}
            </nav>

            <span className="sm:hidden text-sm font-semibold text-foreground truncate">
              Platform Console
            </span>
          </div>

          <div className="flex items-center gap-2">
            {/* Global Platform Search */}
            <form
              onSubmit={handleGlobalSearch}
              className="hidden xl:flex items-center rounded-[6px] border border-border bg-background overflow-hidden"
            >
              <select
                aria-label="Platform search scope"
                value={searchTarget}
                onChange={(e) => setSearchTarget(e.target.value)}
                className="h-8 px-2 text-xs bg-transparent text-muted-foreground border-r border-border focus:outline-none"
              >
                <option value="companies">Companies</option>
                <option value="users">Users</option>
                <option value="memberships">Memberships</option>
                <option value="audit-logs">Audit Logs</option>
              </select>
              <div className="relative flex items-center">
                <Search className="h-3.5 w-3.5 text-muted-foreground ml-2.5" aria-hidden="true" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search platform..."
                  aria-label="Global platform search"
                  className="h-8 w-44 px-2 text-xs bg-transparent text-foreground placeholder:text-muted-foreground focus:outline-none"
                />
              </div>
            </form>

            {/* Platform Notifications / Quick Attention */}
            <div ref={notifContainerRef} className="relative">
              <button
                type="button"
                aria-label="Platform alerts"
                aria-expanded={notificationsOpen}
                aria-haspopup="dialog"
                onClick={() => {
                  setNotificationsOpen((v) => !v);
                  setProfileMenuOpen(false);
                }}
                className="relative p-2 rounded-[6px] border border-border bg-background text-muted-foreground hover:text-foreground transition-colors"
              >
                <Bell className="h-4 w-4" aria-hidden="true" />
              </button>
              {platformUnread > 0 && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-primary text-primary-foreground text-[10px] font-semibold flex items-center justify-center"
                >
                  {platformUnread > 9 ? '9+' : platformUnread}
                </span>
              )}
              {notificationsOpen && (
                <div
                  role="dialog"
                  aria-label="Platform notifications"
                  className="absolute right-0 mt-2 w-80 rounded-[8px] border border-border bg-surface shadow-lg p-3 z-30 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-foreground">Platform Notifications</span>
                    <Link
                      to="/platform/notifications"
                      onClick={() => setNotificationsOpen(false)}
                      className="text-[11px] text-primary hover:underline"
                    >
                      View all
                    </Link>
                  </div>
                  {platformAlerts.length === 0 ? (
                    <p className="text-xs text-muted-foreground py-2">No recent platform notifications.</p>
                  ) : (
                    <ul className="divide-y divide-border max-h-52 overflow-y-auto">
                      {platformAlerts.map((a) => (
                        <li key={a._id} className="py-1.5 text-xs">
                          <div className="font-medium text-foreground truncate">{a.title}</div>
                          <div className="text-[11px] text-muted-foreground line-clamp-2">{a.message}</div>
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="flex flex-wrap gap-2 pt-1 border-t border-border">
                    <Link
                      to="/platform/security"
                      onClick={() => setNotificationsOpen(false)}
                      className="text-[11px] text-primary hover:underline"
                    >
                      Security Events
                    </Link>
                    <Link
                      to="/platform/audit-logs"
                      onClick={() => setNotificationsOpen(false)}
                      className="text-[11px] text-primary hover:underline"
                    >
                      Audit Logs
                    </Link>
                  </div>
                </div>
              )}
            </div>

            {/* Theme Switcher */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={resolvedTheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              className="p-2 rounded-[6px] border border-border bg-background text-muted-foreground hover:text-foreground transition-colors"
            >
              {resolvedTheme === 'dark' ? (
                <Sun className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4" aria-hidden="true" />
              )}
            </button>

            {/* Profile Dropdown */}
            <div ref={profileContainerRef} className="relative">
              <button
                type="button"
                title="Super Admin profile menu"
                aria-expanded={profileMenuOpen}
                aria-haspopup="menu"
                onClick={() => {
                  setProfileMenuOpen((v) => !v);
                  setNotificationsOpen(false);
                }}
                className="flex items-center gap-2 px-2.5 py-1.5 rounded-[6px] border border-border bg-background text-xs font-medium text-foreground hover:bg-muted/50"
              >
                <span className="h-5 w-5 rounded-full bg-primary/15 text-primary flex items-center justify-center text-[11px] font-semibold">
                  {(user?.fullName || user?.name || 'S').charAt(0).toUpperCase()}
                </span>
                <span className="hidden sm:inline max-w-[120px] truncate">
                  {user?.fullName || user?.name || 'Platform Owner'}
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
              </button>
              {profileMenuOpen && (
                <div
                  role="menu"
                  aria-label="Super Admin account options"
                  className="absolute right-0 mt-2 w-56 rounded-[8px] border border-border bg-surface shadow-lg p-2 z-30 space-y-1"
                >
                  <div className="px-2 py-1.5 border-b border-border">
                    <div className="text-xs font-semibold text-foreground truncate">
                      {user?.fullName || user?.name || 'Platform Owner'}
                    </div>
                    <div className="text-[11px] text-muted-foreground truncate">
                      {user?.email || 'Super Admin'}
                    </div>
                  </div>
                  <Link
                    to="/platform/profile"
                    role="menuitem"
                    onClick={() => setProfileMenuOpen(false)}
                    className="block px-2 py-1.5 rounded-[6px] text-xs text-foreground hover:bg-muted/50"
                  >
                    My Profile & Security
                  </Link>
                  <Link
                    to="/platform/sessions"
                    role="menuitem"
                    onClick={() => setProfileMenuOpen(false)}
                    className="block px-2 py-1.5 rounded-[6px] text-xs text-foreground hover:bg-muted/50"
                  >
                    Active Sessions
                  </Link>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleSignOut}
                    className="w-full text-left px-2 py-1.5 rounded-[6px] text-xs text-red-600 dark:text-red-400 hover:bg-muted/50"
                  >
                    Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <nav
            aria-label="Mobile Platform Navigation"
            className="md:hidden border-b border-border bg-surface px-4 py-3 space-y-3 max-h-[75vh] overflow-y-auto"
          >
            {NAV_GROUPS.map((group) => (
              <div key={group.label}>
                <div className="px-2 mb-1 text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
                  {group.label}
                </div>
                <div className="space-y-0.5">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    return (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        onClick={() => setMobileMenuOpen(false)}
                        className={({ isActive }) =>
                          `flex items-center gap-2.5 px-3 py-2 rounded-[6px] text-sm font-medium transition-colors ${
                            isActive
                              ? 'bg-primary/10 text-primary'
                              : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'
                          }`
                        }
                      >
                        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>{item.label}</span>
                      </NavLink>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
        )}

        {/* Main Content */}
        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
          <ErrorBoundary level="page">
            <Suspense fallback={<RouteLoader />}>
              <Outlet />
            </Suspense>
          </ErrorBoundary>
        </main>
      </div>
    </div>
  );
}
