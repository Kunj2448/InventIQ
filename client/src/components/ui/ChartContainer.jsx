import React from 'react';
import { cn } from '@/utils/cn';

export function ChartContainer({
  title,
  subtitle,
  actions,
  legend,
  isEmpty = false,
  emptyMessage = 'No chart data available for this period.',
  ariaSummary,
  children,
  className,
  bodyClassName,
}) {
  return (
    <section
      aria-label={title}
      className={cn('rounded-[8px] border border-border bg-surface overflow-hidden', className)}
    >
      {(title || actions || legend) && (
        <div className="px-4 py-3 border-b border-border flex flex-wrap items-center justify-between gap-3">
          <div>
            {title && <h3 className="text-sm font-semibold text-foreground">{title}</h3>}
            {subtitle && <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {legend}
            {actions}
          </div>
        </div>
      )}
      <div className={cn('p-4', bodyClassName)}>
        {ariaSummary && <p className="sr-only">{ariaSummary}</p>}
        {isEmpty ? (
          <div className="h-56 flex items-center justify-center text-xs text-muted-foreground">
            {emptyMessage}
          </div>
        ) : (
          children
        )}
      </div>
    </section>
  );
}
