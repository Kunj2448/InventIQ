import React from 'react';
import { PackageOpen } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { cn } from '@/utils/cn';

export function EmptyState({
  icon: Icon = PackageOpen,
  title = 'No records found',
  description = 'There are currently no items available to display.',
  actionLabel,
  onAction,
  action,
  framed = true,
  className,
  children,
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center text-center p-8 lg:p-10',
        framed && 'border border-dashed border-border rounded-[8px] bg-muted/30 my-3',
        className
      )}
    >
      <div className="flex h-10 w-10 items-center justify-center rounded-[6px] bg-muted text-muted-foreground mb-3">
        <Icon className="h-5 w-5" aria-hidden="true" />
      </div>

      <h3 className="text-sm font-semibold text-foreground">{title}</h3>
      <p className="mt-1 text-xs text-muted-foreground max-w-sm leading-relaxed">{description}</p>

      {action ? (
        <div className="mt-4">{action}</div>
      ) : (
        actionLabel &&
        onAction && (
          <div className="mt-4">
            <Button onClick={onAction} variant="primary" size="sm">
              {actionLabel}
            </Button>
          </div>
        )
      )}

      {children}
    </div>
  );
}
