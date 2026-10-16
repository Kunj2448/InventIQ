import React from 'react';
import { Outlet, Navigate } from 'react-router-dom';
import { SidebarProvider, useSidebar } from '@/context/SidebarContext';
import { useAuth } from '@/context/AuthContext';
import { Sidebar } from '@/components/common/Sidebar';
import { TopNavbar } from '@/components/common/TopNavbar';
import { cn } from '@/utils/cn';

function DashboardContent() {
  const { isCollapsed } = useSidebar();
  const { isAuthenticated } = useAuth();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Sidebar Navigation */}
      <Sidebar />

      {/* Main Content Workspace Wrapper */}
      <div
        className={cn(
          'flex-1 flex flex-col min-w-0 transition-all duration-300',
          isCollapsed ? 'lg:pl-20' : 'lg:pl-64'
        )}
      >
        {/* Top Header Navbar */}
        <TopNavbar />

        {/* Main Content Workspace */}
        <main className="flex-1 p-4 lg:p-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>

        {/* Footer */}
        <footer className="border-t border-slate-200 bg-white py-4 px-6 text-center lg:text-left text-xs text-slate-500 flex flex-col lg:flex-row items-center justify-between gap-2">
          <div>
            © 2026 <span className="font-semibold text-slate-800">InventIQ</span>. Smart Inventory Management System.
          </div>
          <div className="flex items-center space-x-4 text-slate-400">
            <span className="hover:text-slate-600 cursor-pointer">Documentation</span>
            <span>•</span>
            <span className="hover:text-slate-600 cursor-pointer">Support</span>
            <span>•</span>
            <span className="hover:text-slate-600 cursor-pointer">v1.0.0</span>
          </div>
        </footer>
      </div>
    </div>
  );
}

export function DashboardLayout() {
  return (
    <SidebarProvider>
      <DashboardContent />
    </SidebarProvider>
  );
}
