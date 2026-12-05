import React, { forwardRef, useId } from 'react';
import { AlertCircle } from 'lucide-react';
import { cn } from '@/utils/cn';

function FieldFeedback({ id, error, helperText }) {
  if (error) {
    return (
      <div id={id} role="alert" className="flex items-center gap-1.5 mt-1.5 text-xs text-destructive font-medium">
        <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{error}</span>
      </div>
    );
  }
  if (helperText) {
    return (
      <p id={id} className="mt-1.5 text-xs text-muted-foreground">
        {helperText}
      </p>
    );
  }
  return null;
}

function renderFieldLabel(fieldId, label, required) {
  if (!label) return null;
  const isRequiredInString = typeof label === 'string' && label.endsWith('*');
  const labelText = isRequiredInString ? label.slice(0, -1).trim() : label;
  const isRequired = required || isRequiredInString;

  return (
    <label htmlFor={fieldId} className="block text-[13px] font-medium text-foreground mb-1.5">
      {labelText}
      {isRequired && (
        <span className="text-destructive ml-1 font-medium" aria-hidden="true">
          *
        </span>
      )}
    </label>
  );
}

export const Textarea = forwardRef(function Textarea(
  { className, id: providedId, label, error, helperText, required, rows = 3, ...props },
  ref
) {
  const generatedId = useId();
  const fieldId = providedId || generatedId;
  const feedbackId = `${fieldId}-feedback`;

  return (
    <div className="w-full">
      {renderFieldLabel(fieldId, label, required)}
      <textarea
        ref={ref}
        id={fieldId}
        rows={rows}
        required={required}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={error || helperText ? feedbackId : undefined}
        className={cn(
          'flex w-full rounded-[5px] border border-input bg-surface px-3 py-2 text-[13px] text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/20 transition-colors duration-150 disabled:cursor-not-allowed disabled:bg-muted',
          error && 'border-destructive focus-visible:border-destructive focus-visible:ring-destructive/20',
          className
        )}
        {...props}
      />
      <FieldFeedback id={feedbackId} error={error} helperText={helperText} />
    </div>
  );
});

export const Select = forwardRef(function Select(
  {
    className,
    containerClassName,
    id: providedId,
    label,
    error,
    helperText,
    required,
    options = [],
    placeholder,
    children,
    ...props
  },
  ref
) {
  const generatedId = useId();
  const fieldId = providedId || generatedId;
  const feedbackId = `${fieldId}-feedback`;

  return (
    <div className={cn('w-full', containerClassName)}>
      {renderFieldLabel(fieldId, label, required)}
      <select
        ref={ref}
        id={fieldId}
        required={required}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={error || helperText ? feedbackId : undefined}
        className={cn(
          'flex h-9 w-full rounded-[5px] border border-input bg-surface px-3 py-1.5 text-[13px] text-foreground focus-visible:outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/20 transition-colors duration-150 disabled:cursor-not-allowed disabled:bg-muted',
          error && 'border-destructive focus-visible:border-destructive focus-visible:ring-destructive/20',
          className
        )}
        {...props}
      >
        {placeholder && <option value="">{placeholder}</option>}
        {options.length > 0
          ? options.map((opt) => (
              <option key={opt.value} value={opt.value} disabled={opt.disabled}>
                {opt.label}
              </option>
            ))
          : children}
      </select>
      <FieldFeedback id={feedbackId} error={error} helperText={helperText} />
    </div>
  );
});

export const Checkbox = forwardRef(function Checkbox(
  { id: providedId, label, description, error, className, ...props },
  ref
) {
  const generatedId = useId();
  const fieldId = providedId || generatedId;
  const feedbackId = `${fieldId}-feedback`;

  return (
    <div className={cn('space-y-1', className)}>
      <div className="flex items-start gap-2.5">
        <input
          ref={ref}
          id={fieldId}
          type="checkbox"
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={error ? feedbackId : undefined}
          className="mt-0.5 h-4 w-4 rounded-[4px] border-input text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring accent-[var(--iq-primary)] cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
          {...props}
        />
        {(label || description) && (
          <div className="text-[13px] leading-snug">
            {label && (
              <label htmlFor={fieldId} className="font-medium text-foreground cursor-pointer">
                {label}
              </label>
            )}
            {description && <p className="text-xs text-muted-foreground mt-0.5">{description}</p>}
          </div>
        )}
      </div>
      {error && <FieldFeedback id={feedbackId} error={error} />}
    </div>
  );
});

export function Switch({
  checked = false,
  onCheckedChange,
  label,
  description,
  error,
  id: providedId,
  disabled = false,
  className,
}) {
  const generatedId = useId();
  const fieldId = providedId || generatedId;
  const feedbackId = `${fieldId}-feedback`;

  return (
    <div className={cn('space-y-1', className)}>
      <div className="inline-flex items-center gap-2.5">
        <button
          id={fieldId}
          type="button"
          role="switch"
          aria-checked={checked}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={error ? feedbackId : undefined}
          disabled={disabled}
          onClick={() => onCheckedChange?.(!checked)}
          className={cn(
            'relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50',
            checked ? 'bg-primary' : 'bg-input'
          )}
        >
          <span
            className={cn(
              'pointer-events-none block h-4 w-4 rounded-full bg-surface shadow-sm transition-transform duration-150',
              checked ? 'translate-x-4' : 'translate-x-0'
            )}
          />
        </button>
        {(label || description) && (
          <div className="text-[13px]">
            {label && (
              <label htmlFor={fieldId} className="font-medium text-foreground cursor-pointer select-none">
                {label}
              </label>
            )}
            {description && <p className="text-xs text-muted-foreground">{description}</p>}
          </div>
        )}
      </div>
      {error && <FieldFeedback id={feedbackId} error={error} />}
    </div>
  );
}
