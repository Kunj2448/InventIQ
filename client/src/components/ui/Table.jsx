import React from 'react';
import { cn } from '@/utils/cn';

export function Table({ className, wrapperClassName, framed = false, ...props }) {
  return (
    <div
      className={cn(
        'relative w-full overflow-x-auto',
        framed && 'rounded-[8px] border border-border bg-surface',
        wrapperClassName
      )}
    >
      <table className={cn('w-full caption-bottom text-[13px] border-collapse', className)} {...props} />
    </div>
  );
}

export function TableHeader({ className, ...props }) {
  return (
    <thead
      className={cn(
        'bg-muted/45 text-muted-foreground font-semibold border-b border-border',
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
      className={cn('border-t border-border bg-muted/40 font-medium text-foreground', className)}
      {...props}
    />
  );
}

export function TableRow({ className, ...props }) {
  return (
    <tr
      className={cn(
        'transition-colors duration-100 hover:bg-surface-hover data-[state=selected]:bg-accent/55',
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
        'h-9 px-3.5 align-middle font-semibold text-[11px] uppercase tracking-wider text-muted-foreground select-none whitespace-nowrap',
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
        'py-2.5 px-3.5 align-middle text-foreground text-[13px]',
        numeric && 'tabular-nums text-right',
        align === 'right' && 'text-right',
        align === 'center' && 'text-center',
        className
      )}
      {...props}
    />
  );
}
