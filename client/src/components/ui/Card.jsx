import React from 'react';
import { cn } from '@/utils/cn';

export function Card({ className, variant = 'default', ...props }) {
  const variants = {
    default: 'bg-surface border border-border rounded-[8px]',
    flat: 'bg-muted/40 border border-border rounded-[8px]',
    elevated: 'bg-surface-elevated border border-border rounded-[8px] shadow-[var(--iq-shadow-sm)]',
  };

  return (
    <div
      className={cn(variants[variant] || variants.default, 'transition-colors duration-150', className)}
      {...props}
    />
  );
}

export function CardHeader({ className, ...props }) {
  return (
    <div
      className={cn('px-4 py-3.5 border-b border-border flex flex-col space-y-0.5', className)}
      {...props}
    />
  );
}

export function CardTitle({ className, ...props }) {
  return (
    <h3
      className={cn('text-sm font-semibold text-foreground tracking-tight leading-snug', className)}
      {...props}
    />
  );
}

export function CardDescription({ className, ...props }) {
  return (
    <p className={cn('text-xs text-muted-foreground', className)} {...props} />
  );
}

export function CardContent({ className, ...props }) {
  return <div className={cn('p-4', className)} {...props} />;
}

export function CardFooter({ className, ...props }) {
  return (
    <div
      className={cn('px-4 py-3 border-t border-border flex items-center justify-between gap-3', className)}
      {...props}
    />
  );
}
