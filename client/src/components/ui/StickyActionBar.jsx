import React from 'react';
import { cn } from '@/utils/cn';
import { Button } from './Button';

const STATUS_CONFIG = {
  ready: { dot: 'bg-muted-foreground/60', text: 'Ready to create', textCls: 'text-muted-foreground' },
  clean: { dot: 'bg-muted-foreground/60', text: 'No unsaved changes', textCls: 'text-muted-foreground' },
  dirty: { dot: 'bg-[var(--iq-warning)]', text: 'Unsaved changes', textCls: 'text-foreground' },
  saving: { dot: 'bg-[var(--iq-info)]', text: 'Saving...', textCls: 'text-muted-foreground' },
  saved: { dot: 'bg-[var(--iq-success)]', text: 'Saved successfully', textCls: 'text-[var(--iq-success)]' },
  error: { dot: 'bg-[var(--iq-destructive)]', text: 'Save failed', textCls: 'text-[var(--iq-destructive)]' },
};

export function StickyActionBar({
  status,
  isDirty = false,
  dirtyText = 'Unsaved changes',
  cleanText,
  statusText,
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
  const resolvedStatus = status || (isSaving ? 'saving' : isDirty ? 'dirty' : 'clean');
  const cfg = STATUS_CONFIG[resolvedStatus] || STATUS_CONFIG.clean;
  const label =
    statusText ||
    (resolvedStatus === 'dirty' ? dirtyText : resolvedStatus === 'clean' && cleanText ? cleanText : cfg.text);

  return (
    <div
      className={cn(
        'sticky bottom-0 z-20 mt-6 -mx-4 sm:-mx-6 lg:-mx-8 px-4 sm:px-6 lg:px-8 py-3 bg-surface/95 border-t border-border flex flex-wrap items-center justify-between gap-3 shadow-[0_-2px_10px_rgba(0,0,0,0.04)]',
        className
      )}
    >
      <div className="flex items-center gap-2 text-xs" role="status" aria-live="polite">
        <span aria-hidden="true" className={cn('h-2 w-2 rounded-full', cfg.dot)} />
        <span className={cn('font-medium', cfg.textCls)}>{label}</span>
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
          disabled={disabled || isSaving}
        >
          {saveLabel}
        </Button>
      </div>
    </div>
  );
}
