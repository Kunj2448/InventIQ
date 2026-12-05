import React from 'react';
import { cn } from '@/utils/cn';

export function Divider({ className }) {
  return <hr className={cn('border-t border-border my-4', className)} />;
}

export function SectionHeader({ title, description, action, className }) {
  return (
    <div className={cn('flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4', className)}>
      <div>
        <h2 className="text-lg font-semibold text-foreground tracking-tight">{title}</h2>
        {description && <p className="text-xs text-muted-foreground mt-0.5">{description}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function KeyValueList({ items = [], className }) {
  return (
    <dl className={cn('divide-y divide-border text-sm', className)}>
      {items.map((item, idx) => (
        <div key={item.label || idx} className="py-2.5 flex items-center justify-between gap-4">
          <dt className="text-muted-foreground font-normal">{item.label}</dt>
          <dd className="text-foreground font-medium tabular-nums text-right">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Avatar({ name = 'User', size = 'md', className }) {
  const initials = String(name)
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');

  const sizeMap = {
    sm: 'h-7 w-7 text-[11px]',
    md: 'h-9 w-9 text-xs',
    lg: 'h-11 w-11 text-sm',
  };

  return (
    <span
      aria-label={name}
      className={cn(
        'inline-flex items-center justify-center rounded-full bg-accent text-accent-foreground font-semibold shrink-0 select-none',
        sizeMap[size] || sizeMap.md,
        className
      )}
    >
      {initials || 'U'}
    </span>
  );
}

