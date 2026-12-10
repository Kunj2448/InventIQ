import React from 'react';
import { NavLink, Link } from 'react-router-dom';
import { PanelLeftClose, PanelLeftOpen, Building2, UserCog, Settings, HelpCircle, LayoutDashboard } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useSidebar } from '@/context/SidebarContext';
import { useBusinessIdentity } from '@/hooks/useBusinessIdentity';
import { getAuthorizedNavGroups } from '@/config/navigation';
import { Tooltip } from '@/components/ui/Dialog';
import { cn } from '@/utils/cn';
import { APP_INFO } from '@/config/appInfo';

export function Sidebar() {
  const { user, workspace, permissions, isAdmin } = useAuth();
  const { isCollapsed, toggleCollapse } = useSidebar();
  const { businessName } = useBusinessIdentity();
  const navGroups = getAuthorizedNavGroups(
    {
      role: user?.role,
      companyRole: workspace?.companyRole,
      isAdmin,
      permissions,
    }
  );

  return (
    <aside
      aria-label="Primary sidebar navigation"
      className={cn(
        'hidden lg:flex flex-col shrink-0 bg-[var(--iq-sidebar)] text-[var(--iq-sidebar-foreground)] border-r border-border transition-[width] duration-200 ease-out sticky top-0 h-screen z-30',
        isCollapsed ? 'w-[64px]' : 'w-[224px]'
      )}
    >
      {/* Compact Brand & Real Business Identity Header */}
      <div className="h-12 flex items-center justify-between px-3 border-b border-border shrink-0">
        {!isCollapsed ? (
          <Link to="/dashboard" className="flex items-center gap-2.5 min-w-0 group">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[5px] bg-primary text-primary-foreground font-bold text-xs tracking-tight">
              IQ
            </div>
            <div className="min-w-0">
              <p className="text-[13px] font-semibold leading-tight text-foreground truncate">
                {workspace?.companyName || businessName}
              </p>
              <p className="text-[10.5px] text-muted-foreground capitalize leading-tight">
                {isAdmin ? 'Admin Console' : 'Staff Terminal'}
              </p>
            </div>
          </Link>
        ) : (
          <Link to="/dashboard" aria-label="InventIQ Dashboard" className="mx-auto">
            <div className="flex h-7 w-7 items-center justify-center rounded-[5px] bg-primary text-primary-foreground font-bold text-xs tracking-tight">
              IQ
            </div>
          </Link>
        )}

        {!isCollapsed && (
          <button
            type="button"
            onClick={toggleCollapse}
            aria-label="Collapse sidebar"
            className="p-1.5 rounded-[5px] text-muted-foreground hover:text-foreground hover:bg-surface-hover transition-colors cursor-pointer"
          >
            <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {isCollapsed && (
        <div className="flex justify-center py-2 border-b border-border">
          <Tooltip content="Expand sidebar" side="right">
            <button
              type="button"
              onClick={toggleCollapse}
              aria-label="Expand sidebar"
              className="p-1.5 rounded-[5px] text-muted-foreground hover:text-foreground hover:bg-surface-hover transition-colors cursor-pointer"
            >
              <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
            </button>
          </Tooltip>
        </div>
      )}

      {/* Navigation Groups */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4">
        {!isAdmin && !navGroups.some((g) => g.items.some((i) => i.path === '/dashboard')) && (
          <div className="space-y-0.5">
            {!isCollapsed && (
              <p className="px-2.5 pb-1 text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
                Overview
              </p>
            )}
            <NavLink
              to="/dashboard"
              className={({ isActive }) =>
                cn(
                  'relative flex items-center gap-2.5 rounded-[5px] px-2.5 py-1.5 text-[13px] font-medium transition-colors',
                  isActive
                    ? 'bg-[var(--iq-sidebar-active-bg)] text-foreground font-semibold shadow-[var(--iq-shadow-xs)]'
                    : 'text-[var(--iq-sidebar-muted)] hover:bg-surface-hover hover:text-foreground',
                  isCollapsed && 'justify-center px-0'
                )
              }
            >
              <LayoutDashboard className="h-4 w-4 shrink-0" aria-hidden="true" />
              {!isCollapsed && <span className="truncate">My Dashboard</span>}
            </NavLink>
          </div>
        )}
        {navGroups.map((group) => (
          <div key={group.id} className="space-y-0.5">
            {!isCollapsed && (
              <p className="px-2.5 pb-1 text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
                {group.label}
              </p>
            )}
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const linkEl = (
                  <NavLink
                    key={item.id}
                    to={item.path}
                    aria-label={isCollapsed ? item.label : undefined}
                    className={({ isActive }) =>
                      cn(
                        'relative flex items-center gap-2.5 rounded-[5px] px-2.5 py-1.5 text-[13px] font-medium transition-colors',
                        isCollapsed && 'justify-center px-0 py-2',
                        isActive
                          ? 'bg-[var(--iq-sidebar-active-bg)] text-foreground font-semibold shadow-[var(--iq-shadow-xs)]'
                          : 'text-[var(--iq-sidebar-muted)] hover:bg-surface-hover hover:text-foreground'
                      )
                    }
                  >
                    {({ isActive }) => (
                      <>
                        {isActive && !isCollapsed && (
                          <span
                            aria-hidden="true"
                            className="absolute left-0 top-1.5 bottom-1.5 w-[2.5px] rounded-r bg-primary"
                          />
                        )}
                        <Icon
                          className={cn(
                            'h-4 w-4 shrink-0',
                            isActive ? 'text-primary' : 'text-[var(--iq-sidebar-muted)]'
                          )}
                          aria-hidden="true"
                        />
                        {!isCollapsed && <span className="truncate">{item.label}</span>}
                      </>
                    )}
                  </NavLink>
                );

                return isCollapsed ? (
                  <Tooltip key={item.id} content={item.label} side="right">
                    {linkEl}
                  </Tooltip>
                ) : (
                  linkEl
                );
              })}
            </div>
          </div>
        ))}
        {!isAdmin && (
          <div className="space-y-0.5 pt-2 border-t border-border">
            {!isCollapsed && (
              <p className="px-2.5 pb-1 text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
                Staff Account
              </p>
            )}
            {[
              { to: '/staff/company', label: 'My Company', icon: Building2 },
              { to: '/staff/profile', label: 'My Profile & Security', icon: UserCog },
              { to: '/staff/settings', label: 'Personal Settings', icon: Settings },
              { to: '/staff/help', label: 'Help & Support', icon: HelpCircle },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    cn(
                      'relative flex items-center gap-2.5 rounded-[5px] px-2.5 py-1.5 text-[13px] font-medium transition-colors',
                      isActive
                        ? 'bg-[var(--iq-sidebar-active-bg)] text-foreground font-semibold shadow-[var(--iq-shadow-xs)]'
                        : 'text-[var(--iq-sidebar-muted)] hover:bg-surface-hover hover:text-foreground',
                      isCollapsed && 'justify-center px-0'
                    )
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {!isCollapsed && <span className="truncate">{item.label}</span>}
                </NavLink>
              );
            })}
          </div>
        )}
      </nav>

      {/* Subtle System Status Footer (no duplicate profile/logout controls) */}
      {!isCollapsed && (
        <div className="px-3.5 py-2.5 border-t border-border text-[11px] text-muted-foreground flex items-center justify-between">
          <span>{APP_INFO.edition}</span>
          <span className="font-mono text-[10px]">{APP_INFO.version}</span>
        </div>
      )}
    </aside>
  );
}
