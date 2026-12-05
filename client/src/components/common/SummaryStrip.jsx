import React from 'react';
import { cn } from '@/utils/cn';

/**
 * Unified enterprise summary strip replacing repetitive floating KPI cards.
 * Uses subtle internal dividers, large tabular numerals, and restrained tone accents.
 */
export function SummaryStrip({ items = [], ariaLabel = 'Summary metrics', className }) {
  const colClass =
    items.length >= 5
      ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5'
      : items.length === 4
      ? 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-4'
      : 'grid-cols-1 sm:grid-cols-3';

  return (
    <section aria-label={ariaLabel}>
      <div
        className={cn(
          'rounded-lg border border-border bg-surface shadow-[var(--iq-shadow-xs)] grid divide-y sm:divide-y-0 sm:divide-x divide-border overflow-hidden',
          colClass,
          className
        )}
      >
        {items.map((item) => {
          const isUnavailable =
            item.value === null || item.value === undefined || item.value === 'Unavailable';
          const toneClass =
            item.tone === 'success'
              ? 'text-[var(--iq-success)]'
              : item.tone === 'warning'
              ? 'text-[var(--iq-warning)]'
              : item.tone === 'danger'
              ? 'text-destructive'
              : 'text-foreground';

          return (
            <div key={item.label} className="p-4 flex flex-col justify-between gap-1.5 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-muted-foreground truncate">
                  {item.label}
                </span>
                {item.growthPct !== null && item.growthPct !== undefined && (
                  <span
                    className={cn(
                      'text-[11px] font-medium tabular-nums shrink-0',
                      item.growthPct > 0
                        ? 'text-[var(--iq-success)]'
                        : item.growthPct < 0
                        ? 'text-destructive'
                        : 'text-muted-foreground'
                    )}
                  >
                    {item.growthPct > 0 ? `+${item.growthPct}%` : `${item.growthPct}%`}
                  </span>
                )}
              </div>

              <p
                className={cn(
                  'tabular-nums tracking-tight leading-tight',
                  isUnavailable
                    ? 'text-[var(--iq-warning)] text-base font-semibold'
                    : cn('text-2xl sm:text-[26px] font-semibold', toneClass)
                )}
              >
                {isUnavailable ? 'Unavailable' : item.value}
              </p>

              {item.subtitle && (
                <p className="text-xs text-muted-foreground truncate">{item.subtitle}</p>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
