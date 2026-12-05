import React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/Button';

export function ErrorCard({
  title = 'Something went wrong',
  message = 'An error occurred while loading data. Please try again.',
  onRetry,
}) {
  return (
    <div
      role="alert"
      className="p-5 bg-[var(--iq-destructive-bg)] border border-[var(--iq-destructive-border)] rounded-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4 my-4"
    >
      <div className="flex items-center gap-3">
        <div className="p-2.5 bg-surface rounded-lg text-destructive border border-[var(--iq-destructive-border)] shrink-0">
          <AlertCircle className="h-5 w-5" aria-hidden="true" />
        </div>
        <div>
          <h4 className="text-sm font-semibold text-foreground">{title}</h4>
          <p className="text-xs text-muted-foreground mt-0.5">{message}</p>
        </div>
      </div>

      {onRetry && (
        <Button onClick={onRetry} variant="outline" size="sm" className="shrink-0">
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Try Again</span>
        </Button>
      )}
    </div>
  );
}
