import React from 'react';
import { ArrowUpRight, ArrowDownRight } from 'lucide-react';
import { SkeletonCard } from '@/components/ui/Skeleton';

export function MetricCard({ title, value, subtitle, growthPct, icon: Icon, loading = false }) {
  if (loading) {
    return <SkeletonCard />;
  }

  const isUnavailable = value === null || value === undefined || value === 'Unavailable';

  return (
    <div className="bg-surface p-5 rounded-lg border border-border shadow-[var(--iq-shadow-xs)] flex flex-col justify-between space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-muted-foreground">{title}</span>
        {Icon && (
          <div className="p-2 rounded-md bg-muted text-foreground">
            <Icon className="h-4 w-4" aria-hidden="true" />
          </div>
        )}
      </div>

      <div className="flex items-baseline justify-between gap-2">
        <p
          className={`tabular-nums tracking-tight ${
            isUnavailable
              ? 'text-[var(--iq-warning)] text-base font-semibold'
              : 'text-2xl font-bold text-foreground'
          }`}
        >
          {isUnavailable ? 'Unavailable' : value}
        </p>
        {growthPct !== null && growthPct !== undefined && (
          <span
            className={`inline-flex items-center gap-0.5 text-[11px] font-semibold px-1.5 py-0.5 rounded-sm tabular-nums ${
              growthPct > 0
                ? 'bg-[var(--iq-success-bg)] text-[var(--iq-success)]'
                : growthPct < 0
                ? 'bg-[var(--iq-destructive-bg)] text-destructive'
                : 'bg-muted text-muted-foreground'
            }`}
          >
            {growthPct > 0 && <ArrowUpRight className="h-3 w-3" aria-hidden="true" />}
            {growthPct < 0 && <ArrowDownRight className="h-3 w-3" aria-hidden="true" />}
            {growthPct > 0 ? `+${growthPct}%` : `${growthPct}%`}
          </span>
        )}
      </div>

      {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
    </div>
  );
}
