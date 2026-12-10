import React from 'react';
import { ArrowUpRight, ArrowDownRight } from 'lucide-react';
import { cn } from '@/utils/cn';

export function MetricDisplay({
  label,
  value,
  meta,
  deltaPct,
  deltaLabel,
  size = 'md',
  tone = 'default',
  className,
}) {
  const hasDelta = typeof deltaPct === 'number' && !Number.isNaN(deltaPct);
  const isPositive = hasDelta && deltaPct >= 0;

  const valueSizes = {
    hero: 'text-2xl sm:text-[28px] font-bold tracking-tight',
    lg: 'text-xl sm:text-2xl font-bold tracking-tight',
    md: 'text-lg sm:text-xl font-semibold tracking-tight',
    sm: 'text-base font-semibold',
  };

  const toneClasses = {
    default: 'text-foreground',
    positive: 'text-[var(--iq-success)]',
    warning: 'text-[var(--iq-warning)]',
    danger: 'text-[var(--iq-destructive)]',
  };

  return (
    <div className={cn('min-w-0', className)}>
      <div className="flex items-center justify-between gap-2 text-xs font-medium text-muted-foreground">
        <span className="leading-snug">{label}</span>
        {meta && <span className="font-mono text-[11px] text-muted-foreground shrink-0">{meta}</span>}
      </div>
      <div className={cn('mt-1 tabular-nums leading-tight', valueSizes[size] || valueSizes.md, toneClasses[tone] || toneClasses.default)}>
        {value}
      </div>
      {(hasDelta || deltaLabel) && (
        <div className="mt-1 flex items-center gap-1.5 text-xs">
          {hasDelta && (
            <span
              className={cn(
                'inline-flex items-center gap-0.5 font-semibold tabular-nums',
                isPositive ? 'text-[var(--iq-success)]' : 'text-[var(--iq-destructive)]'
              )}
            >
              {isPositive ? (
                <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <ArrowDownRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              )}
              {Math.abs(deltaPct).toFixed(1)}%
            </span>
          )}
          {deltaLabel && <span className="text-muted-foreground leading-snug">{deltaLabel}</span>}
        </div>
      )}
    </div>
  );
}
