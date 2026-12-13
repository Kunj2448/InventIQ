import React, { useState, useEffect, Suspense, lazy } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { SidebarProvider } from '@/context/SidebarContext';
import { Sidebar } from '@/components/common/Sidebar';
import { TopNavbar } from '@/components/common/TopNavbar';
import { MobileNavigation } from '@/components/layout/MobileNavigation';
import { RouteLoader } from '@/components/common/RouteLoader';
import { ErrorBoundary } from '@/components/common/ErrorBoundary';

const CommandPalette = lazy(() =>
  import('@/components/layout/CommandPalette').then((m) => ({ default: m.CommandPalette }))
);

function AppShellContent() {
  const [commandOpen, setCommandOpen] = useState(false);
  const location = useLocation();
  const isPosTerminal = location.pathname === '/pos';

  useEffect(() => {
    const handleGlobalKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    };
    document.addEventListener('keydown', handleGlobalKeyDown);
    return () => document.removeEventListener('keydown', handleGlobalKeyDown);
  }, []);

  return (
    <div className="min-h-screen bg-background text-foreground flex overflow-x-hidden">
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
          className={
            isPosTerminal
              ? 'flex-1 min-w-0 min-h-screen flex flex-col overflow-x-hidden'
              : 'flex-1 min-w-0 p-4 sm:p-6 overflow-x-hidden'
          }
        >
          <ErrorBoundary level="page" key={location.pathname}>
            <Suspense fallback={<RouteLoader />}>
              <Outlet />
            </Suspense>
          </ErrorBoundary>
        </main>
      </div>

      {commandOpen && (
        <Suspense fallback={null}>
          <CommandPalette isOpen={commandOpen} onOpenChange={setCommandOpen} />
        </Suspense>
      )}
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
