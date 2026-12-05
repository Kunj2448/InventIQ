import React from 'react';
import { Breadcrumb } from './Breadcrumb';

/**
 * PageHeader Component
 * Consistent enterprise SaaS page header using Phase 6 typography and spacing tokens.
 */
export function PageHeader({
  title,
  description,
  eyebrow,
  breadcrumbs,
  status,
  action,
  secondaryAction,
  tabs,
  children,
}) {
  return (
    <div className="mb-6 border-b border-border pb-5">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="min-w-0">
          {Array.isArray(breadcrumbs) && <Breadcrumb items={breadcrumbs} />}
          {eyebrow && (
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1">
              {eyebrow}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-foreground leading-tight">
              {title}
            </h1>
            {status && <div className="shrink-0">{status}</div>}
          </div>
          {description && (
            <p className="mt-1 text-sm text-muted-foreground max-w-3xl">{description}</p>
          )}
        </div>

        {(action || secondaryAction || children) && (
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {secondaryAction}
            {action}
            {children}
          </div>
        )}
      </div>

      {tabs && <div className="mt-4">{tabs}</div>}
    </div>
  );
}
