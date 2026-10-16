import React, { useState, useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Menu, Bell, LogOut, Boxes, Check, AlertTriangle, AlertCircle, Info, ArrowRight } from 'lucide-react';
import { useSidebar } from '@/context/SidebarContext';
import { useAuth } from '@/context/AuthContext';
import { Badge } from '@/components/ui/Badge';
import notificationService from '@/services/notificationService';

export function TopNavbar() {
  const { toggleMobileOpen } = useSidebar();
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [unreadCount, setUnreadCount] = useState(0);
  const [notifications, setNotifications] = useState([]);
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef(null);

  const getPageTitle = (path) => {
    const routeMap = {
      '/dashboard': 'Dashboard Overview',
      '/products': 'Product Catalog',
      '/categories': 'Product Categories',
      '/suppliers': 'Supplier Directory',
      '/purchases': 'Purchase Orders',
      '/sales': 'Sales & Point of Sale (POS)',
      '/reports': 'Reports & Analytics',
      '/staff': 'Staff Management',
      '/settings': 'System Settings',
      '/notifications': 'Notification Center & Alerts',
      '/activity-logs': 'System Activity Audit Trail',
    };
    return routeMap[path] || 'InventIQ Admin';
  };

  const fetchUnreadNotifications = async () => {
    try {
      const res = await notificationService.getNotifications({ limit: 5, isRead: 'false' });
      if (res.success && res.data) {
        setNotifications(res.data.notifications || []);
        setUnreadCount(res.data.unreadCount || 0);
      }
    } catch {
      // Ignore background notification fetch error
    }
  };

  useEffect(() => {
    fetchUnreadNotifications();
    const interval = setInterval(fetchUnreadNotifications, 30000); // Polling every 30s
    return () => clearInterval(interval);
  }, []);

  // Close popover when clicking outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleMarkAllRead = async () => {
    try {
      await notificationService.markAllAsRead();
      setUnreadCount(0);
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    } catch {
      // Ignore error
    }
  };

  const userInitial = user?.fullName ? user.fullName.charAt(0).toUpperCase() : 'U';

  return (
    <header className="sticky top-0 z-30 flex h-14 w-full items-center justify-between border-b border-gray-200 bg-white px-4 lg:px-6 transition-all shadow-xs select-none">
      {/* Left section: Mobile Toggle, Mobile Brand & Dynamic Page Title */}
      <div className="flex items-center space-x-3">
        <button
          onClick={toggleMobileOpen}
          className="lg:hidden flex h-9 w-9 items-center justify-center rounded-lg bg-gray-100 text-gray-600 hover:bg-gray-200 transition-colors border border-gray-200 cursor-pointer"
          aria-label="Open Sidebar"
        >
          <Menu className="h-4 w-4" />
        </button>

        {/* Mobile Brand */}
        <div className="flex items-center space-x-2 lg:hidden">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-600 text-white font-bold shadow-xs">
            <Boxes className="h-4 w-4" />
          </div>
          <span className="font-bold text-gray-900 text-sm">InventIQ</span>
        </div>

        {/* Dynamic Page Title */}
        <div className="hidden lg:block">
          <h2 className="text-base font-bold text-gray-900 tracking-tight">
            {getPageTitle(location.pathname)}
          </h2>
        </div>
      </div>

      {/* Right section: Notifications & User Profile */}
      <div className="flex items-center space-x-4">
        {/* Notifications Bell Dropdown */}
        <div className="relative" ref={dropdownRef}>
          <button
            onClick={() => setIsOpen(!isOpen)}
            className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-600 hover:bg-gray-50 hover:text-gray-900 transition-colors cursor-pointer shadow-xs"
            title="Notifications & Inventory Alerts"
          >
            <Bell className="h-4 w-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-red-600 text-[10px] font-bold text-white ring-2 ring-white">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>

          {/* Notifications Popover Dropdown */}
          {isOpen && (
            <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-xl bg-white border border-gray-200 shadow-xl z-50 overflow-hidden">
              <div className="px-4 py-3 border-b border-gray-100 bg-gray-50 flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <Bell className="h-4 w-4 text-blue-600" />
                  <span className="font-bold text-gray-900 text-xs">Notifications</span>
                  {unreadCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-red-100 text-red-700">
                      {unreadCount} new
                    </span>
                  )}
                </div>

                {unreadCount > 0 && (
                  <button
                    onClick={handleMarkAllRead}
                    className="text-[11px] text-blue-600 hover:text-blue-800 font-semibold flex items-center space-x-1 cursor-pointer"
                  >
                    <Check className="h-3 w-3" />
                    <span>Mark all read</span>
                  </button>
                )}
              </div>

              {/* Notification Popover List */}
              <div className="max-h-80 overflow-y-auto divide-y divide-gray-100">
                {notifications.length === 0 ? (
                  <div className="p-5 text-center text-xs text-gray-400">
                    No unread notifications.
                  </div>
                ) : (
                  notifications.map((n) => {
                    const isError = n.type === 'error';
                    const isWarning = n.type === 'warning';

                    return (
                      <div
                        key={n._id}
                        onClick={() => {
                          setIsOpen(false);
                          navigate('/notifications');
                        }}
                        className="p-3.5 hover:bg-gray-50 transition-colors cursor-pointer flex items-start space-x-2.5 text-xs"
                      >
                        <div className="mt-0.5 shrink-0">
                          {isError ? (
                            <AlertCircle className="h-4 w-4 text-red-600" />
                          ) : isWarning ? (
                            <AlertTriangle className="h-4 w-4 text-amber-500" />
                          ) : (
                            <Info className="h-4 w-4 text-blue-500" />
                          )}
                        </div>
                        <div className="flex-1">
                          <div className="font-bold text-gray-900 leading-tight">{n.title}</div>
                          <p className="text-[11px] text-gray-500 mt-0.5 leading-snug">{n.message}</p>
                          <span className="text-[10px] text-gray-400 mt-1 block">
                            {new Date(n.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Footer Link */}
              <div className="p-2.5 bg-gray-50 border-t border-gray-100 text-center">
                <button
                  onClick={() => {
                    setIsOpen(false);
                    navigate('/notifications');
                  }}
                  className="w-full py-1 text-xs font-semibold text-blue-600 hover:text-blue-800 flex items-center justify-center space-x-1 cursor-pointer"
                >
                  <span>View All Notifications & Alerts</span>
                  <ArrowRight className="h-3 w-3" />
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="h-5 w-[1px] bg-gray-200" />

        {/* User Profile */}
        <div className="flex items-center space-x-3">
          <div className="flex items-center space-x-2.5">
            {user?.profileImage ? (
              <img
                src={user.profileImage}
                alt={user.fullName}
                className="h-8 w-8 rounded-full object-cover border border-gray-200"
              />
            ) : (
              <div className="h-8 w-8 rounded-full bg-blue-600 text-white font-bold flex items-center justify-center text-xs shadow-xs">
                {userInitial}
              </div>
            )}
            <div className="hidden md:flex flex-col">
              <span className="text-xs font-bold text-gray-900 leading-tight">
                {user?.fullName || 'InventIQ User'}
              </span>
              <div className="flex items-center space-x-1 mt-0.5">
                <Badge variant={user?.role === 'admin' ? 'primary' : 'success'} className="py-0 px-1 text-[9px] uppercase font-bold">
                  {user?.role === 'admin' ? 'Admin' : 'Staff'}
                </Badge>
              </div>
            </div>
          </div>

          <button
            onClick={logout}
            className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
            title="Log Out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </header>
  );
}
