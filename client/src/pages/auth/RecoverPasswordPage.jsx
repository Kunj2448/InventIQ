import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { KeyRound, ArrowLeft, CheckCircle2, AlertCircle, Eye, EyeOff } from 'lucide-react';
import authService from '@/services/authService';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card';

export function RecoverPasswordPage() {
  const [email, setEmail] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [remainingCodes, setRemainingCodes] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters long.');
      return;
    }
    if (new TextEncoder().encode(newPassword).length > 72) {
      setError('New password must not exceed 72 UTF-8 bytes.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Password confirmation does not match.');
      return;
    }
    setIsSubmitting(true);
    try {
      const res = await authService.recoverPassword({
        email: email.trim().toLowerCase(),
        recoveryCode: recoveryCode.trim(),
        newPassword,
        confirmPassword,
      });
      setSuccessMsg(res.message || 'Your password has been updated.');
      setRemainingCodes(res.data?.remainingCodes ?? null);
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to recover password. Please verify your email and recovery code.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Card className="border-border shadow-[var(--iq-shadow-lg)]">
      <CardHeader className="space-y-1 pb-4">
        <div className="flex items-center gap-2 text-primary mb-1">
          <KeyRound className="h-4 w-4" aria-hidden="true" />
          <span className="text-[11px] font-semibold uppercase tracking-wider">Account Recovery</span>
        </div>
        <CardTitle className="text-xl font-bold tracking-tight">Recover your password</CardTitle>
        <p className="text-xs text-muted-foreground">
          Enter your account email and one of your single-use recovery codes saved during registration.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        {successMsg ? (
          <div className="space-y-4">
            <div className="rounded-[6px] border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300 flex items-start gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-medium">{successMsg}</p>
                {remainingCodes !== null && (
                  <p>Remaining single-use recovery codes: {remainingCodes}</p>
                )}
              </div>
            </div>
            <Link
              to="/login"
              className="inline-flex w-full items-center justify-center rounded-[5px] bg-primary px-3.5 py-2 text-sm font-medium text-primary-foreground hover:bg-primary-hover transition-colors"
            >
              Return to Sign In
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3.5">
            {error && (
              <div className="rounded-[6px] border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive flex items-start gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}
            <Input
              label="Account Email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@company.com"
              required
              autoComplete="email"
            />
            <Input
              label="Single-Use Recovery Code"
              type="text"
              value={recoveryCode}
              onChange={(e) => setRecoveryCode(e.target.value.toUpperCase())}
              placeholder="XXXX-XXXX-XXXX-XXXX-XXXX"
              required
              autoComplete="off"
            />
            <div className="relative">
              <Input
                label="New Password (min 8 chars)"
                type={showPassword ? 'text' : 'password'}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                autoComplete="new-password"
              />
              <button
                type="button"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-3 top-9 text-muted-foreground hover:text-foreground cursor-pointer"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <Input
              label="Confirm New Password"
              type={showPassword ? 'text' : 'password'}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
              autoComplete="new-password"
            />
            <Button type="submit" variant="primary" isLoading={isSubmitting} className="w-full h-10 text-sm">
              Update Password
            </Button>
            <p className="text-[11px] text-muted-foreground leading-relaxed">
              Each recovery code can only be used once. If you lose both your password and all recovery codes, automated account recovery is unavailable.
            </p>
            <div className="pt-2 border-t border-border text-center">
              <Link to="/login" className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline">
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Sign In
              </Link>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
export default RecoverPasswordPage;

