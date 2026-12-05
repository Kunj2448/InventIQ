import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Settings, LogOut, ChevronDown } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { Avatar } from '@/components/ui/DataDisplay';
import { ThemeSwitcher } from './ThemeSwitcher';

export function ProfileMenu() {
  const { user, isAdmin, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const handleOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  const handleLogout = async () => {
    setOpen(false);
    await logout();
    navigate('/login', { replace: true });
  };

  const displayName = user?.fullName || 'User';

  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label="User profile menu"
        aria-expanded={open}
        aria-haspopup="menu"
        className="flex items-center gap-2 p-1 pr-2 rounded-md hover:bg-surface-hover transition-colors cursor-pointer"
      >
        <Avatar name={displayName} size="sm" />
        <div className="hidden md:block text-left">
          <p className="text-xs font-semibold text-foreground leading-tight max-w-[120px] truncate">
            {displayName}
          </p>
          <p className="text-[10px] text-muted-foreground capitalize leading-tight">
            {user?.role || 'staff'}
          </p>
        </div>
        <ChevronDown className="h-3.5 w-3.5 text-muted-foreground hidden md:block" aria-hidden="true" />
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Account options"
          className="absolute right-0 mt-2 w-60 rounded-lg border border-border bg-surface-elevated shadow-[var(--iq-shadow-lg)] z-50 p-1.5 animate-fadeIn"
        >
          <div className="px-2.5 py-2 border-b border-border mb-1.5">
            <p className="text-xs font-semibold text-foreground truncate">{displayName}</p>
            {user?.email && (
              <p className="text-[11px] text-muted-foreground truncate">{user.email}</p>
            )}
            <span className="inline-block mt-1 px-1.5 py-0.5 text-[10px] uppercase font-semibold rounded-sm bg-accent text-accent-foreground">
              {user?.role || 'staff'}
            </span>
          </div>

          <div className="px-2 py-1.5">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
              Appearance
            </p>
            <ThemeSwitcher />
          </div>

          <div className="border-t border-border mt-1.5 pt-1.5 space-y-0.5">
            {isAdmin && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  navigate('/settings');
                }}
                className="w-full flex items-center gap-2 px-2.5 py-2 text-xs font-medium text-foreground rounded-md hover:bg-surface-hover transition-colors cursor-pointer"
              >
                <Settings className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                <span>System Settings</span>
              </button>
            )}
            <button
              type="button"
              role="menuitem"
              onClick={handleLogout}
              className="w-full flex items-center gap-2 px-2.5 py-2 text-xs font-medium text-destructive rounded-md hover:bg-[var(--iq-destructive-bg)] transition-colors cursor-pointer"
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
