import React, { useState, useEffect, useCallback } from 'react';
import { ShieldCheck, RefreshCw, LogOut, AlertCircle, Copy, Download } from 'lucide-react';
import authService from '@/services/authService';
import { useAuth } from '@/context/AuthContext';
import { formatAccessStateLabel } from '@/utils/accessLabels';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';

export function PlatformWorkspacePage() {
  const { user, accessState, logout } = useAuth();
  const [status, setStatus] = useState(null);
  const [showRegen, setShowRegen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [newCodes, setNewCodes] = useState(null);
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const loadStatus = useCallback(async () => {
    try {
      const res = await authService.getPlatformSecurityStatus();
      if (res.success && res.data) {
        setStatus(res.data);
      }
    } catch {
      // ignore initial status fetch error
    }
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const handleRegenerate = async (e) => {
    e.preventDefault();
    if (submitting || !confirmed) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await authService.regenerateMfaRecoveryCodes({
        currentPassword,
        code: totpCode.trim(),
        confirm: true,
      });
      if (res.success && res.data?.recoveryCodes) {
        setNewCodes(res.data.recoveryCodes);
        setCurrentPassword('');
        setTotpCode('');
        setConfirmed(false);
        setShowRegen(false);
        await loadStatus();
      } else {
        setError(res.message || 'Failed to regenerate recovery codes.');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to regenerate recovery codes.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4 sm:p-6">
      <Card className="w-full max-w-xl border-border bg-surface shadow-[var(--iq-shadow-sm)]">
        <CardHeader className="space-y-1.5">
          <div className="flex items-center gap-2 text-primary">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            <CardTitle className="text-lg font-semibold text-foreground">
              InventIQ Platform Administration
            </CardTitle>
          </div>
          <CardDescription className="text-xs text-muted-foreground">
            Protected Super Admin security workspace (MFA-verified).
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="rounded-md border border-border bg-muted/40 p-3 text-xs space-y-1.5">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Platform Owner</span>
              <span className="font-medium text-foreground">{user?.fullName} ({user?.email})</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Access State</span>
              <span className="font-semibold text-foreground">{formatAccessStateLabel(accessState)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">MFA Status</span>
              <span className="font-medium text-foreground">
                {status?.mfaEnabled ? 'Enabled (Verified)' : 'Pending Setup'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Unused Recovery Codes</span>
              <span className="font-medium text-foreground">
                {status?.remainingRecoveryCodesCount ?? '—'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Active Sessions</span>
              <span className="font-medium text-foreground">
                {status?.activeSessionsCount ?? '—'}
              </span>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="p-3 bg-[var(--iq-destructive-bg)] border border-[var(--iq-destructive-border)] rounded-md flex items-center gap-2 text-[var(--iq-destructive)] text-xs"
            >
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {newCodes && (
            <div className="space-y-2 p-3 rounded-md border border-border bg-muted/40">
              <p className="text-xs font-semibold text-foreground">
                New Recovery Codes (Previous codes are now invalid — shown once)
              </p>
              <div className="grid grid-cols-2 gap-1.5 font-mono text-xs">
                {newCodes.map((c) => (
                  <div key={c} className="px-2 py-1 rounded bg-background border border-border text-center">
                    {c}
                  </div>
                ))}
              </div>
              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => navigator.clipboard?.writeText(newCodes.join('\n'))}
                >
                  <Copy className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
                  Copy
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const blob = new Blob([newCodes.join('\n')], { type: 'text/plain;charset=utf-8' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = 'inventiq-owner-recovery-codes.txt';
                    a.click();
                    URL.revokeObjectURL(url);
                  }}
                >
                  <Download className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
                  Download
                </Button>
                <Button type="button" size="sm" variant="ghost" onClick={() => setNewCodes(null)}>
                  Done
                </Button>
              </div>
            </div>
          )}

          {showRegen && (
            <form onSubmit={handleRegenerate} className="space-y-3 p-3 rounded-md border border-border">
              <div className="text-xs font-semibold text-foreground">Regenerate Recovery Codes</div>
              <Input
                type="password"
                placeholder="Current Owner Password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
              />
              <Input
                inputMode="numeric"
                maxLength={6}
                placeholder="6-Digit Authenticator Code"
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                required
              />
              <label className="flex items-center gap-2 text-xs text-muted-foreground">
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(e) => setConfirmed(e.target.checked)}
                />
                Invalidate all previous recovery codes immediately
              </label>
              <div className="flex gap-2">
                <Button type="submit" size="sm" disabled={submitting || !confirmed || totpCode.length !== 6}>
                  {submitting ? 'Regenerating...' : 'Confirm Regeneration'}
                </Button>
                <Button type="button" size="sm" variant="ghost" onClick={() => setShowRegen(false)}>
                  Cancel
                </Button>
              </div>
            </form>
          )}

          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={() => setShowRegen((v) => !v)}>
              <RefreshCw className="h-4 w-4 mr-2" aria-hidden="true" />
              Regenerate Recovery Codes
            </Button>
            <Button type="button" variant="outline" onClick={logout}>
              <LogOut className="h-4 w-4 mr-2" aria-hidden="true" />
              Sign Out
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
