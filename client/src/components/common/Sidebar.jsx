import React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Package,
  Layers,
  Truck,
  ShoppingCart,
  Receipt,
  BarChart3,
  Users,
  Settings,
  Bell,
  History,
  ChevronLeft,
  ChevronRight,
  LogOut,
  Boxes,
} from 'lucide-react';
import { useSidebar } from '@/context/SidebarContext';
import { useAuth } from '@/context/AuthContext';
import { cn } from '@/utils/cn';

export function Sidebar() {
  const { isCollapsed, isMobileOpen, toggleCollapse, closeMobile } = useSidebar();
  const { user, logout } = useAuth();
  const location = useLocation();

  const navigation = [
    { name: 'Dashboard', path: '/dashboard', icon: LayoutDashboard, role: 'all' },
    { name: 'Products', path: '/products', icon: Package, role: 'all' },
    { name: 'Categories', path: '/categories', icon: Layers, role: 'admin' },
    { name: 'Suppliers', path: '/suppliers', icon: Truck, role: 'admin' },
    { name: 'Purchases', path: '/purchases', icon: ShoppingCart, role: 'admin' },
    { name: 'Sales / POS', path: '/sales', icon: Receipt, role: 'all' },
    { name: 'Notifications', path: '/notifications', icon: Bell, role: 'all' },
    { name: 'Reports', path: '/reports', icon: BarChart3, role: 'admin' },
    { name: 'Staff Management', path: '/staff', icon: Users, role: 'admin' },
    { name: 'Activity Audit', path: '/activity-logs', icon: History, role: 'admin' },
    { name: 'Settings', path: '/settings', icon: Settings, role: 'admin' },
  ];

  const userRole = user?.role || 'staff';
  const visibleNav = navigation.filter(
    (item) => item.role === 'all' || item.role === userRole
  );

  return (
    <>
      {/* Mobile Drawer Overlay */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/50 lg:hidden"
          onClick={closeMobile}
        />
      )}

      {/* Sidebar Container */}
      <aside
        className={cn(
          'fixed top-0 bottom-0 left-0 z-50 flex flex-col border-r border-slate-800 bg-slate-900 text-slate-300 transition-all duration-200 shadow-md select-none',
          isCollapsed ? 'w-16' : 'w-60',
          isMobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        )}
      >
        {/* Brand Logo & Header */}
        <div
          className={cn(
            'flex h-14 items-center border-b border-slate-800 transition-all duration-200',
            isCollapsed ? 'justify-center px-2' : 'justify-between px-3.5'
          )}
        >
          {!isCollapsed ? (
            <>
              <div className="flex items-center space-x-2.5 overflow-hidden">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white font-bold shadow-xs">
                  <Boxes className="h-4 w-4" />
                </div>
                <div className="flex flex-col truncate">
                  <span className="text-sm font-bold tracking-tight text-white leading-none">InventIQ</span>
                  <span className="text-[10px] text-slate-400 font-medium tracking-wider uppercase mt-0.5">Inventory ERP</span>
                </div>
              </div>

              {/* Desktop Toggle Button (Expanded) */}
              <button
                onClick={toggleCollapse}
                className="hidden lg:flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-slate-800 text-slate-400 hover:bg-slate-700 hover:text-white transition-colors border border-slate-700 cursor-pointer"
                title="Collapse Sidebar"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
            </>
          ) : (
            /* Desktop Toggle & Logo Button (Collapsed) */
            <button
              onClick={toggleCollapse}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white font-bold shadow-xs hover:bg-blue-500 transition-colors cursor-pointer group relative"
              title="Expand Sidebar"
            >
              <Boxes className="h-4 w-4 group-hover:hidden" />
              <ChevronRight className="h-4 w-4 hidden group-hover:block" />
            </button>
          )}
        </div>

        {/* Navigation Items */}
        <div className="flex-1 overflow-y-auto py-3 px-2 space-y-1">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const isActive = location.pathname === item.path;

            return (
              <NavLink
                key={item.path}
                to={item.path}
                onClick={closeMobile}
                className={cn(
                  'flex items-center rounded-lg text-xs font-semibold transition-all duration-150 relative group',
                  isCollapsed ? 'w-10 h-10 mx-auto justify-center p-0' : 'w-full space-x-3 px-3 py-2.5',
                  isActive
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-400 hover:bg-slate-800 hover:text-slate-100'
                )}
              >
                <Icon className={cn('h-4 w-4 shrink-0', isActive ? 'text-white' : 'text-slate-400 group-hover:text-slate-200')} />
                {!isCollapsed && <span className="truncate">{item.name}</span>}

                {/* Tooltip when collapsed */}
                {isCollapsed && (
                  <div className="absolute left-full ml-3 hidden rounded-md bg-slate-800 px-2.5 py-1 text-xs font-medium text-white shadow-md group-hover:block z-50 whitespace-nowrap border border-slate-700">
                    {item.name}
                  </div>
                )}
              </NavLink>
            );
          })}
        </div>

        {/* User Info & Logout Footer */}
        <div className="p-2.5 border-t border-slate-800 space-y-1.5">
          {!isCollapsed && user && (
            <div className="bg-slate-800/80 p-2.5 rounded-lg border border-slate-700/60">
              <div className="text-xs font-bold text-white truncate">
                {user.fullName || user.email}
              </div>
              <div className="flex items-center justify-between text-[10px] text-slate-400 mt-0.5">
                <span>Role:</span>
                <span className={`font-bold uppercase ${user.role === 'admin' ? 'text-blue-400' : 'text-emerald-400'}`}>
                  {user.role}
                </span>
              </div>
            </div>
          )}

          {/* Logout Button */}
          <button
            onClick={logout}
            className={cn(
              'flex items-center rounded-lg text-xs font-semibold text-rose-400 hover:bg-rose-950/40 hover:text-rose-300 transition-colors cursor-pointer',
              isCollapsed ? 'w-10 h-10 mx-auto justify-center p-0' : 'w-full space-x-2.5 px-3 py-2'
            )}
            title="Logout"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {!isCollapsed && <span>Logout</span>}
          </button>
        </div>
      </aside>
    </>
  );
}
