import React, { useId } from 'react';
import { cn } from '@/utils/cn';

export function RadioGroup({
  label,
  options = [],
  value,
  onChange,
  orientation = 'horizontal',
  className,
}) {
  const groupName = useId();

  return (
    <fieldset className={cn('w-full', className)}>
      {label && <legend className="text-[13px] font-medium text-foreground mb-2">{label}</legend>}
      <div
        className={cn(
          'grid gap-2',
          orientation === 'horizontal' ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-1'
        )}
      >
        {options.map((opt) => {
          const checked = value === opt.value;
          const id = `${groupName}-${opt.value}`;
          return (
            <label
              key={opt.value}
              htmlFor={id}
              className={cn(
                'flex items-center gap-2 rounded-[5px] border px-3 py-2 text-[13px] cursor-pointer transition-colors',
                checked
                  ? 'border-primary bg-accent text-accent-foreground font-medium'
                  : 'border-border bg-surface text-foreground hover:bg-surface-hover'
              )}
            >
              <input
                id={id}
                type="radio"
                name={groupName}
                value={opt.value}
                checked={checked}
                onChange={() => onChange?.(opt.value)}
                className="h-3.5 w-3.5 accent-[var(--iq-primary)]"
              />
              <span className="truncate">{opt.label}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
