import React from 'react';
import { cn } from '@/utils/cn';

export function Badge({
  className,
  variant = 'default',
  size = 'sm',
  showDot = false,
  children,
  ...props
}) {
  const variants = {
    default: 'bg-muted text-foreground border-border',
    primary: 'bg-accent text-accent-foreground border-primary/20',
    secondary: 'bg-secondary text-muted-foreground border-border',
    success: 'bg-[var(--iq-success-bg)] text-[var(--iq-success)] border-[var(--iq-success-border)]',
    warning: 'bg-[var(--iq-warning-bg)] text-[var(--iq-warning)] border-[var(--iq-warning-border)]',
    danger: 'bg-[var(--iq-destructive-bg)] text-[var(--iq-destructive)] border-[var(--iq-destructive-border)]',
    destructive: 'bg-[var(--iq-destructive-bg)] text-[var(--iq-destructive)] border-[var(--iq-destructive-border)]',
    info: 'bg-[var(--iq-info-bg)] text-[var(--iq-info)] border-[var(--iq-info-border)]',
    purple: 'bg-accent text-accent-foreground border-primary/20',
    outline: 'bg-surface text-foreground border-border',
  };

  const dotColors = {
    default: 'bg-muted-foreground',
    primary: 'bg-primary',
    secondary: 'bg-muted-foreground',
    success: 'bg-[var(--iq-success)]',
    warning: 'bg-[var(--iq-warning)]',
    danger: 'bg-[var(--iq-destructive)]',
    destructive: 'bg-[var(--iq-destructive)]',
    info: 'bg-[var(--iq-info)]',
    purple: 'bg-primary',
    outline: 'bg-muted-foreground',
  };

  const sizeMap = {
    xs: 'px-1.5 py-0.5 text-[11px]',
    sm: 'px-2 py-0.5 text-xs',
  };

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-[4px] font-medium border whitespace-nowrap leading-none',
        sizeMap[size] || sizeMap.sm,
        variants[variant] || variants.default,
        className
      )}
      {...props}
    >
      {showDot && (
        <span
          aria-hidden="true"
          className={cn('h-1.5 w-1.5 rounded-full shrink-0', dotColors[variant] || dotColors.default)}
        />
      )}
      <span>{children}</span>
    </span>
  );
}
