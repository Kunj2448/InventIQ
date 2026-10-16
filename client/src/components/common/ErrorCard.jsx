import React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/Button';

/**
 * ErrorCard Component
 * Structured error card for handling API failures, unexpected exceptions, or missing data.
 */
export function ErrorCard({
  title = 'Something went wrong',
  message = 'An error occurred while loading data. Please try again.',
  onRetry,
}) {
  return (
    <div className="p-6 bg-red-50/50 border border-red-200/80 rounded-2xl flex flex-col md:flex-row items-center justify-between gap-4 text-red-900 my-4">
      <div className="flex items-center space-x-3">
        <div className="p-3 bg-red-100 rounded-xl text-red-600 shrink-0">
          <AlertCircle className="h-6 w-6" />
        </div>
        <div>
          <h4 className="text-sm font-bold text-red-900">{title}</h4>
          <p className="text-xs text-red-600 mt-0.5">{message}</p>
        </div>
      </div>

      {onRetry && (
        <Button
          onClick={onRetry}
          variant="secondary"
          className="bg-white border-red-200 text-red-700 hover:bg-red-50 text-xs shrink-0"
        >
          <RefreshCw className="mr-2 h-3.5 w-3.5" />
          <span>Try Again</span>
        </Button>
      )}
    </div>
  );
}
