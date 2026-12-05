import React from 'react';
import { cn } from '@/utils/cn';

export function SegmentedControl({
  options = [],
  value,
  onChange,
  size = 'md',
  ariaLabel,
  className,
  fullWidth = false,
}) {
  const sizes = {
    sm: 'h-7 text-xs px-2.5',
    md: 'h-8 text-xs px-3',
  };

  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cn(
        'inline-flex items-center rounded-[6px] border border-border bg-muted p-0.5 gap-0.5',
        fullWidth && 'w-full',
        className
      )}
    >
      {options.map((opt) => {
        const optValue = typeof opt === 'string' ? opt : opt.value;
        const optLabel = typeof opt === 'string' ? opt : opt.label;
        const Icon = typeof opt === 'object' ? opt.icon : null;
        const active = value === optValue;

        return (
          <button
            key={optValue}
            type="button"
            aria-pressed={active}
            disabled={typeof opt === 'object' ? opt.disabled : false}
            onClick={() => onChange?.(optValue)}
            className={cn(
              'inline-flex items-center justify-center gap-1.5 rounded-[4px] font-medium transition-colors cursor-pointer select-none whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              fullWidth && 'flex-1',
              sizes[size] || sizes.md,
              active
                ? 'bg-surface text-foreground font-semibold shadow-[var(--iq-shadow-xs)]'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            {Icon && <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
            <span>{optLabel}</span>
          </button>
        );
      })}
    </div>
  );
}
