import React, { useEffect, useRef } from 'react';
import { NavLink } from 'react-router-dom';
import { X, LogOut } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useSidebar } from '@/context/SidebarContext';
import { useBusinessIdentity } from '@/hooks/useBusinessIdentity';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import { getAuthorizedNavGroups } from '@/config/navigation';
import { cn } from '@/utils/cn';

export function MobileNavigation() {
  const { user, workspace, permissions, isAdmin, logout } = useAuth();
  const { isMobileOpen, closeMobile } = useSidebar();
  const { businessName } = useBusinessIdentity();
  const drawerRef = useRef(null);
  const navGroups = getAuthorizedNavGroups({
    role: user?.role,
    companyRole: workspace?.companyRole,
    isAdmin,
    permissions,
    includeStaffAccount: true,
  });

  useFocusTrap(isMobileOpen, drawerRef, closeMobile);

  useEffect(() => {
    if (!isMobileOpen) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [isMobileOpen]);

  if (!isMobileOpen) return null;

  return (
    <div className="fixed inset-0 z-50 lg:hidden flex">
      <div
        className="fixed inset-0 bg-black/45 animate-fadeIn"
        onClick={closeMobile}
        aria-hidden="true"
      />

      <aside
        ref={drawerRef}
        role="dialog"
        aria-modal="true"
        aria-label="Mobile navigation"
        tabIndex={-1}
        className="relative w-72 max-w-[85vw] bg-[var(--iq-sidebar)] text-[var(--iq-sidebar-foreground)] border-r border-border flex flex-col h-full shadow-[var(--iq-shadow-lg)] z-10 focus:outline-none"
      >
        <div className="h-12 flex items-center justify-between px-4 border-b border-border shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-7 w-7 items-center justify-center rounded-[5px] bg-primary text-primary-foreground font-bold text-xs">
              IQ
            </div>
            <div className="min-w-0">
              <p className="text-[13px] font-semibold leading-tight text-foreground truncate">
                {workspace?.companyName || businessName}
              </p>
              <p className="text-[10.5px] text-muted-foreground capitalize">
                {isAdmin ? 'Company Admin' : 'Staff'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={closeMobile}
            aria-label="Close navigation menu"
            className="p-1.5 rounded-[5px] text-muted-foreground hover:text-foreground hover:bg-surface-hover"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {navGroups.map((group) => (
            <div key={group.id} className="space-y-1">
              <p className="px-3 text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
                {group.label}
              </p>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.id}
                      to={item.path}
                      onClick={closeMobile}
                      className={({ isActive }) =>
                        cn(
                          'relative flex items-center gap-3 rounded-[5px] px-3 py-2 text-sm font-medium transition-colors',
                          isActive
                            ? 'bg-[var(--iq-sidebar-active-bg)] text-foreground font-semibold shadow-[var(--iq-shadow-xs)]'
                            : 'text-[var(--iq-sidebar-muted)] hover:bg-surface-hover hover:text-foreground'
                        )
                      }
                    >
                      {({ isActive }) => (
                        <>
                          {isActive && (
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
                          <span>{item.label}</span>
                        </>
                      )}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="p-3 border-t border-border flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-foreground truncate">{user?.fullName || 'User'}</p>
            <p className="text-[11px] text-muted-foreground truncate">{user?.email || ''}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              closeMobile();
              logout();
            }}
            aria-label="Sign out"
            className="p-2 rounded-[5px] text-muted-foreground hover:text-destructive hover:bg-[var(--iq-destructive-bg)]"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </aside>
    </div>
  );
}
