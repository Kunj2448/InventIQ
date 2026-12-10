import React, { useCallback, useEffect, useState } from 'react';
import { Bell, Check, CheckCheck, RefreshCw, AlertCircle, Inbox } from 'lucide-react';
import { notificationService } from '@/services/notificationService';
import { formatDateTime } from '@/utils/formatters';
import { Card, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';

const READ_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'unread', label: 'Unread' },
  { id: 'read', label: 'Read' },
];

const CATEGORY_FILTERS = [
  { id: 'all', label: 'All Categories' },
  { id: 'connection', label: 'Connection Requests' },
  { id: 'staff', label: 'Membership' },
  { id: 'auth', label: 'Account Security' },
];

const MODULE_LABELS = {
  connection: 'Connection Request',
  staff: 'Membership',
  auth: 'Account Security',
  company: 'Company Update',
};

export function StaffNotificationsPage() {
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [readFilter, setReadFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ total: 0, pages: 1, hasNextPage: false, hasPrevPage: false });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionBusy, setActionBusy] = useState(false);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { page, limit: 10 };
      if (readFilter === 'unread') params.isRead = 'false';
      if (readFilter === 'read') params.isRead = 'true';
      if (categoryFilter !== 'all') params.category = categoryFilter;

      const res = await notificationService.getPersonalNotifications(params);
      const data = res?.data || {};
      setNotifications(Array.isArray(data.notifications) ? data.notifications : []);
      setUnreadCount(Number(data.unreadCount || 0));
      setPagination(data.pagination || { total: 0, pages: 1, hasNextPage: false, hasPrevPage: false });
    } catch (err) {
      setError(err?.response?.data?.message || 'Unable to load personal notifications.');
    } finally {
      setLoading(false);
    }
  }, [page, readFilter, categoryFilter]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  const handleMarkRead = async (id) => {
    if (actionBusy) return;
    setActionBusy(true);
    setError('');
    try {
      const res = await notificationService.markPersonalAsRead(id);
      setNotifications((prev) => prev.map((n) => (n._id === id ? { ...n, isRead: true } : n)));
      if (typeof res?.data?.unreadCount === 'number') {
        setUnreadCount(res.data.unreadCount);
      } else {
        setUnreadCount((c) => Math.max(0, c - 1));
      }
    } catch (err) {
      setError(err?.response?.data?.message || 'Unable to update notification.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleMarkAllRead = async () => {
    if (actionBusy || unreadCount === 0) return;
    setActionBusy(true);
    setError('');
    try {
      await notificationService.markAllPersonalAsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch (err) {
      setError(err?.response?.data?.message || 'Unable to mark all notifications as read.');
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <div className="space-y-5 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-foreground">
            Personal Inbox
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground mt-1">
            Account verification, company connection requests, and membership updates.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={loadNotifications}
            disabled={loading}
          >
            <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleMarkAllRead}
            disabled={actionBusy || unreadCount === 0}
          >
            <CheckCheck className="h-3.5 w-3.5 mr-1.5" />
            Mark All Read
          </Button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Read status filter">
          {READ_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => {
                setReadFilter(f.id);
                setPage(1);
              }}
              className={`px-3 py-1.5 rounded-[5px] text-xs font-medium border transition-colors cursor-pointer ${
                readFilter === f.id
                  ? 'border-primary bg-primary/10 text-primary'
                  : 'border-border bg-surface text-muted-foreground hover:text-foreground'
              }`}
            >
              {f.label}
              {f.id === 'unread' && unreadCount > 0 ? ` (${unreadCount})` : ''}
            </button>
          ))}
        </div>

        <select
          aria-label="Filter by notification category"
          value={categoryFilter}
          onChange={(e) => {
            setCategoryFilter(e.target.value);
            setPage(1);
          }}
          className="h-8 rounded-[5px] border border-input bg-background px-2.5 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/20"
        >
          {CATEGORY_FILTERS.map((cat) => (
            <option key={cat.id} value={cat.id}>
              {cat.label}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <div
          role="alert"
          className="p-3 rounded-[6px] bg-[var(--iq-destructive-bg)] border border-[var(--iq-destructive-border)] text-[var(--iq-destructive)] text-xs flex items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={loadNotifications}>
            Retry
          </Button>
        </div>
      )}

      <Card className="border-border bg-surface shadow-[var(--iq-shadow-sm)]">
        <CardContent className="p-0">
          {loading ? (
            <div className="p-6 space-y-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-14 rounded-[6px] bg-muted/40 animate-pulse" />
              ))}
            </div>
          ) : error ? (
            <div className="p-8 text-center text-xs text-muted-foreground">
              Notifications are unavailable right now. Please retry above.
            </div>
          ) : notifications.length === 0 ? (
            <div className="py-10 px-4 text-center space-y-2">
              <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
                <Inbox className="h-5 w-5" aria-hidden="true" />
              </div>
              <p className="text-sm font-medium text-foreground">No personal notifications</p>
              <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                {readFilter === 'unread'
                  ? 'You have caught up on all unread personal notifications.'
                  : 'Updates about your connection requests, membership status, and account security will appear here.'}
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {notifications.map((item) => (
                <li
                  key={item._id}
                  className={`p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3 ${
                    item.isRead ? 'opacity-80' : 'bg-primary/[0.02]'
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Bell className={`h-3.5 w-3.5 shrink-0 ${item.isRead ? 'text-muted-foreground' : 'text-primary'}`} />
                      <span className="text-sm font-semibold text-foreground">{item.title}</span>
                      <span className="px-2 py-0.5 rounded-[5px] border border-border bg-muted/40 text-[11px] font-medium text-muted-foreground">
                        {MODULE_LABELS[item.module] || 'Account'}
                      </span>
                      {!item.isRead && (
                        <span className="px-1.5 py-0.5 rounded-[4px] bg-primary/10 text-primary text-[10px] font-semibold uppercase">
                          Unread
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">{item.message}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {formatDateTime(item.createdAt)}
                    </p>
                  </div>

                  {!item.isRead && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={actionBusy}
                      onClick={() => handleMarkRead(item._id)}
                      className="shrink-0 self-start"
                    >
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
          <span>
            Page {page} of {pagination.pages} ({pagination.total} total)
          </span>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!pagination.hasPrevPage || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!pagination.hasNextPage || loading}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
