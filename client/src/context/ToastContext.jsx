import React, { createContext, useContext, useState, useCallback, useRef, useEffect, useMemo } from 'react';
import { CheckCircle2, AlertTriangle, AlertCircle, Info, X } from 'lucide-react';
import { cn } from '@/utils/cn';

const ToastContext = createContext();

const VARIANT_STYLES = {
  success: {
    icon: CheckCircle2,
    classes: 'bg-surface border-[var(--iq-success-border)] text-foreground',
    iconClass: 'text-[var(--iq-success)]',
  },
  warning: {
    icon: AlertTriangle,
    classes: 'bg-surface border-[var(--iq-warning-border)] text-foreground',
    iconClass: 'text-[var(--iq-warning)]',
  },
  error: {
    icon: AlertCircle,
    classes: 'bg-surface border-[var(--iq-destructive-border)] text-foreground',
    iconClass: 'text-[var(--iq-destructive)]',
  },
  info: {
    icon: Info,
    classes: 'bg-surface border-[var(--iq-info-border)] text-foreground',
    iconClass: 'text-[var(--iq-info)]',
  },
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const timersRef = useRef(new Map());

  const dismiss = useCallback((id) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback(
    ({ variant = 'info', title, message, duration = 4000 }) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => {
        // Prevent exact duplicate active toast messages
        const filtered = prev.filter((t) => t.message !== message || t.variant !== variant);
        return [...filtered.slice(-3), { id, variant, title, message }];
      });

      if (duration > 0) {
        const timer = setTimeout(() => dismiss(id), duration);
        timersRef.current.set(id, timer);
      }
      return id;
    },
    [dismiss]
  );

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((t) => clearTimeout(t));
      timers.clear();
    };
  }, []);

  const showToast = useCallback(
    (arg1, arg2, arg3) => {
      if (arg1 && typeof arg1 === 'object') {
        return toast(arg1);
      }
      return toast({
        variant: arg1 || 'info',
        title: arg3 || undefined,
        message: arg2 || '',
      });
    },
    [toast]
  );

  const value = useMemo(
    () => ({ toast, showToast, dismiss, toasts }),
    [toast, showToast, dismiss, toasts]
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        role="region"
        aria-live="polite"
        aria-label="Notifications"
        className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 w-full max-w-sm px-4 sm:px-0 pointer-events-none"
      >
        {toasts.map((t) => {
          const cfg = VARIANT_STYLES[t.variant] || VARIANT_STYLES.info;
          const Icon = cfg.icon;
          return (
            <div
              key={t.id}
              role="status"
              className={cn(
                'pointer-events-auto flex items-start gap-3 p-3.5 rounded-lg border shadow-[var(--iq-shadow-md)] animate-fadeIn',
                cfg.classes
              )}
            >
              <Icon className={cn('h-4 w-4 mt-0.5 shrink-0', cfg.iconClass)} aria-hidden="true" />
              <div className="flex-1 min-w-0 text-xs">
                {t.title && <p className="font-semibold text-foreground">{t.title}</p>}
                {t.message && <p className="text-muted-foreground mt-0.5">{t.message}</p>}
              </div>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => dismiss(t.id)}
                className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-surface-hover cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return ctx;
}

