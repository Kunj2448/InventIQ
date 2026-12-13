import React, { useState, useEffect } from 'react';
import { KeyRound, RefreshCw, CheckCircle2, AlertCircle } from 'lucide-react';
import authService from '@/services/authService';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';

export function RecoveryCodesSection() {
  const [status, setStatus] = useState(null);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newCodes, setNewCodes] = useState([]);
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    authService
      .getRecoveryCodesStatus?.()
      .then((res) => {
        if (active && res?.success) setStatus(res.data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleRegenerate = async (e) => {
    e.preventDefault();
    if (loading) return;
    setError('');
    if (!currentPassword) {
      setError('Enter your current password to regenerate recovery codes.');
      return;
    }
    setLoading(true);
    try {
      const res = await authService.regenerateRecoveryCodes(currentPassword);
      if (res?.success) {
        setNewCodes(res.data?.recoveryCodes || []);
        setStatus((prev) => ({
          ...(prev || {}),
          remainingCount: (res.data?.recoveryCodes || []).length,
          generatedAt: res.data?.generatedAt || new Date().toISOString(),
        }));
        setCurrentPassword('');
        setCopied(false);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to regenerate recovery codes.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="border-border bg-surface shadow-[var(--iq-shadow-sm)]">
      <CardHeader className="space-y-1">
        <CardTitle className="text-base font-semibold text-foreground flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-primary" aria-hidden="true" />
          Password Recovery Codes
        </CardTitle>
        <CardDescription className="text-xs text-muted-foreground">
          Single-use recovery codes allow you to reset a forgotten password without external email delivery.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-border bg-background px-3 py-2 text-xs">
          <span className="text-muted-foreground">Remaining unused recovery codes</span>
          <span className="font-semibold text-foreground tabular-nums">
            {status?.remainingCount ?? '—'}
          </span>
        </div>

        {error && (
          <div className="rounded-[6px] border border-destructive/30 bg-destructive/10 p-2.5 text-xs text-destructive flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {newCodes.length > 0 && (
          <div className="rounded-[8px] border border-emerald-500/30 bg-emerald-500/5 p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4" />
                New recovery codes generated (previous codes invalidated)
              </span>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(newCodes.join('\n')).catch(() => {});
                  setCopied(true);
                }}
                className="text-xs font-medium text-primary hover:underline cursor-pointer"
              >
                {copied ? 'Copied' : 'Copy all'}
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 font-mono text-[11px]">
              {newCodes.map((code) => (
                <div key={code} className="px-2 py-1 rounded bg-surface border border-border text-foreground select-all">
                  {code}
                </div>
              ))}
            </div>
          </div>
        )}

        <form onSubmit={handleRegenerate} className="flex flex-col sm:flex-row gap-2 sm:items-end">
          <div className="flex-1">
            <label htmlFor="recovery-regen-pw" className="block text-xs font-medium text-foreground mb-1">
              Password to Regenerate Recovery Codes
            </label>
            <input
              id="recovery-regen-pw"
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Enter current password"
              className="w-full h-9 px-3 rounded-[6px] border border-border bg-background text-sm text-foreground"
            />
          </div>
          <Button type="submit" size="sm" variant="outline" disabled={loading}>
            <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
            {loading ? 'Regenerating...' : 'Regenerate Codes'}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
