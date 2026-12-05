import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Bell,
  AlertTriangle,
  AlertCircle,
  Info,
  CheckCircle2,
  Check,
  Trash2,
  RefreshCw,
} from 'lucide-react';
import { SkeletonCard } from '@/components/ui/Skeleton';
import { ErrorCard } from '@/components/common/ErrorCard';
import { EmptyState } from '@/components/common/EmptyState';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { Pagination } from '@/components/common/Pagination';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/FormControls';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import notificationService from '@/services/notificationService';
import { formatDateTime } from '@/utils/formatters';

const TYPE_META = {
  error: { icon: AlertCircle, color: 'text-destructive' },
  warning: { icon: AlertTriangle, color: 'text-[var(--iq-warning)]' },
  success: { icon: CheckCircle2, color: 'text-[var(--iq-success)]' },
  info: { icon: Info, color: 'text-[var(--iq-info)]' },
};

export function NotificationsPage() {
  const { isAdmin } = useAuth();
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState('center');

  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0, limit: 15 });
  const [typeFilter, setTypeFilter] = useState('all');
  const [isReadFilter, setIsReadFilter] = useState('all');
  const [page, setPage] = useState(1);

  const [lowStockData, setLowStockData] = useState({
    outOfStockProducts: [],
    lowStockProducts: [],
    summary: null,
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [confirmAction, setConfirmAction] = useState({ open: false, mode: null, id: null });

  const notifySync = () => window.dispatchEvent(new CustomEvent('inventiq:notifications-updated'));

  const fetchNotifications = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = {
        page,
        limit: 15,
        type: typeFilter,
        isRead: isReadFilter === 'unread' ? 'false' : isReadFilter === 'read' ? 'true' : undefined,
      };
      const res = await notificationService.getNotifications(params);
      if (res?.success && res.data) {
        setNotifications(res.data.notifications || []);
        setUnreadCount(res.data.unreadCount || 0);
        setPagination(res.data.pagination || { page: 1, pages: 1, total: 0, limit: 15 });
      } else {
        throw new Error(res?.message || 'Failed to load notifications');
      }
    } catch (err) {
      setError(err?.message || 'Error fetching notifications');
    } finally {
      setLoading(false);
    }
  }, [page, typeFilter, isReadFilter]);

  const fetchLowStockAlerts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await notificationService.getLowStockAlerts();
      if (res?.success && res.data) {
        setLowStockData(res.data);
      } else {
        throw new Error(res?.message || 'Failed to load low stock alerts');
      }
    } catch (err) {
      setError(err?.message || 'Error fetching low stock alerts');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'center') fetchNotifications();
    else fetchLowStockAlerts();
  }, [activeTab, fetchNotifications, fetchLowStockAlerts]);

  useEffect(() => {
    const onSync = () => {
      if (activeTab === 'center') fetchNotifications();
    };
    window.addEventListener('inventiq:notifications-updated', onSync);
    return () => window.removeEventListener('inventiq:notifications-updated', onSync);
  }, [activeTab, fetchNotifications]);

  const handleMarkAsRead = async (id) => {
    try {
      await notificationService.markAsRead(id);
      setNotifications((prev) => prev.map((n) => (n._id === id ? { ...n, isRead: true } : n)));
      setUnreadCount((c) => Math.max(0, c - 1));
      notifySync();
    } catch {
      showToast({ title: 'Error', message: 'Failed to mark notification as read.', variant: 'error' });
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await notificationService.markAllAsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
      notifySync();
      showToast({ title: 'All caught up', message: 'All notifications marked as read.', variant: 'success' });
    } catch {
      showToast({ title: 'Error', message: 'Failed to mark all as read.', variant: 'error' });
    }
  };

  const handleDelete = async (id) => {
    try {
      await notificationService.deleteNotification(id);
      setNotifications((prev) => prev.filter((n) => n._id !== id));
      notifySync();
    } catch {
      showToast({ title: 'Error', message: 'Failed to delete notification.', variant: 'error' });
    }
  };

  const handleClearRead = async () => {
    try {
      await notificationService.clearAllNotifications();
      fetchNotifications();
      notifySync();
      showToast({ title: 'Cleared', message: 'Read notifications cleared.', variant: 'success' });
    } catch {
      showToast({ title: 'Error', message: 'Failed to clear notifications.', variant: 'error' });
    }
  };

  return (
    <div className="space-y-4 max-w-5xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">Notifications</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Operational inbox and live inventory stock alerts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeTab === 'center' ? (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleMarkAllRead}
                disabled={unreadCount === 0}
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Mark All Read</span>
              </Button>
              {isAdmin && (
                <Button type="button" variant="outline" size="sm" onClick={() => setConfirmAction({ open: true, mode: 'clear_read', id: null })}>
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Clear Read</span>
                </Button>
              )}
            </>
          ) : (
            <>
              <Button type="button" variant="outline" size="sm" onClick={fetchLowStockAlerts}>
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Refresh</span>
              </Button>
              {isAdmin && (
                <Link to="/purchases/new">
                  <Button type="button" size="sm">Record Stock Receipt</Button>
                </Link>
              )}
            </>
          )}
        </div>
      </div>

      {/* View Switcher + Filters */}
      <div className="rounded-[8px] border border-border bg-surface overflow-hidden">
        <div className="px-4 py-2.5 border-b border-border flex flex-wrap items-center justify-between gap-3 bg-muted/20">
          <SegmentedControl
            size="sm"
            ariaLabel="Notification views"
            value={activeTab}
            onChange={setActiveTab}
            options={[
              { value: 'center', label: `Inbox (${unreadCount} unread)` },
              { value: 'low_stock', label: 'Low Stock Audit' },
            ]}
          />

          {activeTab === 'center' && (
            <div className="flex flex-wrap items-center gap-2">
              <SegmentedControl
                size="sm"
                ariaLabel="Read status filter"
                value={isReadFilter}
                onChange={(val) => {
                  setIsReadFilter(val);
                  setPage(1);
                }}
                options={[
                  { value: 'all', label: 'All' },
                  { value: 'unread', label: 'Unread' },
                  { value: 'read', label: 'Read' },
                ]}
              />
              <div className="w-36">
                <Select
                  aria-label="Notification type filter"
                  value={typeFilter}
                  onChange={(e) => {
                    setTypeFilter(e.target.value);
                    setPage(1);
                  }}
                  options={[
                    { value: 'all', label: 'All Types' },
                    { value: 'warning', label: 'Warnings' },
                    { value: 'error', label: 'Critical' },
                    { value: 'success', label: 'Success' },
                    { value: 'info', label: 'Info' },
                  ]}
                />
              </div>
            </div>
          )}
        </div>

        {loading ? (
          <div className="p-4 space-y-3">
            <SkeletonCard />
            <SkeletonCard />
          </div>
        ) : error ? (
          <div className="p-4">
            <ErrorCard
              title="Failed to load notifications"
              message={error}
              onRetry={activeTab === 'center' ? fetchNotifications : fetchLowStockAlerts}
            />
          </div>
        ) : activeTab === 'center' ? (
          notifications.length === 0 ? (
            <EmptyState
              framed={false}
              icon={Bell}
              title="Inbox is clear"
              description="No notifications match your current filter."
            />
          ) : (
            <>
              <div className="divide-y divide-border">
                {notifications.map((n) => {
                  const meta = TYPE_META[n.type] || TYPE_META.info;
                  const Icon = meta.icon;
                  return (
                    <div
                      key={n._id}
                      className={`px-4 py-3 flex items-start justify-between gap-3 transition-colors ${
                        n.isRead ? 'bg-surface' : 'bg-accent/35'
                      }`}
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <Icon className={`h-4 w-4 mt-0.5 shrink-0 ${meta.color}`} aria-hidden="true" />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className={`text-[13px] ${n.isRead ? 'font-medium text-foreground' : 'font-semibold text-foreground'}`}>
                              {n.title}
                            </p>
                            {!n.isRead && <Badge variant="primary" size="xs">Unread</Badge>}
                          </div>
                          <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">{n.message}</p>
                          <p className="text-[11px] text-muted-foreground mt-1 tabular-nums">
                            {formatDateTime(n.createdAt)}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {!n.isRead && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="xs"
                            onClick={() => handleMarkAsRead(n._id)}
                          >
                            Mark read
                          </Button>
                        )}
                        {isAdmin && (
                          <button
                            type="button"
                            aria-label="Delete notification"
                            onClick={() => setConfirmAction({ open: true, mode: 'delete', id: n._id })}
                            className="p-1.5 rounded-[4px] text-muted-foreground hover:text-destructive hover:bg-[var(--iq-destructive-bg)] cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <Pagination pagination={pagination} onPageChange={setPage} />
            </>
          )
        ) : (
          <div className="p-4 space-y-5">
            {lowStockData.outOfStockProducts?.length === 0 &&
            lowStockData.lowStockProducts?.length === 0 ? (
              <EmptyState
                framed={false}
                title="All stock levels healthy"
                description="No products are currently out of stock or below minimum thresholds."
              />
            ) : (
              <>
                {lowStockData.outOfStockProducts?.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-destructive">
                      Out of Stock ({lowStockData.outOfStockProducts.length})
                    </h3>
                    <div className="rounded-[6px] border border-border divide-y divide-border">
                      {lowStockData.outOfStockProducts.map((p) => (
                        <div key={p._id} className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-[13px] font-medium text-foreground truncate">{p.productName}</p>
                            <p className="text-xs font-mono text-muted-foreground">{p.sku}</p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <Badge variant="destructive" size="xs">0 {p.unit || 'pcs'}</Badge>
                            <Link to={`/products?search=${encodeURIComponent(p.sku || p.productName)}`}>
                              <Button type="button" variant="outline" size="xs">Inspect</Button>
                            </Link>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {lowStockData.lowStockProducts?.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--iq-warning)]">
                      Low Stock Warnings ({lowStockData.lowStockProducts.length})
                    </h3>
                    <div className="rounded-[6px] border border-border divide-y divide-border">
                      {lowStockData.lowStockProducts.map((p) => (
                        <div key={p._id} className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-[13px] font-medium text-foreground truncate">{p.productName}</p>
                            <p className="text-xs font-mono text-muted-foreground">
                              {p.sku} · Min {p.minimumStock}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <Badge variant="warning" size="xs">{p.stockQuantity} {p.unit || 'pcs'}</Badge>
                            <Link to={`/products?search=${encodeURIComponent(p.sku || p.productName)}`}>
                              <Button type="button" variant="outline" size="xs">Inspect</Button>
                            </Link>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>

      <ConfirmDialog
        isOpen={confirmAction.open}
        onClose={() => setConfirmAction({ open: false, mode: null, id: null })}
        onConfirm={async () => {
          const { mode, id } = confirmAction;
          setConfirmAction({ open: false, mode: null, id: null });
          if (mode === 'delete' && id) await handleDelete(id);
          else if (mode === 'clear_read') await handleClearRead();
        }}
        variant="danger"
        title={confirmAction.mode === 'clear_read' ? 'Clear read notifications?' : 'Delete notification?'}
        message={
          confirmAction.mode === 'clear_read'
            ? 'All read notifications will be permanently removed.'
            : 'This notification will be permanently removed.'
        }
        confirmText={confirmAction.mode === 'clear_read' ? 'Clear Read' : 'Delete'}
      />
    </div>
  );
}

export default NotificationsPage;
