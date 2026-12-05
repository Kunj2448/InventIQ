import React, { useMemo } from 'react';
import { NavLink } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Boxes, LogOut } from 'lucide-react';
import { useSidebar } from '@/context/SidebarContext';
import { useAuth } from '@/context/AuthContext';
import { getAuthorizedNavGroups } from '@/config/navigation';
import { Tooltip } from '@/components/ui/Dialog';
import { cn } from '@/utils/cn';

export function Sidebar() {
  const { isCollapsed, toggleCollapse } = useSidebar();
  const { user, logout } = useAuth();

  const navGroups = useMemo(() => getAuthorizedNavGroups(user?.role), [user?.role]);

  return (
    <aside
      aria-label="Primary sidebar"
      className={cn(
        'hidden lg:flex flex-col shrink-0 h-screen sticky top-0 bg-[var(--iq-sidebar)] text-[var(--iq-sidebar-foreground)] border-r border-border transition-[width] duration-200 select-none z-30',
        isCollapsed ? 'w-16' : 'w-[232px]'
      )}
    >
      {/* Brand Header */}
      <div className="h-14 px-3.5 flex items-center justify-between border-b border-border shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="h-7 w-7 rounded-[6px] bg-primary flex items-center justify-center text-primary-foreground shrink-0">
            <Boxes className="h-4 w-4" aria-hidden="true" />
          </div>
          {!isCollapsed && (
            <span className="font-semibold text-[15px] text-foreground tracking-tight truncate">
              InventIQ
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={toggleCollapse}
          aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-expanded={!isCollapsed}
          className="p-1.5 rounded-md text-[var(--iq-sidebar-muted)] hover:text-foreground hover:bg-[var(--iq-sidebar-active-bg)] transition-colors cursor-pointer"
        >
          {isCollapsed ? (
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          ) : (
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Grouped Navigation */}
      <nav className="flex-1 overflow-y-auto py-3 px-2.5 space-y-4" aria-label="Main navigation">
        {navGroups.map((group) => (
          <div key={group.id} className="space-y-0.5">
            {!isCollapsed && (
              <p className="px-2.5 pb-1 text-[11px] font-medium uppercase tracking-wider text-[var(--iq-sidebar-muted)]">
                {group.label}
              </p>
            )}
            {group.items.map((item) => {
              const Icon = item.icon;
              const linkEl = (
                <NavLink
                  key={item.id}
                  to={item.path}
                  aria-label={isCollapsed ? item.label : undefined}
                  className={({ isActive }) =>
                    cn(
                      'relative flex items-center gap-2.5 px-2.5 py-1.5 rounded-[6px] text-[13.5px] font-medium transition-colors duration-150',
                      isCollapsed && 'justify-center px-0',
                      isActive
                        ? 'bg-[var(--iq-sidebar-active-bg)] text-foreground font-semibold'
                        : 'text-[var(--iq-sidebar-muted)] hover:bg-[var(--iq-sidebar-active-bg)]/60 hover:text-foreground'
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive && !isCollapsed && (
                        <span
                          aria-hidden="true"
                          className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r bg-[var(--iq-sidebar-active)]"
                        />
                      )}
                      <Icon
                        className={cn(
                          'h-4 w-4 shrink-0',
                          isActive ? 'text-[var(--iq-sidebar-active)]' : ''
                        )}
                        aria-hidden="true"
                      />
                      {!isCollapsed && <span className="truncate">{item.label}</span>}
                    </>
                  )}
                </NavLink>
              );

              if (isCollapsed) {
                return (
                  <Tooltip key={item.id} content={item.label}>
                    <div className="w-full">{linkEl}</div>
                  </Tooltip>
                );
              }

              return linkEl;
            })}
          </div>
        ))}
      </nav>

      {/* Compact User & Sign Out Footer */}
      <div className="p-2.5 border-t border-border shrink-0 space-y-1">
        {!isCollapsed && user && (
          <div className="px-2.5 py-1.5">
            <p className="text-xs font-medium text-foreground truncate">{user.fullName}</p>
            <p className="text-[11px] text-[var(--iq-sidebar-muted)] capitalize">{user.role}</p>
          </div>
        )}
        <button
          type="button"
          onClick={logout}
          aria-label="Sign out"
          className={cn(
            'w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-[6px] text-[13px] font-medium text-[var(--iq-sidebar-muted)] hover:text-destructive hover:bg-[var(--iq-destructive-bg)] transition-colors cursor-pointer',
            isCollapsed && 'justify-center px-0'
          )}
        >
          <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
          {!isCollapsed && <span>Sign Out</span>}
        </button>
      </div>
    </aside>
  );
}
