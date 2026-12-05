import React, { useEffect, useRef, useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { cn } from '@/utils/cn';
import { useFocusTrap } from '@/hooks/useFocusTrap';

function Portal({ children }) {
  if (typeof document === 'undefined') return children;
  return createPortal(children, document.body);
}

export function Dialog({
  isOpen,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
  closeOnBackdrop = true,
  className,
}) {
  const titleId = useId();
  const descId = useId();
  const panelRef = useRef(null);

  useFocusTrap(isOpen, panelRef, onClose);

  if (!isOpen) return null;

  const sizeMap = {
    sm: 'max-w-md',
    md: 'max-w-lg',
    lg: 'max-w-2xl',
    xl: 'max-w-4xl',
  };

  return (
    <Portal>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 animate-fadeIn"
        onMouseDown={(e) => {
          if (closeOnBackdrop && e.target === e.currentTarget) {
            onClose?.();
          }
        }}
      >
        <div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={title ? titleId : undefined}
          aria-describedby={description ? descId : undefined}
          tabIndex={-1}
          className={cn(
            'relative w-full bg-surface text-foreground rounded-[10px] border border-border shadow-[var(--iq-shadow-lg)] p-5 sm:p-6 max-h-[90vh] flex flex-col overflow-hidden focus:outline-none',
            sizeMap[size] || sizeMap.md,
            className
          )}
        >
          {(title || onClose) && (
            <div className="flex items-start justify-between gap-4 pb-3.5 border-b border-border shrink-0">
              <div>
                {title && (
                  <h2 id={titleId} className="text-base font-semibold text-foreground leading-snug">
                    {title}
                  </h2>
                )}
                {description && (
                  <p id={descId} className="mt-1 text-xs text-muted-foreground">
                    {description}
                  </p>
                )}
              </div>
              {onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close dialog"
                  className="p-1.5 rounded-[5px] text-muted-foreground hover:text-foreground hover:bg-surface-hover transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
          )}

          <div className="py-4 overflow-y-auto flex-1 min-h-0">{children}</div>

          {footer && (
            <div className="pt-3.5 border-t border-border flex items-center justify-end gap-2.5 shrink-0">
              {footer}
            </div>
          )}
        </div>
      </div>
    </Portal>
  );
}

export function Drawer({
  isOpen,
  onClose,
  title,
  description,
  children,
  footer,
  side = 'right',
  size = 'md',
  className,
}) {
  const titleId = useId();
  const descId = useId();
  const panelRef = useRef(null);

  useFocusTrap(isOpen, panelRef, onClose);

  if (!isOpen) return null;

  const sizeMap = {
    sm: 'max-w-sm',
    md: 'max-w-md',
    lg: 'max-w-xl',
    xl: 'max-w-2xl',
  };

  return (
    <Portal>
      <div
        className="fixed inset-0 z-50 flex bg-black/40 animate-fadeIn"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) {
            onClose?.();
          }
        }}
      >
        <div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={title ? titleId : undefined}
          aria-describedby={description ? descId : undefined}
          tabIndex={-1}
          className={cn(
            'relative h-full w-full bg-surface text-foreground border-border shadow-[var(--iq-shadow-lg)] flex flex-col focus:outline-none',
            side === 'right' ? 'ml-auto border-l' : 'mr-auto border-r',
            sizeMap[size] || sizeMap.md,
            className
          )}
        >
          {(title || onClose) && (
            <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-border shrink-0">
              <div>
                {title && (
                  <h2 id={titleId} className="text-base font-semibold text-foreground">
                    {title}
                  </h2>
                )}
                {description && (
                  <p id={descId} className="mt-0.5 text-xs text-muted-foreground">
                    {description}
                  </p>
                )}
              </div>
              {onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close panel"
                  className="p-1.5 rounded-[5px] text-muted-foreground hover:text-foreground hover:bg-surface-hover transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
          )}
          <div className="flex-1 overflow-y-auto p-5">{children}</div>
          {footer && (
            <div className="px-5 py-3.5 border-t border-border bg-muted/25 flex items-center justify-end gap-2.5 shrink-0">
              {footer}
            </div>
          )}
        </div>
      </div>
    </Portal>
  );
}

export function DropdownMenu({ trigger, items = [], align = 'right', className }) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);
  const menuRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const triggerEl = containerRef.current?.querySelector('button, [role="button"]');
    const rafId = requestAnimationFrame(() => {
      const firstItem = menuRef.current?.querySelector('[role="menuitem"]:not([disabled])');
      firstItem?.focus();
    });
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleKey = (e) => {
      if (e.key === 'Escape') {
        setOpen(false);
        requestAnimationFrame(() => triggerEl?.focus());
        return;
      }
      if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && menuRef.current) {
        e.preventDefault();
        const menuItems = Array.from(menuRef.current.querySelectorAll('[role="menuitem"]:not([disabled])'));
        if (menuItems.length === 0) return;
        const idx = menuItems.indexOf(document.activeElement);
        const nextIdx =
          e.key === 'ArrowDown'
            ? (idx + 1) % menuItems.length
            : (idx - 1 + menuItems.length) % menuItems.length;
        menuItems[nextIdx].focus();
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      cancelAnimationFrame(rafId);
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const handleTrigger = () => setOpen((prev) => !prev);

  return (
    <div ref={containerRef} className={cn('relative inline-block', className)}>
      {React.isValidElement(trigger) ? (
        React.cloneElement(trigger, {
          onClick: (e) => {
            trigger.props?.onClick?.(e);
            handleTrigger();
          },
          'aria-expanded': open,
          'aria-haspopup': 'menu',
        })
      ) : (
        <button type="button" onClick={handleTrigger} aria-expanded={open} aria-haspopup="menu">
          {trigger}
        </button>
      )}
      {open && (
        <div
          ref={menuRef}
          role="menu"
          className={cn(
            'absolute z-50 mt-1.5 min-w-[180px] rounded-[6px] border border-border bg-surface-elevated p-1 shadow-[var(--iq-shadow-md)] animate-fadeIn',
            align === 'right' ? 'right-0' : 'left-0'
          )}
        >
          {items.map((item, idx) =>
            item.divider ? (
              <div key={`div-${idx}`} className="my-1 border-t border-border" />
            ) : (
              <button
                key={item.label || idx}
                type="button"
                role="menuitem"
                disabled={item.disabled}
                onClick={() => {
                  setOpen(false);
                  item.onClick?.();
                }}
                className={cn(
                  'w-full flex items-center gap-2.5 px-2.5 py-1.5 text-[13px] rounded-[4px] text-left transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:bg-surface-hover',
                  item.destructive || item.danger
                    ? 'text-destructive hover:bg-[var(--iq-destructive-bg)]'
                    : 'text-foreground hover:bg-surface-hover'
                )}
              >
                {item.icon && <item.icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                <span className="flex-1 truncate">{item.label}</span>
              </button>
            )
          )}
        </div>
      )}
    </div>
  );
}

export function Tooltip({ content, children, side = 'top', className }) {
  const [visible, setVisible] = useState(false);

  if (!content) return children;

  const sideClasses = {
    top: 'bottom-full left-1/2 -translate-x-1/2 mb-1.5',
    bottom: 'top-full left-1/2 -translate-x-1/2 mt-1.5',
    left: 'right-full top-1/2 -translate-y-1/2 mr-1.5',
    right: 'left-full top-1/2 -translate-y-1/2 ml-1.5',
  };

  return (
    <span
      className={cn('relative inline-flex', className)}
      onMouseEnter={() => setVisible(true)}
      onMouseLeave={() => setVisible(false)}
      onFocus={() => setVisible(true)}
      onBlur={() => setVisible(false)}
    >
      {children}
      {visible && (
        <span
          role="tooltip"
          className={cn(
            'absolute z-50 px-2 py-1 text-[11px] font-medium rounded-[4px] bg-foreground text-background shadow-[var(--iq-shadow-sm)] whitespace-nowrap pointer-events-none animate-fadeIn',
            sideClasses[side] || sideClasses.top
          )}
        >
          {content}
        </span>
      )}
    </span>
  );
}
