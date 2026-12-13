import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, AlertTriangle, Info, CheckCircle2, AlertCircle } from 'lucide-react';
import notificationService from '@/services/notificationService';
import { useAuth } from '@/context/AuthContext';
import { formatDateTime } from '@/utils/formatters';

const TYPE_ICONS = {
  error: { icon: AlertCircle, color: 'text-destructive' },
  warning: { icon: AlertTriangle, color: 'text-[var(--iq-warning)]' },
  success: { icon: CheckCircle2, color: 'text-[var(--iq-success)]' },
  info: { icon: Info, color: 'text-[var(--iq-info)]' },
};

export function NotificationPanel() {
  const navigate = useNavigate();
  const auth = useAuth();
  const userId = auth?.user?.id || null;
  const companyId = auth?.workspace?.companyId || auth?.workspace?.id || null;
  const accessState = auth?.accessState || null;
  const permissions = auth?.permissions || [];
  const canFetchCompanyNotifications =
    accessState === 'COMPANY_ADMIN_READY' ||
    (accessState === 'STAFF_READY' &&
      (permissions.includes('products:read') ||
        permissions.includes('sales:read_own') ||
        permissions.includes('sales:read_all') ||
        permissions.includes('notifications:read')));
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const panelRef = useRef(null);
  const triggerRef = useRef(null);
  const abortRef = useRef(null);

  const fetchNotifications = useCallback(async () => {
    if (!canFetchCompanyNotifications) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setError(null);
    try {
      const res = await notificationService.getNotifications({ limit: 8 }, controller.signal);
      if (res?.success && res?.data) {
        setNotifications(res.data.notifications || []);
        setUnreadCount(res.data.unreadCount ?? 0);
      } else {
        throw new Error(res?.message || 'Failed to load notifications');
      }
    } catch (err) {
      if (err?.name === 'CanceledError' || err?.name === 'AbortError') return;
      setError(err?.response?.data?.message || err?.message || 'Unable to load notifications');
    } finally {
      if (abortRef.current === controller) {
        setLoading(false);
      }
    }
  }, [canFetchCompanyNotifications]);

  useEffect(() => {
    // Clear stale notifications immediately when identity, tenant, or access state changes
    setNotifications([]);
    setUnreadCount(0);
    if ((!userId && auth?.isAuthenticated === false) || !canFetchCompanyNotifications) {
      return undefined;
    }
    fetchNotifications();
    const handleSync = () => fetchNotifications();
    const handleVisibility = () => {
      if (typeof document !== 'undefined' && !document.hidden) {
        fetchNotifications();
      }
    };
    window.addEventListener('inventiq:notifications-updated', handleSync);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      abortRef.current?.abort();
      window.removeEventListener('inventiq:notifications-updated', handleSync);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [fetchNotifications, userId, companyId, accessState, auth?.isAuthenticated]);

  useEffect(() => {
    if (!open) return undefined;
    const handleOutside = (e) => {
      if (panelRef.current && !panelRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') {
        setOpen(false);
        requestAnimationFrame(() => triggerRef.current?.focus());
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  const handleToggle = () => {
    const next = !open;
    setOpen(next);
    if (next) {
      fetchNotifications();
    }
  };

  const handleMarkRead = async (id) => {
    try {
      const res = await notificationService.markAsRead(id);
      if (res?.success) {
        setNotifications((prev) =>
          prev.map((n) => (n._id === id ? { ...n, isRead: true } : n))
        );
        if (res.data?.unreadCount !== undefined) {
          setUnreadCount(res.data.unreadCount);
        } else {
          setUnreadCount((c) => Math.max(0, c - 1));
        }
        window.dispatchEvent(new CustomEvent('inventiq:notifications-updated'));
      }
    } catch {
      // Keep UI state intact on error
    }
  };

  const handleMarkAllRead = async () => {
    try {
      const res = await notificationService.markAllAsRead();
      if (res?.success) {
        setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
        setUnreadCount(0);
        window.dispatchEvent(new CustomEvent('inventiq:notifications-updated'));
      }
    } catch {
      // Keep UI state intact
    }
  };

  return (
    <div ref={panelRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={handleToggle}
        aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications'}
        aria-expanded={open}
        aria-haspopup="menu"
        className="relative p-2 rounded-md text-muted-foreground hover:text-foreground hover:bg-surface-hover transition-colors cursor-pointer"
      >
        <Bell className="h-4 w-4" aria-hidden="true" />
      </button>
      {unreadCount > 0 && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-destructive text-white text-[10px] font-bold flex items-center justify-center tabular-nums"
        >
          {unreadCount > 99 ? '99+' : unreadCount}
        </span>
      )}

      {open && (
        <div
          role="region"
          aria-label="Notifications panel"
          className="absolute right-0 mt-2 w-80 sm:w-96 rounded-lg border border-border bg-surface-elevated shadow-[var(--iq-shadow-lg)] z-50 overflow-hidden animate-fadeIn"
        >
          <div className="px-4 py-3 border-b border-border flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h3 className="text-xs font-semibold text-foreground uppercase tracking-wider">
                Notifications
              </h3>
              {unreadCount > 0 && (
                <span className="text-[11px] font-medium px-1.5 py-0.5 rounded-sm bg-accent text-accent-foreground tabular-nums">
                  {unreadCount} unread
                </span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline cursor-pointer"
              >
                <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Mark all read</span>
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-border">
            {loading && notifications.length === 0 ? (
              <div className="p-6 text-center text-xs text-muted-foreground">
                Loading notifications...
              </div>
            ) : error ? (
              <div className="p-5 text-center space-y-2">
                <p className="text-xs text-destructive">{error}</p>
                <button
                  type="button"
                  onClick={fetchNotifications}
                  className="text-xs font-medium text-primary hover:underline cursor-pointer"
                >
                  Try again
                </button>
              </div>
            ) : notifications.length === 0 ? (
              <div className="p-6 text-center text-xs text-muted-foreground">
                You are all caught up. No notifications found.
              </div>
            ) : (
              notifications.map((n) => {
                const cfg = TYPE_ICONS[n.type] || TYPE_ICONS.info;
                const Icon = cfg.icon;
                return (
                  <button
                    key={n._id}
                    type="button"
                    onClick={() => {
                      if (!n.isRead) handleMarkRead(n._id);
                    }}
                    className={`w-full text-left px-4 py-3 flex items-start gap-3 hover:bg-surface-hover transition-colors cursor-pointer ${
                      !n.isRead ? 'bg-accent/30' : ''
                    }`}
                  >
                    <Icon className={`h-4 w-4 shrink-0 mt-0.5 ${cfg.color}`} aria-hidden="true" />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <p className={`text-xs truncate ${!n.isRead ? 'font-semibold text-foreground' : 'font-medium text-muted-foreground'}`}>
                          {n.title}
                        </p>
                        {!n.isRead && (
                          <span className="h-2 w-2 rounded-full bg-primary shrink-0" aria-label="Unread" />
                        )}
                      </div>
                      <p className="text-[11px] text-muted-foreground line-clamp-2 mt-0.5">
                        {n.message}
                      </p>
                      <p className="text-[10px] text-muted-foreground mt-1">
                        {formatDateTime(n.createdAt)}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          <div className="px-4 py-2.5 border-t border-border bg-muted/40 text-center">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                navigate('/notifications');
              }}
              className="text-xs font-medium text-primary hover:underline cursor-pointer"
            >
              View all notifications
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
