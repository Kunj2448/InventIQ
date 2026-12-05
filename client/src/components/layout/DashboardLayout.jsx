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
  const isPosTerminal = location.pathname === '/pos';

  return (
    <div className="min-h-screen bg-background text-foreground flex">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:px-4 focus:py-2 focus:rounded-[5px] focus:bg-primary focus:text-primary-foreground focus:text-xs focus:font-semibold"
      >
        Skip to main content
      </a>

      {!isPosTerminal && <Sidebar />}
      <MobileNavigation />

      <div className="flex-1 flex flex-col min-w-0">
        {!isPosTerminal && <TopNavbar onOpenCommandPalette={() => setCommandOpen(true)} />}

        <main
          id="main-content"
          className={isPosTerminal ? 'flex-1 min-w-0 min-h-screen flex flex-col' : 'flex-1 min-w-0 p-4 sm:p-6'}
        >
          <ErrorBoundary level="page" key={location.pathname}>
            <Suspense fallback={<RouteLoader />}>
              <Outlet />
            </Suspense>
          </ErrorBoundary>
        </main>
      </div>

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
