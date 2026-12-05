import React from 'react';
import { cn } from '@/utils/cn';
import { formatCurrency } from '@/utils/formatters';

export function TransactionSummary({
  rows = [],
  totalLabel = 'Total Payable',
  totalAmount = 0,
  className,
}) {
  return (
    <div className={cn('space-y-1.5 text-xs tabular-nums', className)}>
      {rows.map((row, idx) => (
        <div
          key={row.label || idx}
          className={cn(
            'flex items-center justify-between gap-3',
            row.tone === 'positive' && 'text-[var(--iq-success)] font-medium',
            row.tone === 'warning' && 'text-[var(--iq-warning)] font-medium',
            row.tone === 'danger' && 'text-[var(--iq-destructive)] font-medium',
            !row.tone && 'text-muted-foreground'
          )}
        >
          <span>{row.label}</span>
          <span className="font-medium text-foreground">
            {row.formatted ?? formatCurrency(row.amount ?? 0)}
          </span>
        </div>
      ))}
      <div className="pt-2 mt-1.5 border-t border-border flex items-center justify-between gap-3 text-sm font-bold text-foreground">
        <span>{totalLabel}</span>
        <span className="text-base tabular-nums">{formatCurrency(totalAmount)}</span>
      </div>
    </div>
  );
}
