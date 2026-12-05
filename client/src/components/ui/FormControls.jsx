import React, { useId } from 'react';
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

export function Textarea({
  className,
  id: providedId,
  label,
  error,
  helperText,
  required,
  rows = 3,
  ...props
}) {
  const generatedId = useId();
  const fieldId = providedId || generatedId;
  const feedbackId = `${fieldId}-feedback`;

  return (
    <div className="w-full">
      {label && (
        <label htmlFor={fieldId} className="block text-sm font-medium text-foreground mb-1.5">
          {label}
          {required && (
            <span className="text-destructive ml-1 font-medium" aria-hidden="true">
              *
            </span>
          )}
        </label>
      )}
      <textarea
        id={fieldId}
        rows={rows}
        required={required}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={error || helperText ? feedbackId : undefined}
        className={cn(
          'flex w-full rounded-md border border-input bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/20 transition-colors duration-150 disabled:cursor-not-allowed disabled:bg-muted',
          error && 'border-destructive focus-visible:border-destructive focus-visible:ring-destructive/20',
          className
        )}
        {...props}
      />
      <FieldFeedback id={feedbackId} error={error} helperText={helperText} />
    </div>
  );
}

export function Select({
  className,
  id: providedId,
  label,
  error,
  helperText,
  required,
  options = [],
  placeholder,
  children,
  ...props
}) {
  const generatedId = useId();
  const fieldId = providedId || generatedId;
  const feedbackId = `${fieldId}-feedback`;

  return (
    <div className="w-full">
      {label && (
        <label htmlFor={fieldId} className="block text-sm font-medium text-foreground mb-1.5">
          {label}
          {required && (
            <span className="text-destructive ml-1 font-medium" aria-hidden="true">
              *
            </span>
          )}
        </label>
      )}
      <select
        id={fieldId}
        required={required}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={error || helperText ? feedbackId : undefined}
        className={cn(
          'flex h-10 w-full rounded-md border border-input bg-surface px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/20 transition-colors duration-150 disabled:cursor-not-allowed disabled:bg-muted',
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
}

export function Checkbox({ id: providedId, label, description, className, ...props }) {
  const generatedId = useId();
  const fieldId = providedId || generatedId;

  return (
    <div className={cn('flex items-start gap-2.5', className)}>
      <input
        id={fieldId}
        type="checkbox"
        className="mt-0.5 h-4 w-4 rounded border-input text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring accent-[var(--iq-primary)] cursor-pointer"
        {...props}
      />
      {(label || description) && (
        <div className="text-sm leading-snug">
          {label && (
            <label htmlFor={fieldId} className="font-medium text-foreground cursor-pointer">
              {label}
            </label>
          )}
          {description && <p className="text-xs text-muted-foreground mt-0.5">{description}</p>}
        </div>
      )}
    </div>
  );
}

export function Switch({ checked = false, onCheckedChange, label, id: providedId, disabled = false }) {
  const generatedId = useId();
  const fieldId = providedId || generatedId;

  return (
    <div className="inline-flex items-center gap-2.5">
      <button
        id={fieldId}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onCheckedChange?.(!checked)}
        className={cn(
          'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border border-transparent transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:opacity-50 cursor-pointer',
          checked ? 'bg-primary' : 'bg-input'
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            'inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform duration-150',
            checked ? 'translate-x-6' : 'translate-x-1'
          )}
        />
      </button>
      {label && (
        <label htmlFor={fieldId} className="text-sm font-medium text-foreground cursor-pointer">
          {label}
        </label>
      )}
    </div>
  );
}

