import React from 'react';
import { cn } from '@/utils/cn';
import { SearchInput } from '@/components/ui/SearchInput';

export function TableToolbar({
  searchValue = '',
  onSearchChange,
  searchPlaceholder = 'Search...',
  filters,
  actions,
  className,
}) {
  return (
    <div className={cn('flex flex-wrap items-center justify-between gap-2.5 px-4 py-2.5 border-b border-border bg-surface', className)}>
      <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
        {onSearchChange && (
          <SearchInput
            value={searchValue}
            onChange={(e) => onSearchChange(e.target.value)}
            onClear={() => onSearchChange('')}
            placeholder={searchPlaceholder}
            className="w-full sm:w-64"
          />
        )}
        {filters}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
