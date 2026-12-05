import React from 'react';
import { cn } from '@/utils/cn';

const STATUS_MAP = {
  active: { label: 'Active', dot: 'bg-[var(--iq-success)]', text: 'text-foreground' },
  inactive: { label: 'Inactive', dot: 'bg-muted-foreground', text: 'text-muted-foreground' },
  archived: { label: 'Archived', dot: 'bg-muted-foreground', text: 'text-muted-foreground' },
  completed: { label: 'Completed', dot: 'bg-[var(--iq-success)]', text: 'text-foreground' },
  cancelled: { label: 'Cancelled', dot: 'bg-[var(--iq-destructive)]', text: 'text-[var(--iq-destructive)]' },
  paid: { label: 'Paid', dot: 'bg-[var(--iq-success)]', text: 'text-foreground' },
  pending: { label: 'Pending', dot: 'bg-[var(--iq-warning)]', text: 'text-[var(--iq-warning)]' },
  partial: { label: 'Partial', dot: 'bg-[var(--iq-info)]', text: 'text-[var(--iq-info)]' },
  unpaid: { label: 'Unpaid', dot: 'bg-[var(--iq-destructive)]', text: 'text-[var(--iq-destructive)]' },
  in_stock: { label: 'In Stock', dot: 'bg-[var(--iq-success)]', text: 'text-foreground' },
  low_stock: { label: 'Low Stock', dot: 'bg-[var(--iq-warning)]', text: 'text-[var(--iq-warning)]' },
  out_of_stock: { label: 'Out of Stock', dot: 'bg-[var(--iq-destructive)]', text: 'text-[var(--iq-destructive)]' },
};

export function StatusBadge({ status, label: customLabel, className }) {
  const key = String(status || '').toLowerCase().trim();
  const config = STATUS_MAP[key] || {
    label: status || 'Unknown',
    dot: 'bg-muted-foreground',
    text: 'text-foreground',
  };

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[4px] border border-border bg-muted/40 text-xs font-medium whitespace-nowrap',
        config.text,
        className
      )}
    >
      <span aria-hidden="true" className={cn('h-1.5 w-1.5 rounded-full shrink-0', config.dot)} />
      <span>{customLabel || config.label}</span>
    </span>
  );
}
