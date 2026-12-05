import React, { useState, useRef, useEffect } from 'react';
import { SlidersHorizontal, ChevronDown } from 'lucide-react';
import { cn } from '@/utils/cn';

export function FilterPopover({
  label = 'Filters',
  activeCount = 0,
  children,
  onReset,
  align = 'right',
  className,
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  return (
    <div ref={containerRef} className={cn('relative inline-block', className)}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={cn(
          'inline-flex items-center gap-1.5 h-9 px-3 rounded-[5px] border text-[13px] font-medium transition-colors cursor-pointer whitespace-nowrap',
          activeCount > 0
            ? 'border-primary/40 bg-accent text-accent-foreground'
            : 'border-border bg-surface text-foreground hover:bg-surface-hover'
        )}
      >
        <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{label}</span>
        {activeCount > 0 && (
          <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-primary text-primary-foreground text-[10.5px] font-semibold tabular-nums">
            {activeCount}
          </span>
        )}
        <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
      </button>

      {open && (
        <div
          className={cn(
            'absolute z-40 mt-1.5 w-72 sm:w-80 rounded-[8px] border border-border bg-surface-elevated p-4 shadow-[var(--iq-shadow-md)] animate-fadeIn',
            align === 'right' ? 'right-0' : 'left-0'
          )}
        >
          <div className="flex items-center justify-between pb-2.5 mb-3 border-b border-border">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {label}
            </span>
            {onReset && activeCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  onReset();
                }}
                className="text-xs font-medium text-primary hover:underline cursor-pointer"
              >
                Reset
              </button>
            )}
          </div>
          <div className="space-y-3">{children}</div>
        </div>
      )}
    </div>
  );
}
