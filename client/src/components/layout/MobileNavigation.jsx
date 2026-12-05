import React, { useEffect, useRef } from 'react';
import { NavLink } from 'react-router-dom';
import { X, Boxes, LogOut } from 'lucide-react';
import { useSidebar } from '@/context/SidebarContext';
import { useAuth } from '@/context/AuthContext';
import { getAuthorizedNavGroups } from '@/config/navigation';
import { cn } from '@/utils/cn';

export function MobileNavigation() {
  const { isMobileOpen, closeMobile } = useSidebar();
  const { user, logout } = useAuth();
  const closeBtnRef = useRef(null);
  const prevFocusRef = useRef(null);

  const navGroups = getAuthorizedNavGroups(user?.role);

  useEffect(() => {
    if (!isMobileOpen) return undefined;
    prevFocusRef.current = document.activeElement;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    requestAnimationFrame(() => closeBtnRef.current?.focus());

    const handleEsc = (e) => {
      if (e.key === 'Escape') closeMobile();
    };
    document.addEventListener('keydown', handleEsc);

    return () => {
      document.removeEventListener('keydown', handleEsc);
      document.body.style.overflow = prevOverflow;
      prevFocusRef.current?.focus?.();
    };
  }, [isMobileOpen, closeMobile]);

  if (!isMobileOpen) return null;

  return (
    <div className="fixed inset-0 z-50 lg:hidden flex">
      <div
        className="fixed inset-0 bg-black/40"
        onClick={closeMobile}
        aria-hidden="true"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Mobile navigation"
        className="relative z-10 w-72 max-w-[85vw] h-full bg-[var(--iq-sidebar)] text-[var(--iq-sidebar-foreground)] flex flex-col border-r border-border shadow-[var(--iq-shadow-lg)] animate-fadeIn"
      >
        <div className="h-14 px-4 flex items-center justify-between border-b border-border">
          <div className="flex items-center gap-2.5">
            <div className="h-7 w-7 rounded-[6px] bg-primary flex items-center justify-center text-primary-foreground">
              <Boxes className="h-4 w-4" aria-hidden="true" />
            </div>
            <span className="font-semibold text-[15px] text-foreground tracking-tight">InventIQ</span>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            aria-label="Close navigation menu"
            onClick={closeMobile}
            className="p-2 rounded-md text-[var(--iq-sidebar-muted)] hover:text-foreground hover:bg-[var(--iq-sidebar-active-bg)] cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-4" aria-label="Mobile menu">
          {navGroups.map((group) => (
            <div key={group.id} className="space-y-0.5">
              <p className="px-3 pb-1 text-[11px] font-medium uppercase tracking-wider text-[var(--iq-sidebar-muted)]">
                {group.label}
              </p>
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.id}
                    to={item.path}
                    onClick={closeMobile}
                    className={({ isActive }) =>
                      cn(
                        'relative flex items-center gap-2.5 px-3 py-2 rounded-[6px] text-sm font-medium transition-colors',
                        isActive
                          ? 'bg-[var(--iq-sidebar-active-bg)] text-foreground font-semibold'
                          : 'text-[var(--iq-sidebar-muted)] hover:bg-[var(--iq-sidebar-active-bg)]/60 hover:text-foreground'
                      )
                    }
                  >
                    {({ isActive }) => (
                      <>
                        {isActive && (
                          <span
                            aria-hidden="true"
                            className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r bg-[var(--iq-sidebar-active)]"
                          />
                        )}
                        <Icon
                          className={cn('h-4 w-4 shrink-0', isActive ? 'text-[var(--iq-sidebar-active)]' : '')}
                          aria-hidden="true"
                        />
                        <span>{item.label}</span>
                      </>
                    )}
                  </NavLink>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="p-3 border-t border-border">
          <button
            type="button"
            onClick={() => {
              closeMobile();
              logout();
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-[6px] text-sm font-medium text-[var(--iq-sidebar-muted)] hover:text-destructive hover:bg-[var(--iq-destructive-bg)] transition-colors cursor-pointer"
          >
            <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </div>
  );
}
