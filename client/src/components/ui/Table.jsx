import React from 'react';
import { cn } from '@/utils/cn';

export function Table({ className, ...props }) {
  return (
    <div className="relative w-full overflow-x-auto rounded-lg border border-border bg-surface shadow-[var(--iq-shadow-xs)]">
      <table className={cn('w-full caption-bottom text-sm border-collapse', className)} {...props} />
    </div>
  );
}

export function TableHeader({ className, ...props }) {
  return (
    <thead
      className={cn(
        'bg-muted/70 text-muted-foreground font-semibold border-b border-border sticky top-0 z-10',
        className
      )}
      {...props}
    />
  );
}

export function TableBody({ className, ...props }) {
  return (
    <tbody
      className={cn('divide-y divide-border [&_tr:last-child]:border-0', className)}
      {...props}
    />
  );
}

export function TableFooter({ className, ...props }) {
  return (
    <tfoot
      className={cn('border-t border-border bg-muted/50 font-medium text-foreground', className)}
      {...props}
    />
  );
}

export function TableRow({ className, ...props }) {
  return (
    <tr
      className={cn(
        'transition-colors duration-150 hover:bg-surface-hover data-[state=selected]:bg-accent/50',
        className
      )}
      {...props}
    />
  );
}

export function TableHead({ className, align = 'left', ...props }) {
  return (
    <th
      scope="col"
      className={cn(
        'h-10 px-4 align-middle font-semibold text-xs uppercase tracking-wider text-muted-foreground select-none',
        align === 'right' && 'text-right',
        align === 'center' && 'text-center',
        align === 'left' && 'text-left',
        className
      )}
      {...props}
    />
  );
}

export function TableCell({ className, align = 'left', numeric = false, ...props }) {
  return (
    <td
      className={cn(
        'py-3 px-4 align-middle text-foreground text-sm',
        numeric && 'tabular-nums text-right',
        align === 'right' && 'text-right',
        align === 'center' && 'text-center',
        className
      )}
      {...props}
    />
  );
}
