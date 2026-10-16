import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  AlertTriangle,
  AlertCircle,
  Info,
  CheckCircle2,
  Check,
  Trash2,
  RefreshCw,
  Edit3,
} from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { PageContainer } from '@/components/common/PageContainer';
import { SkeletonCard } from '@/components/ui/Skeleton';
import { ErrorCard } from '@/components/common/ErrorCard';
import { EmptyState } from '@/components/common/EmptyState';
import { Pagination } from '@/components/common/Pagination';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';

import notificationService from '@/services/notificationService';

export function NotificationsPage() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('center');

  // Notification Center States
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0, limit: 15 });
  const [typeFilter, setTypeFilter] = useState('all');
  const [isReadFilter, setIsReadFilter] = useState('all');
  const [page, setPage] = useState(1);

  // Low Stock Audit States
  const [lowStockData, setLowStockData] = useState({ outOfStockProducts: [], lowStockProducts: [], summary: null });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [toast, setToast] = useState(null);

  const showToast = (type, message) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4000);
  };

  // Fetch Notification Center List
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
      if (res.success && res.data) {
        setNotifications(res.data.notifications || []);
        setUnreadCount(res.data.unreadCount || 0);
        setPagination(res.data.pagination || { page: 1, pages: 1, total: 0, limit: 15 });
      } else {
        throw new Error(res.message || 'Failed to load notifications');
      }
    } catch (err) {
      setError(err.message || 'Error fetching notifications');
    } finally {
      setLoading(false);
    }
  }, [page, typeFilter, isReadFilter]);

  // Fetch Low Stock Audit Data
  const fetchLowStockAlerts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await notificationService.getLowStockAlerts();
      if (res.success && res.data) {
        setLowStockData(res.data);
      } else {
        throw new Error(res.message || 'Failed to load low stock alerts');
      }
    } catch (err) {
      setError(err.message || 'Error fetching low stock alerts');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'center') {
      fetchNotifications();
    } else {
      fetchLowStockAlerts();
    }
  }, [activeTab, fetchNotifications, fetchLowStockAlerts]);

  // Actions
  const handleMarkAsRead = async (id) => {
    try {
      const res = await notificationService.markAsRead(id);
      if (res.success) {
        setNotifications((prev) => prev.map((n) => (n._id === id ? { ...n, isRead: true } : n)));
        setUnreadCount(res.data.unreadCount || 0);
      }
    } catch {
      // Ignore error
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await notificationService.markAllAsRead();
      showToast('success', 'All notifications marked as read.');
      setUnreadCount(0);
      fetchNotifications();
    } catch {
      showToast('error', 'Failed to mark notifications as read.');
    }
  };

  const handleDeleteNotification = async (id) => {
    try {
      const res = await notificationService.deleteNotification(id);
      if (res.success) {
        setNotifications((prev) => prev.filter((n) => n._id !== id));
        setUnreadCount(res.data.unreadCount || 0);
        showToast('success', 'Notification deleted.');
      }
    } catch {
      showToast('error', 'Failed to delete notification.');
    }
  };

  const handleClearRead = async () => {
    try {
      await notificationService.clearAllNotifications();
      showToast('success', 'Read notifications cleared.');
      fetchNotifications();
    } catch {
      showToast('error', 'Failed to clear read notifications.');
    }
  };

  return (
    <PageContainer>
      {/* Toast Notification Banner */}
      {toast && (
        <div
          className={`p-3.5 rounded-lg border flex items-center justify-between transition-all text-xs font-semibold shadow-xs ${
            toast.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-rose-50 text-rose-800 border-rose-200'
          }`}
        >
          <div className="flex items-center space-x-2">
            {toast.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />
            )}
            <span>{toast.message}</span>
          </div>
          <button onClick={() => setToast(null)} className="text-slate-400 hover:text-slate-600 ml-4 cursor-pointer">
            ✕
          </button>
        </div>
      )}

      {/* Page Header */}
      <PageHeader
        title="Notification Center & Inventory Alerts"
        description="Monitor system activity, transaction updates, and automatic low stock alerts in real time."
        action={
          activeTab === 'center' ? (
            <div className="flex items-center space-x-2">
              {unreadCount > 0 && (
                <Button variant="secondary" onClick={handleMarkAllRead}>
                  <Check className="h-4 w-4 text-emerald-600" />
                  <span>Mark All Read</span>
                </Button>
              )}
              <Button variant="secondary" onClick={handleClearRead}>
                <Trash2 className="h-4 w-4 text-slate-500" />
                <span>Clear Read</span>
              </Button>
            </div>
          ) : (
            <Button variant="primary" onClick={() => navigate('/purchases')}>
              <RefreshCw className="h-4 w-4" />
              <span>Restock via Purchase Order</span>
            </Button>
          )
        }
      />

      {/* Tab Navigation */}
      <div className="flex border-b border-slate-200 mb-5 text-xs font-semibold text-slate-600 space-x-4 bg-white px-3 pt-1.5 rounded-xl shadow-xs border overflow-x-auto">
        <button
          onClick={() => setActiveTab('center')}
          className={`py-2.5 px-3 border-b-2 transition-all flex items-center space-x-1.5 cursor-pointer ${
            activeTab === 'center'
              ? 'border-blue-600 text-blue-600 font-bold'
              : 'border-transparent text-slate-500 hover:text-slate-900'
          }`}
        >
          <Bell className="h-3.5 w-3.5" />
          <span>Notification Stream</span>
          {unreadCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-rose-500 text-white font-bold">
              {unreadCount}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab('low_stock')}
          className={`py-2.5 px-3 border-b-2 transition-all flex items-center space-x-1.5 cursor-pointer ${
            activeTab === 'low_stock'
              ? 'border-blue-600 text-blue-600 font-bold'
              : 'border-transparent text-slate-500 hover:text-slate-900'
          }`}
        >
          <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
          <span>Low Stock Audit Alerts</span>
        </button>
      </div>

      {/* Tab Content */}
      {activeTab === 'center' ? (
        <>
          {/* Notification Filters */}
          <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs mb-5 flex flex-wrap items-center justify-between gap-2.5 text-xs">
            <div className="flex items-center space-x-2.5">
              <select
                value={typeFilter}
                onChange={(e) => {
                  setTypeFilter(e.target.value);
                  setPage(1);
                }}
                className="h-9 px-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-medium focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 focus:outline-none cursor-pointer"
              >
                <option value="all">All Types</option>
                <option value="warning">Warning Alerts</option>
                <option value="error">Error Alerts</option>
                <option value="success">Success Events</option>
                <option value="info">Info Notices</option>
              </select>

              <select
                value={isReadFilter}
                onChange={(e) => {
                  setIsReadFilter(e.target.value);
                  setPage(1);
                }}
                className="h-9 px-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-medium focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 focus:outline-none cursor-pointer"
              >
                <option value="all">All Read Statuses</option>
                <option value="unread">Unread Only</option>
                <option value="read">Read Only</option>
              </select>
            </div>
          </div>

          {loading ? (
            <SkeletonCard />
          ) : error ? (
            <ErrorCard title="Unable to load notifications" message={error} onRetry={fetchNotifications} />
          ) : notifications.length === 0 ? (
            <EmptyState
              icon={Bell}
              title="No Notifications Found"
              description="Your notification log is clear."
            />
          ) : (
            <div className="space-y-3">
              <div className="bg-white rounded-xl border border-slate-200 shadow-xs divide-y divide-slate-100 overflow-hidden">
                {notifications.map((n) => {
                  const isError = n.type === 'error';
                  const isWarning = n.type === 'warning';
                  const isSuccess = n.type === 'success';

                  return (
                    <div
                      key={n._id}
                      className={`p-3.5 transition-colors flex items-start justify-between ${
                        n.isRead ? 'bg-white' : 'bg-blue-50/20'
                      }`}
                    >
                      <div className="flex items-start space-x-3 text-xs">
                        <div className="mt-0.5 p-1.5 rounded-lg border border-slate-200 bg-white shrink-0">
                          {isError ? (
                            <AlertCircle className="h-4 w-4 text-rose-600" />
                          ) : isWarning ? (
                            <AlertTriangle className="h-4 w-4 text-amber-500" />
                          ) : isSuccess ? (
                            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                          ) : (
                            <Info className="h-4 w-4 text-blue-500" />
                          )}
                        </div>

                        <div>
                          <div className="flex items-center space-x-2">
                            <h4 className="font-bold text-slate-900 text-xs">{n.title}</h4>
                            {!n.isRead && (
                              <span className="h-1.5 w-1.5 rounded-full bg-blue-600" />
                            )}
                            <Badge variant={isError ? 'danger' : isWarning ? 'warning' : 'secondary'} className="capitalize text-[10px]">
                              {n.priority} Priority
                            </Badge>
                          </div>
                          <p className="text-slate-600 mt-0.5 text-xs font-medium">{n.message}</p>
                          <span className="text-[10px] text-slate-400 mt-1 block">
                            {new Date(n.createdAt).toLocaleString()}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center space-x-1">
                        {!n.isRead && (
                          <button
                            onClick={() => handleMarkAsRead(n._id)}
                            className="p-1.5 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-md transition-colors cursor-pointer"
                            title="Mark as Read"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          onClick={() => handleDeleteNotification(n._id)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                          title="Delete Notification"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <Pagination pagination={pagination} onPageChange={(newPage) => setPage(newPage)} />
            </div>
          )}
        </>
      ) : (
        /* Low Stock Audit Tab */
        <>
          {loading ? (
            <SkeletonCard />
          ) : error ? (
            <ErrorCard title="Unable to load inventory alerts" message={error} onRetry={fetchLowStockAlerts} />
          ) : (
            <div className="space-y-5">
              {/* Out of Stock Section */}
              <div className="space-y-2.5">
                <div className="flex items-center space-x-2">
                  <AlertCircle className="h-4 w-4 text-rose-600" />
                  <h3 className="text-xs font-bold text-slate-900">
                    Out of Stock Products ({lowStockData.outOfStockProducts.length})
                  </h3>
                </div>

                {lowStockData.outOfStockProducts.length === 0 ? (
                  <div className="p-4 bg-white rounded-xl border border-slate-200 text-center text-xs text-slate-500 font-medium">
                    ✅ Great news! No products are currently out of stock.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {lowStockData.outOfStockProducts.map((prod) => (
                      <div key={prod._id} className="p-3.5 bg-rose-50/50 rounded-xl border border-rose-200 shadow-xs flex items-center justify-between">
                        <div>
                          <div className="font-bold text-rose-950 text-xs">{prod.productName}</div>
                          <div className="text-[10px] text-rose-700 font-mono">SKU: {prod.sku}</div>
                          <span className="inline-block mt-1 px-1.5 py-0.2 rounded text-[9px] font-bold bg-rose-200 text-rose-900 uppercase">
                            0 Units Remaining
                          </span>
                        </div>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => navigate('/products')}
                          className="text-xs h-7 px-2"
                        >
                          <Edit3 className="mr-1 h-3 w-3" />
                          <span>Manage</span>
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Low Stock Warning Section */}
              <div className="space-y-2.5 pt-2">
                <div className="flex items-center space-x-2">
                  <AlertTriangle className="h-4 w-4 text-amber-500" />
                  <h3 className="text-xs font-bold text-slate-900">
                    Low Stock Warning Products ({lowStockData.lowStockProducts.length})
                  </h3>
                </div>

                {lowStockData.lowStockProducts.length === 0 ? (
                  <div className="p-4 bg-white rounded-xl border border-slate-200 text-center text-xs text-slate-500 font-medium">
                    ✅ All inventory items are comfortably above threshold limits.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {lowStockData.lowStockProducts.map((prod) => (
                      <div key={prod._id} className="p-3.5 bg-amber-50/50 rounded-xl border border-amber-200 shadow-xs flex items-center justify-between">
                        <div>
                          <div className="font-bold text-amber-950 text-xs">{prod.productName}</div>
                          <div className="text-[10px] text-amber-800 font-mono">SKU: {prod.sku}</div>
                          <span className="inline-block mt-1 px-1.5 py-0.2 rounded text-[9px] font-bold bg-amber-200 text-amber-900 uppercase">
                            {prod.stockQuantity} {prod.unit || 'pcs'} left (Min: {prod.minimumStock})
                          </span>
                        </div>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => navigate('/products')}
                          className="text-xs h-7 px-2"
                        >
                          <Edit3 className="mr-1 h-3 w-3" />
                          <span>Manage</span>
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </PageContainer>
  );
}
