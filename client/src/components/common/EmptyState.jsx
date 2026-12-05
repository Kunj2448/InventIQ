import React from 'react';
import { PackageOpen } from 'lucide-react';
import { Button } from '@/components/ui/Button';

export function EmptyState({
  icon: Icon = PackageOpen,
  title = 'No records found',
  description = 'There are currently no items available to display.',
  actionLabel,
  onAction,
  children,
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center p-8 lg:p-10 border border-dashed border-border rounded-xl bg-muted/40 my-4">
      <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-accent text-accent-foreground mb-3">
        <Icon className="h-6 w-6" aria-hidden="true" />
      </div>

      <h3 className="text-base font-semibold text-foreground">{title}</h3>
      <p className="mt-1 text-xs sm:text-sm text-muted-foreground max-w-sm">{description}</p>

      {actionLabel && onAction && (
        <div className="mt-5">
          <Button onClick={onAction} variant="primary" size="md">
            {actionLabel}
          </Button>
        </div>
      )}

      {children}
    </div>
  );
}
