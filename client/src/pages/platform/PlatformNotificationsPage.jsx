import React, { useCallback, useEffect, useState } from 'react';
import { Bell, Check, CheckCheck, RefreshCw, AlertCircle, Inbox } from 'lucide-react';
import { notificationService } from '@/services/notificationService';
import { formatDateTime } from '@/utils/formatters';
import { Card, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';

export function PlatformNotificationsPage() {
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [readFilter, setReadFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ total: 0, pages: 1, hasNextPage: false, hasPrevPage: false });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { page, limit: 15 };
      if (readFilter === 'unread') params.isRead = 'false';
      if (readFilter === 'read') params.isRead = 'true';
      const res = await notificationService.getPlatformNotifications(params);
      const data = res?.data || {};
      setNotifications(Array.isArray(data.notifications) ? data.notifications : []);
      setUnreadCount(Number(data.unreadCount || 0));
      setPagination(data.pagination || { total: 0, pages: 1, hasNextPage: false, hasPrevPage: false });
    } catch (err) {
      setError(err?.response?.data?.message || 'Unable to load platform notifications.');
    } finally {
      setLoading(false);
    }
  }, [page, readFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const handleMarkRead = async (id) => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await notificationService.markPlatformAsRead(id);
      setNotifications((prev) => prev.map((n) => (n._id === id ? { ...n, isRead: true } : n)));
      if (typeof res?.data?.unreadCount === 'number') setUnreadCount(res.data.unreadCount);
    } catch (err) {
      setError(err?.response?.data?.message || 'Unable to update notification.');
    } finally {
      setBusy(false);
    }
  };

  const handleMarkAllRead = async () => {
    if (busy || unreadCount === 0) return;
    setBusy(true);
    try {
      await notificationService.markAllPlatformAsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch (err) {
      setError(err?.response?.data?.message || 'Unable to mark all as read.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-foreground">
            Platform Notifications
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground mt-1">
            Company registrations, workspace status changes, and platform security alerts.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" onClick={load} disabled={loading}>
            <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={handleMarkAllRead} disabled={busy || unreadCount === 0}>
            <CheckCheck className="h-3.5 w-3.5 mr-1.5" />
            Mark All Read
          </Button>
        </div>
      </div>

      <div className="flex gap-1.5">
        {['all', 'unread', 'read'].map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => {
              setReadFilter(f);
              setPage(1);
            }}
            className={`px-3 py-1.5 rounded-[5px] text-xs font-medium border capitalize cursor-pointer ${
              readFilter === f
                ? 'border-primary bg-primary/10 text-primary'
                : 'border-border bg-surface text-muted-foreground hover:text-foreground'
            }`}
          >
            {f}{f === 'unread' && unreadCount > 0 ? ` (${unreadCount})` : ''}
          </button>
        ))}
      </div>

      {error && (
        <div role="alert" className="p-3 rounded-[6px] bg-[var(--iq-destructive-bg)] border border-[var(--iq-destructive-border)] text-[var(--iq-destructive)] text-xs flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <Card className="border-border bg-surface">
        <CardContent className="p-0">
          {loading ? (
            <div className="p-6 text-xs text-muted-foreground">Loading platform notifications...</div>
          ) : notifications.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <Inbox className="h-6 w-6 mx-auto text-muted-foreground" />
              <p className="text-sm font-medium text-foreground">No platform notifications</p>
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {notifications.map((n) => (
                <li key={n._id} className="p-4 flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Bell className={`h-3.5 w-3.5 ${n.isRead ? 'text-muted-foreground' : 'text-primary'}`} />
                      <span className="text-sm font-semibold text-foreground">{n.title}</span>
                    </div>
                    <p className="text-xs text-muted-foreground">{n.message}</p>
                    <p className="text-[11px] text-muted-foreground">{formatDateTime(n.createdAt)}</p>
                  </div>
                  {!n.isRead && (
                    <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => handleMarkRead(n._id)}>
                      <Check className="h-3.5 w-3.5 mr-1" />
                      Mark Read
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {pagination.pages > 1 && (
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>Page {page} of {pagination.pages}</span>
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="sm" disabled={!pagination.hasPrevPage} onClick={() => setPage((p) => p - 1)}>Previous</Button>
            <Button type="button" variant="outline" size="sm" disabled={!pagination.hasNextPage} onClick={() => setPage((p) => p + 1)}>Next</Button>
          </div>
        </div>
      )}
    </div>
  );
}
