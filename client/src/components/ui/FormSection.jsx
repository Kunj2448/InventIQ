import React from 'react';
import { cn } from '@/utils/cn';

export function FormSection({
  title,
  description,
  children,
  layout = 'stacked',
  className,
}) {
  if (layout === 'split') {
    return (
      <section className={cn('grid grid-cols-1 lg:grid-cols-12 gap-5 py-6 border-b border-border last:border-b-0', className)}>
        <div className="lg:col-span-4 space-y-1">
          {title && <h3 className="text-sm font-semibold text-foreground">{title}</h3>}
          {description && <p className="text-xs text-muted-foreground leading-relaxed">{description}</p>}
        </div>
        <div className="lg:col-span-8 space-y-4">{children}</div>
      </section>
    );
  }

  return (
    <section className={cn('rounded-[8px] border border-border bg-surface', className)}>
      {(title || description) && (
        <div className="px-5 py-3.5 border-b border-border">
          {title && <h3 className="text-sm font-semibold text-foreground">{title}</h3>}
          {description && <p className="text-xs text-muted-foreground mt-0.5">{description}</p>}
        </div>
      )}
      <div className="p-5 space-y-4">{children}</div>
    </section>
  );
}

export function FormField({ label, description, children, className }) {
  return (
    <div className={cn('flex flex-col sm:flex-row sm:items-start justify-between gap-2 sm:gap-6', className)}>
      {(label || description) && (
        <div className="sm:w-5/12 space-y-0.5">
          {label && <div className="text-[13px] font-medium text-foreground">{label}</div>}
          {description && <p className="text-xs text-muted-foreground leading-relaxed">{description}</p>}
        </div>
      )}
      <div className="sm:w-7/12">{children}</div>
    </div>
  );
}
