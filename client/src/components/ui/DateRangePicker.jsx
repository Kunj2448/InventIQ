import React from 'react';
import { Calendar } from 'lucide-react';
import { cn } from '@/utils/cn';

export function DateRangePicker({
  startDate = '',
  endDate = '',
  onStartDateChange,
  onEndDateChange,
  className,
  startLabel = 'From date',
  endLabel = 'To date',
}) {
  return (
    <div className={cn('inline-flex flex-wrap items-center gap-1.5', className)}>
      <div className="relative inline-flex items-center">
        <Calendar className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
        <input
          type="date"
          aria-label={startLabel}
          value={startDate}
          onChange={(e) => onStartDateChange?.(e.target.value)}
          className="h-9 w-[138px] rounded-[5px] border border-input bg-surface pl-8 pr-2 text-xs tabular-nums text-foreground focus-visible:outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/20"
        />
      </div>
      <span className="text-xs text-muted-foreground" aria-hidden="true">to</span>
      <input
        type="date"
        aria-label={endLabel}
        value={endDate}
        onChange={(e) => onEndDateChange?.(e.target.value)}
        className="h-9 w-[134px] rounded-[5px] border border-input bg-surface px-2.5 text-xs tabular-nums text-foreground focus-visible:outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/20"
      />
    </div>
  );
}
