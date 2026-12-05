import React from 'react';
import { Menu, Search } from 'lucide-react';
import { useSidebar } from '@/context/SidebarContext';
import { Breadcrumb } from '@/components/common/Breadcrumb';
import { NotificationPanel } from '@/components/layout/NotificationPanel';
import { ProfileMenu } from '@/components/layout/ProfileMenu';
import { ThemeSwitcher } from '@/components/layout/ThemeSwitcher';

export function TopNavbar({ onOpenCommandPalette }) {
  const { openMobile } = useSidebar();

  return (
    <header className="sticky top-0 z-20 h-14 bg-surface border-b border-border px-4 lg:px-6 flex items-center justify-between gap-4 shrink-0">
      {/* Left: Mobile Trigger + Dynamic Breadcrumb */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={openMobile}
          aria-label="Open navigation menu"
          className="lg:hidden p-2 -ml-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-surface-hover cursor-pointer"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>

        <Breadcrumb className="mb-0" />
      </div>

      {/* Right: Command Palette, Theme, Notifications, Profile */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        <button
          type="button"
          onClick={onOpenCommandPalette}
          aria-label="Open command palette"
          className="inline-flex items-center gap-2 h-8 px-2.5 sm:px-3 rounded-md border border-border bg-muted/50 hover:bg-surface-hover text-xs text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
        >
          <Search className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="hidden sm:inline">Search...</span>
          <kbd className="hidden md:inline-block px-1.5 py-0.5 text-[10px] font-mono rounded-[4px] border border-border bg-surface text-muted-foreground">
            Ctrl+K
          </kbd>
        </button>

        <ThemeSwitcher compact />
        <NotificationPanel />
        <ProfileMenu />
      </div>
    </header>
  );
}
