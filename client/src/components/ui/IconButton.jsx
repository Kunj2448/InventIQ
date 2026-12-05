import React, { forwardRef } from 'react';
import { cn } from '@/utils/cn';
import { Tooltip } from './Dialog';

export const IconButton = forwardRef(function IconButton(
  {
    icon: Icon,
    label,
    tooltip,
    variant = 'ghost',
    size = 'md',
    className,
    children,
    ...props
  },
  ref
) {
  const variants = {
    ghost: 'text-muted-foreground hover:text-foreground hover:bg-surface-hover border-transparent',
    outline: 'text-foreground bg-surface hover:bg-surface-hover border-border',
    secondary: 'text-secondary-foreground bg-secondary hover:bg-surface-hover border-border',
    destructive: 'text-destructive hover:bg-[var(--iq-destructive-bg)] border-transparent',
  };

  const sizes = {
    sm: 'h-7 w-7',
    md: 'h-8 w-8',
    lg: 'h-9 w-9',
  };

  const btn = (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      className={cn(
        'inline-flex items-center justify-center rounded-[5px] border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 disabled:pointer-events-none cursor-pointer shrink-0',
        variants[variant] || variants.ghost,
        sizes[size] || sizes.md,
        className
      )}
      {...props}
    >
      {Icon ? <Icon className="h-4 w-4" aria-hidden="true" /> : children}
    </button>
  );

  if (tooltip || label) {
    return <Tooltip content={tooltip || label}>{btn}</Tooltip>;
  }
  return btn;
});
