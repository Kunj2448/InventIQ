import React from 'react';
import { cn } from '@/utils/cn';

const STATUS_MAP = {
  active: { label: 'Active', dot: 'bg-[var(--iq-success)]', text: 'text-foreground' },
  inactive: { label: 'Inactive', dot: 'bg-muted-foreground/70', text: 'text-muted-foreground' },
  archived: { label: 'Archived', dot: 'bg-muted-foreground/70', text: 'text-muted-foreground' },
  completed: { label: 'Completed', dot: 'bg-[var(--iq-success)]', text: 'text-foreground' },
  cancelled: { label: 'Cancelled', dot: 'bg-[var(--iq-destructive)]', text: 'text-[var(--iq-destructive)]' },
  paid: { label: 'Paid', dot: 'bg-[var(--iq-success)]', text: 'text-foreground' },
  partial: { label: 'Partial', dot: 'bg-[var(--iq-warning)]', text: 'text-[var(--iq-warning)]' },
  pending: { label: 'Pending', dot: 'bg-[var(--iq-destructive)]', text: 'text-[var(--iq-destructive)]' },
  in_stock: { label: 'In Stock', dot: 'bg-[var(--iq-success)]', text: 'text-foreground' },
  low_stock: { label: 'Low Stock', dot: 'bg-[var(--iq-warning)]', text: 'text-[var(--iq-warning)]' },
  out_of_stock: { label: 'Out of Stock', dot: 'bg-[var(--iq-destructive)]', text: 'text-[var(--iq-destructive)]' },
  verified: { label: 'Verified', dot: 'bg-[var(--iq-success)]', text: 'text-[var(--iq-success)]' },
  unverified: { label: 'Unverified', dot: 'bg-[var(--iq-warning)]', text: 'text-[var(--iq-warning)]' },
};

export function StatusIndicator({ status, label, className }) {
  const key = String(status || '').toLowerCase().replace(/\s+/g, '_');
  const config = STATUS_MAP[key] || {
    label: label || status || 'Unknown',
    dot: 'bg-muted-foreground',
    text: 'text-muted-foreground',
  };

  return (
    <span className={cn('inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap', config.text, className)}>
      <span aria-hidden="true" className={cn('h-1.5 w-1.5 rounded-full shrink-0', config.dot)} />
      <span>{label || config.label}</span>
    </span>
  );
}

/**
 * Backward-compatible StatusBadge alias using the clean dot-indicator visual language.
 */
export function StatusBadge({ status, label, className }) {
  return <StatusIndicator status={status} label={label} className={className} />;
}
