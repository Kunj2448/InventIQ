import React, { forwardRef } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '@/utils/cn';

export const Button = forwardRef(function Button(
  {
    className,
    variant = 'primary',
    size = 'md',
    type = 'button',
    children,
    disabled = false,
    isLoading = false,
    loadingText,
    ...props
  },
  ref
) {
  const baseStyles =
    'inline-flex items-center justify-center font-medium rounded-[5px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:opacity-50 disabled:pointer-events-none cursor-pointer select-none whitespace-nowrap';

  const variants = {
    primary:
      'bg-primary hover:bg-primary-hover text-primary-foreground border border-transparent shadow-[var(--iq-shadow-xs)]',
    secondary:
      'bg-secondary hover:bg-surface-hover text-secondary-foreground border border-border',
    outline:
      'bg-surface hover:bg-surface-hover text-foreground border border-border',
    ghost:
      'bg-transparent text-muted-foreground hover:bg-surface-hover hover:text-foreground border border-transparent',
    destructive:
      'bg-destructive hover:opacity-90 text-white border border-transparent',
    danger:
      'bg-destructive hover:opacity-90 text-white border border-transparent',
    warning:
      'bg-[var(--iq-warning)] hover:opacity-90 text-white border border-transparent',
    success:
      'bg-[var(--iq-success)] hover:opacity-90 text-white border border-transparent',
    link:
      'bg-transparent text-primary hover:underline border border-transparent px-0 h-auto',
  };

  const sizes = {
    xs: 'px-2.5 py-1 text-xs gap-1.5 h-7',
    sm: 'px-3 py-1.5 text-xs gap-1.5 h-8',
    md: 'px-3.5 py-2 text-[13px] gap-2 h-9',
    default: 'px-3.5 py-2 text-[13px] gap-2 h-9',
    lg: 'px-4.5 py-2.5 text-sm gap-2 h-10 font-semibold',
    icon: 'p-0 w-8 h-8 shrink-0 justify-center',
  };

  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || isLoading}
      aria-busy={isLoading || undefined}
      className={cn(baseStyles, variants[variant] || variants.primary, sizes[size] || sizes.md, className)}
      {...props}
    >
      {isLoading ? (
        <>
          <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" aria-hidden="true" />
          {size !== 'icon' && (
            <span>{loadingText || (typeof children === 'string' ? children : 'Saving...')}</span>
          )}
        </>
      ) : (
        children
      )}
    </button>
  );
});
