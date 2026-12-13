import React, { Suspense, useState } from 'react';
import { RouteLoader } from '@/components/common/RouteLoader';
import { ErrorBoundary } from '@/components/common/ErrorBoundary';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Link2,
  Building2,
  User as UserIcon,
  Settings,
  LogOut,
  Sun,
  Moon,
  Menu,
  X,
  Package,
  LayoutDashboard,
  ClipboardList,
  Bell,
  HelpCircle,
} from 'lucide-react';
import { useAuth, ACCESS_STATES } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { Button } from '@/components/ui/Button';

export function StaffRestrictedLayout() {
  const { user, accessState, workspace, logout } = useAuth();
  const { resolvedTheme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isConnected = accessState === ACCESS_STATES.STAFF_READY && Boolean(workspace?.companyId);
  const isPending = accessState === ACCESS_STATES.CONNECTION_PENDING;

  const navItems = isConnected
    ? [
        { to: '/dashboard', label: 'My Dashboard', icon: LayoutDashboard },
        { to: '/staff/workspace', label: 'My Company', icon: Building2 },
        { to: '/staff/profile', label: 'My Profile', icon: UserIcon },
        { to: '/staff/settings', label: 'Personal Settings', icon: Settings },
        { to: '/staff/help', label: 'Help & Support', icon: HelpCircle },
      ]
    : [
        { to: '/staff/overview', label: 'Overview', icon: LayoutDashboard },
        { to: '/staff/connect', label: 'Connect to Company', icon: Link2 },
        { to: '/staff/requests', label: 'My Connection Requests', icon: ClipboardList },
        { to: '/staff/notifications', label: 'Notifications', icon: Bell },
        { to: '/staff/profile', label: 'My Profile', icon: UserIcon },
        { to: '/staff/settings', label: 'Personal Settings', icon: Settings },
        { to: '/staff/help', label: 'Help & Support', icon: HelpCircle },
      ];

  const handleSignOut = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col md:flex-row">
      {/* Desktop Compact Sidebar */}
      <aside
        aria-label="Staff Account Navigation"
        className="hidden md:flex md:w-60 md:flex-col border-r border-border bg-surface shrink-0"
      >
        <div className="h-14 px-4 border-b border-border flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-[6px] bg-primary text-primary-foreground flex items-center justify-center">
            <Package className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold tracking-tight text-foreground truncate">InventIQ</div>
            <div className="text-[11px] text-muted-foreground truncate">
              {isConnected ? workspace?.companyName || 'Staff Workspace' : 'Personal Staff Account'}
            </div>
          </div>
        </div>

        <div className="px-3 pt-4 pb-2">
          <div className="px-2.5 py-2 rounded-[6px] border border-border bg-background flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-muted-foreground">Status</span>
            {isConnected ? (
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-primary">
                <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden="true" />
                Connected
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-amber-800 dark:text-amber-400">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden="true" />
                {isPending ? 'Pending Approval' : 'Not connected'}
              </span>
            )}
          </div>
        </div>

        <nav className="flex-1 px-3 py-2 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end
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
        </nav>

        <div className="p-3 border-t border-border space-y-2">
          <div className="px-2 py-1 min-w-0">
            <div className="text-xs font-medium text-foreground truncate">
              {user?.fullName || user?.name || 'Staff Member'}
            </div>
            <div className="text-[11px] text-muted-foreground truncate">{user?.email || ''}</div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-full justify-start"
            onClick={handleSignOut}
          >
            <LogOut className="h-3.5 w-3.5 mr-2" aria-hidden="true" />
            Sign Out
          </Button>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-14 border-b border-border bg-surface px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 md:hidden">
            <button
              type="button"
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="p-2 rounded-[6px] border border-border text-foreground hover:bg-muted/50"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
            <span className="text-sm font-semibold text-foreground">InventIQ</span>
          </div>

          <div className="hidden md:flex items-center gap-2 text-xs text-muted-foreground">
            <span>{isConnected ? 'Assigned Workspace' : 'Account Workspace'}</span>
            <span aria-hidden="true">•</span>
            <span className="text-foreground font-medium">
              {isConnected
                ? `${workspace?.companyName || 'Company'} (${workspace?.employeeId || 'Staff'})`
                : isPending
                  ? 'Connection request pending approval'
                  : 'Not connected to a company'}
            </span>
          </div>

          <div className="flex items-center gap-2">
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
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="md:hidden"
              onClick={handleSignOut}
            >
              <LogOut className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
              Sign Out
            </Button>
          </div>
        </header>

        {/* Mobile Navigation Drawer */}
        {mobileMenuOpen && (
          <nav
            aria-label="Mobile Staff Navigation"
            className="md:hidden border-b border-border bg-surface px-4 py-3 space-y-1"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 px-3 py-2.5 rounded-[6px] text-sm font-medium transition-colors ${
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
          </nav>
        )}

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-4xl w-full mx-auto">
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
