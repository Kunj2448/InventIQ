import React from 'react';
import { Breadcrumb } from './Breadcrumb';

/**
 * PageHeader Component
 * Standardized page header with breadcrumbs, title, description, and primary action buttons.
 */
export function PageHeader({ title, description, breadcrumbs, action, children }) {
  return (
    <div className="mb-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-200/80 pb-5">
      <div>
        <Breadcrumb items={breadcrumbs} />
        <h1 className="text-2xl lg:text-3xl font-bold tracking-tight text-slate-900">
          {title}
        </h1>
        {description && (
          <p className="mt-1 text-sm text-slate-500 max-w-3xl">
            {description}
          </p>
        )}
      </div>

      {(action || children) && (
        <div className="flex items-center space-x-3 shrink-0">
          {action}
          {children}
        </div>
      )}
    </div>
  );
}
