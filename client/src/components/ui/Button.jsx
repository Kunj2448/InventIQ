import React from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '@/utils/cn';

export function Button({
  className,
  variant = 'primary',
  size = 'md',
  type = 'button',
  children,
  disabled = false,
  isLoading = false,
  ...props
}) {
  const baseStyles =
    'inline-flex items-center justify-center font-medium rounded-md transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:opacity-50 disabled:pointer-events-none cursor-pointer select-none';

  const variants = {
    primary:
      'bg-primary hover:bg-primary-hover text-primary-foreground border border-transparent shadow-xs',
    secondary:
      'bg-secondary hover:bg-surface-hover text-secondary-foreground border border-border shadow-xs',
    outline:
      'bg-surface hover:bg-surface-hover text-foreground border border-border shadow-xs',
    ghost:
      'bg-transparent text-muted-foreground hover:bg-surface-hover hover:text-foreground border border-transparent',
    destructive:
      'bg-destructive hover:opacity-90 text-white border border-transparent shadow-xs',
    danger:
      'bg-destructive hover:opacity-90 text-white border border-transparent shadow-xs',
    warning:
      'bg-[var(--iq-warning)] hover:opacity-90 text-white border border-transparent shadow-xs',
    success:
      'bg-[var(--iq-success)] hover:opacity-90 text-white border border-transparent shadow-xs',
    link:
      'bg-transparent text-primary hover:underline border border-transparent px-0 h-auto',
  };

  const sizes = {
    sm: 'px-3 py-1.5 text-xs gap-1.5 h-8',
    md: 'px-4 py-2 text-sm gap-2 h-10',
    default: 'px-4 py-2 text-sm gap-2 h-10',
    lg: 'px-5 py-2.5 text-sm gap-2 h-11 font-semibold',
    icon: 'p-2 w-9 h-9 shrink-0 justify-center',
  };

  return (
    <button
      type={type}
      disabled={disabled || isLoading}
      aria-busy={isLoading || undefined}
      className={cn(baseStyles, variants[variant] || variants.primary, sizes[size] || sizes.md, className)}
      {...props}
    >
      {isLoading ? (
        <>
          <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
          <span>{typeof children === 'string' ? children : 'Loading...'}</span>
        </>
      ) : (
        children
      )}
    </button>
  );
}
