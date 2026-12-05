import React, { forwardRef, useId } from 'react';
import { AlertCircle } from 'lucide-react';
import { cn } from '@/utils/cn';

export const NumberInput = forwardRef(function NumberInput(
  {
    className,
    containerClassName,
    id: providedId,
    label,
    error,
    helperText,
    required,
    prefix,
    suffix,
    ...props
  },
  ref
) {
  const generatedId = useId();
  const inputId = providedId || generatedId;
  const feedbackId = `${inputId}-feedback`;

  return (
    <div className={cn('w-full', containerClassName)}>
      {label && (
        <label htmlFor={inputId} className="block text-[13px] font-medium text-foreground mb-1.5">
          {label}
          {required && (
            <span className="text-destructive ml-1 font-medium" aria-hidden="true">
              *
            </span>
          )}
        </label>
      )}
      <div className="relative flex items-center">
        {prefix && (
          <span className="pointer-events-none absolute left-3 text-xs font-medium text-muted-foreground select-none">
            {prefix}
          </span>
        )}
        <input
          ref={ref}
          id={inputId}
          type="number"
          required={required}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={error || helperText ? feedbackId : undefined}
          className={cn(
            'flex h-9 w-full rounded-[5px] border border-input bg-surface px-3 py-1.5 text-[13px] tabular-nums text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/20 transition-colors duration-150 disabled:cursor-not-allowed disabled:bg-muted',
            prefix && 'pl-7',
            suffix && 'pr-12',
            error && 'border-destructive focus-visible:border-destructive focus-visible:ring-destructive/20',
            className
          )}
          {...props}
        />
        {suffix && (
          <span className="pointer-events-none absolute right-3 text-xs text-muted-foreground select-none">
            {suffix}
          </span>
        )}
      </div>
      {error && (
        <div id={feedbackId} role="alert" className="flex items-center gap-1.5 mt-1.5 text-xs text-destructive font-medium">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}
      {helperText && !error && (
        <p id={feedbackId} className="mt-1.5 text-xs text-muted-foreground">
          {helperText}
        </p>
      )}
    </div>
  );
});

export const CurrencyInput = forwardRef(function CurrencyInput(
  { currencySymbol = '₹', step = '0.01', min = '0', ...props },
  ref
) {
  return <NumberInput ref={ref} prefix={currencySymbol} step={step} min={min} {...props} />;
});
