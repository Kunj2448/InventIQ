import React, { useState, Suspense } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { SidebarProvider } from '@/context/SidebarContext';
import { Sidebar } from '@/components/common/Sidebar';
import { TopNavbar } from '@/components/common/TopNavbar';
import { MobileNavigation } from '@/components/layout/MobileNavigation';
import { CommandPalette } from '@/components/layout/CommandPalette';
import { RouteLoader } from '@/components/common/RouteLoader';
import { ErrorBoundary } from '@/components/common/ErrorBoundary';

function AppShellContent() {
  const [commandOpen, setCommandOpen] = useState(false);
  const location = useLocation();

  return (
    <div className="min-h-screen bg-background text-foreground flex">
      {/* Skip-to-content accessibility link */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:px-4 focus:py-2 focus:rounded-md focus:bg-primary focus:text-primary-foreground focus:text-xs focus:font-semibold"
      >
        Skip to main content
      </a>

      {/* Desktop Sidebar & Mobile Drawer */}
      <Sidebar />
      <MobileNavigation />

      {/* Main Workspace Column */}
      <div className="flex-1 flex flex-col min-w-0">
        <TopNavbar onOpenCommandPalette={() => setCommandOpen(true)} />

        <main id="main-content" className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8">
          <ErrorBoundary level="page" key={location.pathname}>
            <Suspense fallback={<RouteLoader />}>
              <Outlet />
            </Suspense>
          </ErrorBoundary>
        </main>

        <footer className="border-t border-border bg-surface py-3.5 px-6 text-xs text-muted-foreground flex flex-col sm:flex-row items-center justify-between gap-2">
          <div>
            © {new Date().getFullYear()} <span className="font-semibold text-foreground">InventIQ</span>. Smart Inventory Management System.
          </div>
          <div className="flex items-center gap-3">
            <span>v1.0.0</span>
          </div>
        </footer>
      </div>

      {/* Global Command Palette (Ctrl+K / Cmd+K) */}
      <CommandPalette isOpen={commandOpen} onOpenChange={setCommandOpen} />
    </div>
  );
}

export function DashboardLayout() {
  return (
    <SidebarProvider>
      <AppShellContent />
    </SidebarProvider>
  );
}
