import React, { useState, useEffect } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import { MailCheck, RefreshCw, LogOut, AlertCircle, CheckCircle2 } from 'lucide-react';
import authService from '@/services/authService';
import { useAuth } from '@/context/AuthContext';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';

function maskEmail(email = '') {
  const [local, domain] = String(email).split('@');
  if (!local || !domain) return email;
  return `${local[0]}***@${domain}`;
}

export function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, isAuthenticated, refreshUser, logout } = useAuth();

  const tokenParam = searchParams.get('token') || '';
  const [manualEmail, setManualEmail] = useState(user?.email || '');
  const [verifying, setVerifying] = useState(false);
  const [verified, setVerified] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [error, setError] = useState(null);
  const [info, setInfo] = useState(null);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const handleConfirmVerify = async () => {
    if (verifying || !tokenParam) return;
    setVerifying(true);
    setError(null);
    try {
      const res = await authService.verifyEmail(tokenParam);
      if (res.success) {
        setVerified(true);
        if (isAuthenticated) {
          await refreshUser();
        }
      } else {
        setError(res.message || 'Verification failed.');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Verification link is invalid or has expired.');
    } finally {
      setVerifying(false);
    }
  };

  const handleResend = async (e) => {
    e?.preventDefault();
    if (resending || cooldown > 0) return;
    setResending(true);
    setError(null);
    setInfo(null);
    try {
      const res = await authService.resendVerificationEmail(
        isAuthenticated ? undefined : manualEmail.trim()
      );
      if (res.success) {
        setInfo('Verification email sent. Please check your inbox.');
        setCooldown(res.data?.cooldownSeconds || 60);
      } else {
        setError(res.message || 'Could not resend verification email.');
      }
    } catch (err) {
      const retry = err.response?.data?.data?.retryAfterSeconds;
      if (retry) setCooldown(retry);
      setError(err.response?.data?.message || 'Could not resend verification email.');
    } finally {
      setResending(false);
    }
  };

  if (verified) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4 sm:p-6">
        <Card className="w-full max-w-md border-border bg-surface shadow-[var(--iq-shadow-sm)]">
          <CardHeader className="space-y-2">
            <div className="h-10 w-10 rounded-[8px] bg-primary/10 text-primary flex items-center justify-center">
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
            </div>
            <CardTitle className="text-lg font-semibold text-foreground">Email Verified</CardTitle>
            <CardDescription className="text-xs text-muted-foreground">
              Your email address has been verified. You can now continue to your company workspace setup.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Button
              type="button"
              className="w-full"
              onClick={() => navigate(isAuthenticated ? '/onboarding/company' : '/login', { replace: true })}
            >
              {isAuthenticated ? 'Continue to Company Setup' : 'Sign In to Continue'}
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4 sm:p-6">
      <Card className="w-full max-w-md border-border bg-surface shadow-[var(--iq-shadow-sm)]">
        <CardHeader className="space-y-2">
          <div className="h-10 w-10 rounded-[8px] bg-primary/10 text-primary flex items-center justify-center">
            <MailCheck className="h-5 w-5" aria-hidden="true" />
          </div>
          <CardTitle className="text-lg font-semibold text-foreground">Verify Your Email Address</CardTitle>
          <CardDescription className="text-xs text-muted-foreground leading-relaxed">
            {tokenParam
              ? 'Click the confirmation button below to complete email verification.'
              : user?.email
                ? `We sent a verification link to ${maskEmail(user.email)}. Verify your email to unlock company setup.`
                : 'Enter your registered email address to request a fresh verification link.'}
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

          {info && (
            <div className="p-3 bg-primary/10 border border-primary/20 rounded-md text-xs text-foreground">
              {info}
            </div>
          )}

          {tokenParam && (
            <Button type="button" className="w-full" onClick={handleConfirmVerify} disabled={verifying}>
              {verifying ? 'Verifying Email...' : 'Confirm & Verify Email'}
            </Button>
          )}

          {!isAuthenticated && !tokenParam && (
            <Input
              type="email"
              placeholder="owner@company.in"
              value={manualEmail}
              onChange={(e) => setManualEmail(e.target.value)}
            />
          )}

          <Button
            type="button"
            variant="outline"
            className="w-full"
            onClick={handleResend}
            disabled={resending || cooldown > 0 || (!isAuthenticated && !manualEmail.trim())}
          >
            <RefreshCw className="h-4 w-4 mr-2" aria-hidden="true" />
            {cooldown > 0
              ? `Resend Available in ${cooldown}s`
              : resending
                ? 'Sending...'
                : 'Resend Verification Email'}
          </Button>

          <div className="flex items-center justify-between pt-1 text-xs">
            <Link to="/login" className="text-primary font-medium hover:underline">
              Return to Sign In
            </Link>
            {isAuthenticated && (
              <button
                type="button"
                onClick={logout}
                className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                Sign Out
              </button>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
