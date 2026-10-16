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
    'inline-flex items-center justify-center font-medium rounded-[10px] transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:opacity-50 disabled:pointer-events-none cursor-pointer select-none';

  const variants = {
    primary:
      'bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white border border-blue-600 shadow-xs hover:shadow-sm',
    secondary:
      'bg-white hover:bg-gray-50 active:bg-gray-100 text-gray-700 border border-gray-300 shadow-xs hover:shadow-sm',
    outline:
      'bg-white hover:bg-gray-50 active:bg-gray-100 text-gray-700 border border-gray-300 shadow-xs',
    danger:
      'bg-red-600 hover:bg-red-700 active:bg-red-800 text-white border border-red-600 shadow-xs hover:shadow-sm',
    warning:
      'bg-amber-500 hover:bg-amber-600 text-white border border-amber-500 shadow-xs',
    success:
      'bg-emerald-600 hover:bg-emerald-700 text-white border border-emerald-600 shadow-xs',
    ghost:
      'bg-transparent text-gray-600 hover:bg-gray-100 hover:text-gray-900 border border-transparent',
  };

  const sizes = {
    sm: 'px-3 py-1.5 text-xs gap-1.5 h-8',
    md: 'px-4 py-2.5 text-sm gap-2 h-[44px]',
    lg: 'px-5 py-3 text-sm gap-2 h-12 font-semibold',
    icon: 'p-2 w-9 h-9 shrink-0 justify-center',
  };

  return (
    <button
      type={type}
      disabled={disabled || isLoading}
      className={cn(baseStyles, variants[variant], sizes[size], className)}
      {...props}
    >
      {isLoading ? (
        <>
          <Loader2 className="h-4 w-4 animate-spin shrink-0" />
          <span>{typeof children === 'string' ? children : 'Loading...'}</span>
        </>
      ) : (
        children
      )}
    </button>
  );
}
