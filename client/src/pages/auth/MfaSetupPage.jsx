import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck, KeyRound, Copy, Download, LogOut, AlertCircle, CheckCircle2 } from 'lucide-react';
import authService from '@/services/authService';
import { useAuth } from '@/context/AuthContext';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';

export function MfaSetupPage() {
  const navigate = useNavigate();
  const { user, logout, completeMfaAuth } = useAuth();

  const [setupData, setSetupData] = useState(null);
  const [loadingSetup, setLoadingSetup] = useState(true);
  const [requiresEnrollmentToken, setRequiresEnrollmentToken] = useState(false);
  const [enrollmentToken, setEnrollmentToken] = useState('');
  const [code, setCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [recoveryCodes, setRecoveryCodes] = useState(null);
  const [pendingAuthPayload, setPendingAuthPayload] = useState(null);
  const [copied, setCopied] = useState(false);

  const initSetup = useCallback(async (tokenOverride = '') => {
    setLoadingSetup(true);
    setError(null);
    try {
      const res = await authService.setupMfa(tokenOverride || undefined);
      if (res.success && res.data) {
        setSetupData(res.data);
        setRequiresEnrollmentToken(false);
      } else {
        setError(res.message || 'Unable to initialize MFA setup.');
      }
    } catch (err) {
      const errCode = err.response?.data?.code;
      if (
        errCode === 'MFA_ENROLLMENT_TOKEN_REQUIRED' ||
        errCode === 'INVALID_MFA_ENROLLMENT_TOKEN' ||
        errCode === 'MFA_ENROLLMENT_TOKEN_EXPIRED'
      ) {
        setRequiresEnrollmentToken(true);
        if (tokenOverride) {
          setError(err.response?.data?.message || 'Invalid MFA enrollment token.');
        }
      } else {
        setError(err.response?.data?.message || 'Unable to initialize MFA setup.');
      }
    } finally {
      setLoadingSetup(false);
    }
  }, []);

  useEffect(() => {
    initSetup();
  }, [initSetup]);

  const handleEnrollmentTokenSubmit = async (e) => {
    e.preventDefault();
    if (!enrollmentToken.trim()) return;
    await initSetup(enrollmentToken.trim());
  };

  const handleConfirm = async (e) => {
    e.preventDefault();
    if (submitting || !/^\d{6}$/.test(code.trim())) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await authService.confirmMfaSetup(code.trim());
      if (res.success && res.data) {
        setRecoveryCodes(res.data.recoveryCodes || []);
        setPendingAuthPayload(res.data);
        setSetupData(null);
      } else {
        setError(res.message || 'Verification failed.');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Invalid authentication code.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyCodes = async () => {
    if (!recoveryCodes) return;
    await navigator.clipboard?.writeText(recoveryCodes.join('\n'));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadCodes = () => {
    if (!recoveryCodes) return;
    const blob = new Blob(
      [
        `InventIQ Platform Owner Recovery Codes\nAccount: ${user?.email || ''}\nStore offline or in a password manager.\n\n${recoveryCodes.join('\n')}\n`,
      ],
      { type: 'text/plain;charset=utf-8' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'inventiq-owner-recovery-codes.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleContinueToPlatform = () => {
    const payload = pendingAuthPayload;
    setRecoveryCodes(null);
    setPendingAuthPayload(null);
    if (payload) {
      completeMfaAuth(payload);
    }
    navigate('/platform', { replace: true });
  };

  if (recoveryCodes) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4 sm:p-6">
        <Card className="w-full max-w-lg border-border bg-surface shadow-[var(--iq-shadow-sm)]">
          <CardHeader className="space-y-1.5">
            <div className="flex items-center gap-2 text-primary">
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
              <CardTitle className="text-lg font-semibold text-foreground">
                Step 4: Save Recovery Codes
              </CardTitle>
            </div>
            <CardDescription className="text-xs text-muted-foreground">
              These single-use recovery codes are shown only once. Store them offline or in a password manager.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-2 p-3 rounded-md border border-border bg-muted/40 font-mono text-xs text-foreground">
              {recoveryCodes.map((rc) => (
                <div key={rc} className="px-2 py-1 rounded bg-background border border-border text-center">
                  {rc}
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" size="sm" onClick={handleCopyCodes}>
                <Copy className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
                {copied ? 'Copied' : 'Copy Codes'}
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={handleDownloadCodes}>
                <Download className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
                Download .txt
              </Button>
            </div>
            <Button type="button" className="w-full" onClick={handleContinueToPlatform}>
              I Have Saved My Recovery Codes — Continue
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4 sm:p-6">
      <Card className="w-full max-w-lg border-border bg-surface shadow-[var(--iq-shadow-sm)]">
        <CardHeader className="space-y-1.5">
          <div className="flex items-center gap-2 text-primary">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            <CardTitle className="text-lg font-semibold text-foreground">
              Set Up Two-Factor Authentication
            </CardTitle>
          </div>
          <CardDescription className="text-xs text-muted-foreground">
            Platform Owner access requires TOTP authenticator enrollment ({user?.email}).
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {error && (
            <div
              role="alert"
              className="p-3 bg-[var(--iq-destructive-bg)] border border-[var(--iq-destructive-border)] rounded-md flex items-center gap-2 text-[var(--iq-destructive)] text-xs"
            >
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <ol className="text-xs text-muted-foreground space-y-1.5 list-decimal list-inside">
            <li>Install an authenticator app (Google Authenticator, 1Password, Authy, or Bitwarden).</li>
            <li>Scan the QR code below or enter the manual setup key.</li>
            <li>Enter the 6-digit authentication code generated by your app.</li>
          </ol>

          {loadingSetup ? (
            <div className="py-8 text-center text-xs text-muted-foreground">Generating encrypted TOTP setup...</div>
          ) : requiresEnrollmentToken ? (
            <form onSubmit={handleEnrollmentTokenSubmit} className="space-y-3">
              <div>
                <label htmlFor="mfa-enrollment-token" className="block text-xs font-medium text-foreground mb-1">
                  One-Time Provisioning Enrollment Token
                </label>
                <Input
                  id="mfa-enrollment-token"
                  type="password"
                  autoComplete="off"
                  placeholder="Paste the 64-character enrollment token from CLI provisioning"
                  value={enrollmentToken}
                  onChange={(e) => setEnrollmentToken(e.target.value)}
                  required
                />
              </div>
              <Button type="submit" className="w-full" disabled={!enrollmentToken.trim()}>
                Continue MFA Setup
              </Button>
            </form>
          ) : setupData ? (
            <div className="space-y-3">
              <div className="flex justify-center p-4 bg-white rounded-md border border-border">
                <img src={setupData.qrDataUrl} alt="TOTP Authenticator QR Code" className="h-44 w-44" />
              </div>
              <div className="rounded-md border border-border bg-muted/40 p-2.5 text-xs">
                <div className="text-muted-foreground mb-1 flex items-center gap-1">
                  <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Manual Setup Key</span>
                </div>
                <code className="font-mono text-[11px] break-all text-foreground select-all">
                  {setupData.manualEntryKey}
                </code>
              </div>

              <form onSubmit={handleConfirm} className="space-y-3">
                <div>
                  <label htmlFor="mfa-setup-code" className="block text-xs font-medium text-foreground mb-1">
                    Step 3: 6-Digit Authentication Code
                  </label>
                  <Input
                    id="mfa-setup-code"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    placeholder="123456"
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    required
                  />
                </div>
                <Button type="submit" className="w-full" disabled={submitting || code.length !== 6}>
                  {submitting ? 'Confirming...' : 'Confirm & Enable MFA'}
                </Button>
              </form>
            </div>
          ) : null}

          <Button type="button" variant="outline" className="w-full" onClick={logout}>
            <LogOut className="h-4 w-4 mr-2" aria-hidden="true" />
            Cancel & Sign Out
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
