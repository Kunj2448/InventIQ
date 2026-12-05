import React from 'react';
import { cn } from '@/utils/cn';

export function Card({ className, ...props }) {
  return (
    <div
      className={cn(
        'rounded-lg border border-border bg-surface text-foreground shadow-[var(--iq-shadow-xs)]',
        className
      )}
      {...props}
    />
  );
}

export function CardHeader({ className, ...props }) {
  return <div className={cn('flex flex-col space-y-1 p-4 sm:p-5 pb-3', className)} {...props} />;
}

export function CardTitle({ className, ...props }) {
  return (
    <h3
      className={cn('text-[15px] font-semibold text-foreground tracking-tight', className)}
      {...props}
    />
  );
}

export function CardDescription({ className, ...props }) {
  return <p className={cn('text-xs text-muted-foreground font-normal', className)} {...props} />;
}

export function CardContent({ className, ...props }) {
  return <div className={cn('p-4 sm:p-5 pt-0', className)} {...props} />;
}

export function CardFooter({ className, ...props }) {
  return (
    <div
      className={cn('flex items-center p-4 sm:p-5 pt-3.5 border-t border-border mt-2', className)}
      {...props}
    />
  );
}
