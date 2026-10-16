import React from 'react';
import { PackageOpen } from 'lucide-react';
import { Button } from '@/components/ui/Button';

/**
 * EmptyState Component
 * Displays structured placeholder graphics, descriptions, and action triggers when lists or tables are empty.
 */
export function EmptyState({
  icon: Icon = PackageOpen,
  title = 'No records found',
  description = 'There are currently no items available to display.',
  actionLabel,
  onAction,
  children,
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center p-8 lg:p-12 border-2 border-dashed border-slate-200 rounded-2xl bg-slate-50/50 my-4">
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-50 text-blue-600 mb-4 shadow-inner">
        <Icon className="h-8 w-8" />
      </div>

      <h3 className="text-lg font-bold text-slate-800">{title}</h3>
      <p className="mt-1 text-sm text-slate-500 max-w-sm">{description}</p>

      {actionLabel && onAction && (
        <div className="mt-6">
          <Button onClick={onAction} variant="primary" size="md">
            {actionLabel}
          </Button>
        </div>
      )}

      {children}
    </div>
  );
}
