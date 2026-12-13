import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Settings, LogOut, ChevronDown, User } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { Avatar } from '@/components/ui/DataDisplay';

export function ProfileMenu() {
  const { user, isAdmin, workspace, accessState, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const menuRef = useRef(null);
  const triggerRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const rafId = requestAnimationFrame(() => {
      const firstItem = menuRef.current?.querySelector('[role="menuitem"]:not([disabled])');
      firstItem?.focus();
    });
    const handleOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleKey = (e) => {
      if (e.key === 'Escape') {
        setOpen(false);
        requestAnimationFrame(() => triggerRef.current?.focus());
        return;
      }
      if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && menuRef.current) {
        e.preventDefault();
        const items = Array.from(menuRef.current.querySelectorAll('[role="menuitem"]:not([disabled])'));
        if (items.length === 0) return;
        const idx = items.indexOf(document.activeElement);
        const nextIdx =
          e.key === 'ArrowDown'
            ? (idx + 1) % items.length
            : (idx - 1 + items.length) % items.length;
        items[nextIdx].focus();
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      cancelAnimationFrame(rafId);
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const handleLogout = async () => {
    setOpen(false);
    await logout();
    navigate('/login', { replace: true });
  };

  const displayName = user?.fullName || 'User';
  const roleLabel =
    workspace?.companyRole === 'company_admin'
      ? 'Company Admin'
      : workspace?.companyRole === 'staff'
      ? 'Staff'
      : user?.platformRole === 'super_admin'
      ? 'Super Admin'
      : user?.role || 'Staff';
  const profileRoute = accessState === 'STAFF_READY' ? '/staff/profile' : '/account/profile';

  return (
    <div ref={menuRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        title="User profile menu"
        aria-expanded={open}
        aria-haspopup="menu"
        className="flex items-center gap-2 p-1 pr-2 rounded-[5px] hover:bg-surface-hover transition-colors cursor-pointer"
      >
        <Avatar name={displayName} size="sm" />
        <div className="hidden md:block text-left">
          <p className="text-xs font-semibold text-foreground leading-tight max-w-[120px] truncate">
            {displayName}
          </p>
          <p className="text-[10.5px] text-muted-foreground leading-tight">
            {roleLabel}
          </p>
        </div>
        <ChevronDown className="h-3.5 w-3.5 text-muted-foreground hidden md:block" aria-hidden="true" />
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Account options"
          className="absolute right-0 mt-1.5 w-56 rounded-[8px] border border-border bg-surface-elevated shadow-[var(--iq-shadow-lg)] z-50 p-1 animate-fadeIn"
        >
          <div className="px-2.5 py-2 border-b border-border mb-1">
            <p className="text-xs font-semibold text-foreground truncate">{displayName}</p>
            {user?.email && (
              <p className="text-[11px] text-muted-foreground truncate">{user.email}</p>
            )}
            <span className="inline-block mt-1 px-1.5 py-0.5 text-[10px] uppercase font-semibold rounded-[4px] bg-accent text-accent-foreground">
              {roleLabel}
            </span>
          </div>

          <div className="space-y-0.5">
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                navigate(profileRoute);
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 text-xs font-medium text-foreground rounded-[5px] hover:bg-surface-hover transition-colors cursor-pointer"
            >
              <User className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
              <span>My Profile</span>
            </button>
            {isAdmin && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  navigate('/settings');
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 text-xs font-medium text-foreground rounded-[5px] hover:bg-surface-hover transition-colors cursor-pointer"
              >
                <Settings className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                <span>System Settings</span>
              </button>
            )}
            <button
              type="button"
              role="menuitem"
              onClick={handleLogout}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 text-xs font-medium text-destructive rounded-[5px] hover:bg-[var(--iq-destructive-bg)] transition-colors cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
