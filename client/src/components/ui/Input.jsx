import React, { forwardRef, useId } from 'react';
import { AlertCircle } from 'lucide-react';
import { cn } from '@/utils/cn';

export const Input = forwardRef(function Input(
  {
    className,
    containerClassName,
    id: providedId,
    label,
    error,
    helperText,
    required,
    icon: Icon,
    rightElement,
    ...props
  },
  ref
) {
  const generatedId = useId();
  const inputId = providedId || generatedId;
  const feedbackId = `${inputId}-feedback`;

  const renderLabel = () => {
    if (!label) return null;
    const isRequiredInString = typeof label === 'string' && label.endsWith('*');
    const labelText = isRequiredInString ? label.slice(0, -1).trim() : label;
    const isRequired = required || isRequiredInString;

    return (
      <label htmlFor={inputId} className="block text-[13px] font-medium text-foreground mb-1.5">
        {labelText}
        {isRequired && (
          <span className="text-destructive ml-1 font-medium" aria-hidden="true">
            *
          </span>
        )}
      </label>
    );
  };

  return (
    <div className={cn('w-full', containerClassName)}>
      {renderLabel()}
      <div className="relative">
        {Icon && (
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-muted-foreground">
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
          </div>
        )}
        <input
          ref={ref}
          id={inputId}
          required={required}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={error || helperText ? feedbackId : undefined}
          className={cn(
            'flex h-9 w-full rounded-[5px] border border-input bg-surface px-3 py-1.5 text-[13px] text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/20 transition-colors duration-150 disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground read-only:bg-muted/60',
            Icon && 'pl-9',
            rightElement && 'pr-10',
            error && 'border-destructive focus-visible:border-destructive focus-visible:ring-destructive/20',
            className
          )}
          {...props}
        />
        {rightElement && (
          <div className="absolute inset-y-0 right-0 pr-2.5 flex items-center">{rightElement}</div>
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
