import React, { useState, useEffect } from 'react';
import { AlertCircle, ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/utils/cn';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';

const STATUS_STYLE_MAP = {
  active: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  healthy: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  success: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  verified: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  suspended: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30',
  warning: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30',
  degraded: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30',
  pending: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30',
  medium: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30',
  configured_unverified: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30',
  revoked: 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/30',
  critical: 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/30',
  high: 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/30',
  unavailable: 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/30',
  failure: 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/30',
  denied: 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/30',
  archived: 'bg-muted text-muted-foreground border-border',
  expired: 'bg-muted text-muted-foreground border-border',
  unconfigured: 'bg-muted text-muted-foreground border-border',
  test_transport: 'bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/30',
  info: 'bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/30',
};

const ACTION_LABELS = {
  COMPANY_SUSPENDED: 'Company Suspended',
  COMPANY_REACTIVATED: 'Company Reactivated',
  USER_SUSPENDED: 'User Suspended',
  USER_REACTIVATED: 'User Reactivated',
  USER_SESSIONS_REVOKED: 'User Sessions Revoked',
  SESSION_REVOKED: 'Session Revoked',
  SESSIONS_BULK_REVOKED: 'Bulk Sessions Revoked',
  PLATFORM_SETTINGS_UPDATED: 'Platform Settings Updated',
  PLATFORM_PROFILE_UPDATED: 'Owner Profile Updated',
  SUPER_ADMIN_PROVISIONED: 'Super Admin Provisioned',
  MFA_ENROLLMENT_STARTED: 'MFA Enrollment Started',
  MFA_ENABLED: 'MFA Enabled',
  MFA_VERIFICATION_SUCCESS: 'MFA Verification Succeeded',
  MFA_VERIFICATION_FAILED: 'MFA Verification Failed',
  MFA_RECOVERY_USED: 'MFA Recovery Code Used',
  MFA_RECOVERY_REGENERATED: 'MFA Recovery Codes Regenerated',
  LOGIN_FAILED: 'Login Failed',
  ACCOUNT_LOCKED: 'Account Locked',
  PLATFORM_ACCESS_DENIED: 'Platform Access Denied',
  UNAUTHORIZED_COMPANY_ACCESS_ATTEMPT: 'Unauthorized Company Access Attempt',
  PERMISSION_DENIED: 'Permission Denied',
  REFRESH_TOKEN_REUSE_DETECTED: 'Refresh Token Replay Detected',
  PASSWORD_CHANGED: 'Password Changed',
};

export function formatPlatformActionLabel(action) {
  const key = String(action || '').trim();
  if (!key) return 'Unknown Event';
  if (ACTION_LABELS[key]) return ACTION_LABELS[key];
  return key
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function PlatformStatusBadge({ status, label }) {
  const key = String(status || '').toLowerCase();
  const display =
    label ||
    key
      .replace(/_/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase()) ||
    'Unknown';
  return (
    <span
      className={cn(
        'inline-flex items-center px-2 py-0.5 rounded-[5px] border text-[11px] font-medium whitespace-nowrap',
        STATUS_STYLE_MAP[key] || 'bg-muted text-muted-foreground border-border'
      )}
    >
      {display}
    </span>
  );
}

export function PlatformMetricCard({ title, value, subtitle, icon: Icon }) {
  return (
    <Card className="border-border bg-surface shadow-[var(--iq-shadow-xs)]">
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted-foreground leading-snug">{title}</p>
            <p className="text-2xl font-semibold text-foreground tracking-tight mt-1 tabular-nums">
              {value ?? '—'}
            </p>
            {subtitle && (
              <p className="text-[11px] text-muted-foreground mt-1 leading-snug">{subtitle}</p>
            )}
          </div>
          {Icon && (
            <div className="h-8 w-8 rounded-[6px] bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <Icon className="h-4 w-4" aria-hidden="true" />
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

export function PlatformPagination({ pagination, onPageChange }) {
  if (!pagination || pagination.totalPages <= 1) return null;
  return (
    <div className="flex items-center justify-between gap-3 pt-3 border-t border-border text-xs text-muted-foreground">
      <span>
        Page <strong className="text-foreground">{pagination.page}</strong> of{' '}
        <strong className="text-foreground">{pagination.totalPages}</strong> ({pagination.total} total)
      </span>
      <div className="flex items-center gap-1.5">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!pagination.hasPrevPage}
          onClick={() => onPageChange(pagination.page - 1)}
        >
          <ChevronLeft className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
          Prev
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!pagination.hasNextPage}
          onClick={() => onPageChange(pagination.page + 1)}
        >
          Next
          <ChevronRight className="h-3.5 w-3.5 ml-1" aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}

export function AdministrativeConfirmationDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  variant = 'warning',
  requireReason = false,
  reasonLabel = 'Administrative Reason',
  reasonPlaceholder = 'Provide an audit reason...',
  showReasonCategory = false,
  showInternalNote = false,
  loading = false,
  error = null,
  onConfirm,
  onClose,
}) {
  const [reason, setReason] = useState('');
  const [reasonCategory, setReasonCategory] = useState('administrative_restriction');
  const [internalNote, setInternalNote] = useState('');

  useEffect(() => {
    if (!open) {
      setReason('');
      setReasonCategory('administrative_restriction');
      setInternalNote('');
    }
  }, [open]);

  if (!open) return null;

  const canSubmit = !loading && (!requireReason || reason.trim().length >= 3);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="platform-confirm-title"
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
    >
      <Card className="w-full max-w-md border-border bg-surface shadow-lg">
        <CardHeader className="space-y-1">
          <CardTitle id="platform-confirm-title" className="text-base font-semibold text-foreground">
            {title}
          </CardTitle>
          <CardDescription className="text-xs text-muted-foreground leading-relaxed">
            {description}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (canSubmit) {
                onConfirm(
                  reason.trim(),
                  showReasonCategory || showInternalNote
                    ? { reasonCategory, internalNote: internalNote.trim() }
                    : undefined
                );
              }
            }}
            className="space-y-3.5"
          >
            {error && (
              <div
                role="alert"
                className="p-2.5 rounded bg-[var(--iq-destructive-bg)] border border-[var(--iq-destructive-border)] text-[var(--iq-destructive)] text-xs flex items-center gap-2"
              >
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}
            {showReasonCategory && (
              <div className="space-y-1.5">
                <label htmlFor="admin-reason-category" className="text-xs font-medium text-foreground">
                  Suspension Category
                </label>
                <select
                  id="admin-reason-category"
                  value={reasonCategory}
                  onChange={(e) => setReasonCategory(e.target.value)}
                  className="w-full h-9 px-3 rounded-[6px] border border-border bg-background text-sm text-foreground"
                >
                  <option value="administrative_restriction">Administrative restriction</option>
                  <option value="security_investigation">Security investigation</option>
                  <option value="policy_violation">Policy violation</option>
                  <option value="suspicious_activity">Suspicious account activity</option>
                  <option value="company_requested">Company-requested temporary suspension</option>
                  <option value="other">Other</option>
                </select>
              </div>
            )}
            <div className="space-y-1.5">
              <label htmlFor="admin-action-reason" className="text-xs font-medium text-foreground">
                {reasonLabel} {requireReason ? '(Required)' : '(Optional)'}
              </label>
              <Input
                id="admin-action-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={reasonPlaceholder}
                maxLength={300}
                required={requireReason}
              />
            </div>
            {showInternalNote && (
              <div className="space-y-1.5">
                <label htmlFor="admin-internal-note" className="text-xs font-medium text-foreground">
                  Internal Platform Note (Optional — not shown to company users)
                </label>
                <Input
                  id="admin-internal-note"
                  value={internalNote}
                  onChange={(e) => setInternalNote(e.target.value)}
                  placeholder="Internal investigation or review context..."
                  maxLength={500}
                />
              </div>
            )}
            <div className="flex justify-end gap-2 pt-1">
              <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={loading}>
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={!canSubmit}
                variant={variant === 'destructive' ? 'destructive' : 'primary'}
                className={
                  variant === 'warning'
                    ? 'bg-amber-600 hover:bg-amber-700 text-white border-amber-700'
                    : undefined
                }
              >
                {loading ? 'Processing...' : confirmLabel}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
