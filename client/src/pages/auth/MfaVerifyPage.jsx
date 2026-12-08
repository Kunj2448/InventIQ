import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Shield, KeyRound, LogOut, AlertCircle } from 'lucide-react';
import authService from '@/services/authService';
import { useAuth } from '@/context/AuthContext';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';

export function MfaVerifyPage() {
  const navigate = useNavigate();
  const { user, logout, completeMfaAuth } = useAuth();

  const [useRecovery, setUseRecovery] = useState(false);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const handleVerifyTotp = async (e) => {
    e.preventDefault();
    if (submitting || !/^\d{6}$/.test(code.trim())) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await authService.verifyMfa(code.trim());
      if (res.success && res.data) {
        completeMfaAuth(res.data);
        navigate('/platform', { replace: true });
      } else {
        setError(res.message || 'Verification failed.');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Invalid or expired authentication code.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyRecovery = async (e) => {
    e.preventDefault();
    if (submitting || !password || !recoveryCode.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await authService.verifyRecoveryCode({
        password,
        recoveryCode: recoveryCode.trim(),
      });
      if (res.success && res.data) {
        setPassword('');
        setRecoveryCode('');
        completeMfaAuth(res.data);
        navigate('/platform', { replace: true });
      } else {
        setError(res.message || 'Recovery authentication failed.');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Invalid password or recovery code.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4 sm:p-6">
      <Card className="w-full max-w-md border-border bg-surface shadow-[var(--iq-shadow-sm)]">
        <CardHeader className="space-y-1.5">
          <div className="flex items-center gap-2 text-primary">
            <Shield className="h-5 w-5" aria-hidden="true" />
            <CardTitle className="text-lg font-semibold text-foreground">
              {useRecovery ? 'Recovery Code Verification' : 'Two-Factor Verification'}
            </CardTitle>
          </div>
          <CardDescription className="text-xs text-muted-foreground">
            {useRecovery
              ? `Confirm your owner password and a single-use recovery code (${user?.email}).`
              : `Enter the 6-digit code from your authenticator app (${user?.email}).`}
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

          {!useRecovery ? (
            <form onSubmit={handleVerifyTotp} className="space-y-3">
              <div>
                <label htmlFor="mfa-verify-code" className="block text-xs font-medium text-foreground mb-1">
                  6-Digit Authentication Code
                </label>
                <Input
                  id="mfa-verify-code"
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
                {submitting ? 'Verifying...' : 'Verify & Continue'}
              </Button>
            </form>
          ) : (
            <form onSubmit={handleVerifyRecovery} className="space-y-3">
              <div>
                <label htmlFor="recovery-password" className="block text-xs font-medium text-foreground mb-1">
                  Owner Password
                </label>
                <Input
                  id="recovery-password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>
              <div>
                <label htmlFor="recovery-code" className="block text-xs font-medium text-foreground mb-1">
                  Single-Use Recovery Code
                </label>
                <Input
                  id="recovery-code"
                  placeholder="XXXX-XXXX-XX"
                  value={recoveryCode}
                  onChange={(e) => setRecoveryCode(e.target.value.toUpperCase())}
                  required
                />
              </div>
              <Button type="submit" className="w-full" disabled={submitting || !password || !recoveryCode.trim()}>
                {submitting ? 'Verifying Recovery Code...' : 'Verify Recovery Code'}
              </Button>
            </form>
          )}

          <div className="flex flex-col gap-2 pt-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setError(null);
                setUseRecovery((prev) => !prev);
              }}
            >
              <KeyRound className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
              {useRecovery ? 'Use Authenticator Code Instead' : 'Use a Recovery Code'}
            </Button>
            <Button type="button" variant="outline" className="w-full" onClick={logout}>
              <LogOut className="h-4 w-4 mr-2" aria-hidden="true" />
              Sign Out
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
