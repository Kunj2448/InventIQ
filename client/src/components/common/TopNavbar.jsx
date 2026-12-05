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
    <header className="sticky top-0 z-20 h-12 bg-surface border-b border-border px-4 sm:px-6 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={openMobile}
          aria-label="Open navigation menu"
          className="lg:hidden p-1.5 -ml-1.5 rounded-[5px] text-muted-foreground hover:text-foreground hover:bg-surface-hover transition-colors cursor-pointer"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>

        <Breadcrumb />
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onOpenCommandPalette}
          aria-label="Open command palette"
          className="hidden sm:inline-flex items-center gap-2 h-8 px-2.5 rounded-[5px] border border-border bg-background hover:bg-surface-hover text-xs text-muted-foreground transition-colors cursor-pointer"
        >
          <Search className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden md:inline">Search or jump to...</span>
          <kbd className="inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono font-medium bg-surface border border-border rounded-[4px] text-muted-foreground">
            Ctrl K
          </kbd>
        </button>

        <button
          type="button"
          onClick={onOpenCommandPalette}
          aria-label="Search"
          className="sm:hidden p-1.5 rounded-[5px] text-muted-foreground hover:text-foreground hover:bg-surface-hover cursor-pointer"
        >
          <Search className="h-4 w-4" aria-hidden="true" />
        </button>

        <ThemeSwitcher compact />
        <NotificationPanel />
        <ProfileMenu />
      </div>
    </header>
  );
}
