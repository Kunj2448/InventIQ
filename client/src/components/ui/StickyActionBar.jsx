import React from 'react';
import { cn } from '@/utils/cn';
import { Button } from './Button';

export function StickyActionBar({
  isDirty = false,
  dirtyText = 'Unsaved changes',
  cleanText = 'All changes saved',
  onCancel,
  cancelLabel = 'Cancel',
  onSave,
  saveLabel = 'Save Changes',
  saveType = 'submit',
  isSaving = false,
  disabled = false,
  extraActions,
  className,
}) {
  return (
    <div
      className={cn(
        'sticky bottom-0 z-20 mt-6 -mx-4 sm:-mx-6 lg:-mx-8 px-4 sm:px-6 lg:px-8 py-3 bg-surface/95 border-t border-border flex flex-wrap items-center justify-between gap-3 shadow-[0_-2px_10px_rgba(0,0,0,0.04)]',
        className
      )}
    >
      <div className="flex items-center gap-2 text-xs">
        <span
          aria-hidden="true"
          className={cn(
            'h-2 w-2 rounded-full',
            isDirty ? 'bg-[var(--iq-warning)]' : 'bg-[var(--iq-success)]'
          )}
        />
        <span className={cn('font-medium', isDirty ? 'text-foreground' : 'text-muted-foreground')}>
          {isDirty ? dirtyText : cleanText}
        </span>
      </div>

      <div className="flex items-center gap-2.5 ml-auto">
        {extraActions}
        {onCancel && (
          <Button type="button" variant="outline" size="md" onClick={onCancel} disabled={isSaving}>
            {cancelLabel}
          </Button>
        )}
        <Button
          type={saveType}
          variant="primary"
          size="md"
          onClick={saveType === 'button' ? onSave : undefined}
          isLoading={isSaving}
          disabled={disabled}
        >
          {saveLabel}
        </Button>
      </div>
    </div>
  );
}
