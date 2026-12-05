import React from 'react';
import { CheckCircle2, AlertTriangle, AlertCircle, Info } from 'lucide-react';
import { cn } from '@/utils/cn';

const ALERT_MAP = {
  success: {
    icon: CheckCircle2,
    container: 'bg-[var(--iq-success-bg)] border-[var(--iq-success-border)] text-[var(--iq-success)]',
  },
  warning: {
    icon: AlertTriangle,
    container: 'bg-[var(--iq-warning-bg)] border-[var(--iq-warning-border)] text-[var(--iq-warning)]',
  },
  error: {
    icon: AlertCircle,
    container: 'bg-[var(--iq-destructive-bg)] border-[var(--iq-destructive-border)] text-[var(--iq-destructive)]',
  },
  info: {
    icon: Info,
    container: 'bg-[var(--iq-info-bg)] border-[var(--iq-info-border)] text-[var(--iq-info)]',
  },
};

export function InlineAlert({ variant = 'info', title, children, className }) {
  const cfg = ALERT_MAP[variant] || ALERT_MAP.info;
  const Icon = cfg.icon;

  return (
    <div
      role={variant === 'error' ? 'alert' : 'status'}
      className={cn('flex items-start gap-2.5 p-3.5 rounded-lg border text-xs', cfg.container, className)}
    >
      <Icon className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
      <div className="flex-1 min-w-0">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={title ? 'mt-0.5' : ''}>{children}</div>}
      </div>
    </div>
  );
}

