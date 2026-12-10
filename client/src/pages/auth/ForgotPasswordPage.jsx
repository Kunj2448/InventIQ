import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Mail, ArrowLeft, CheckCircle2, AlertCircle } from 'lucide-react';
import authService from '@/services/authService';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting || !email.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await authService.forgotPassword(email.trim());
      if (res.success) {
        setSubmitted(true);
      } else {
        setError(res.message || 'Unable to process password reset request.');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to process password reset request.');
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <Card className="border-border bg-surface shadow-[var(--iq-shadow-sm)]">
        <CardHeader className="space-y-2">
          <div className="h-10 w-10 rounded-[8px] bg-primary/10 text-primary flex items-center justify-center">
            <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
          </div>
          <CardTitle className="text-xl font-semibold text-foreground">Check your email</CardTitle>
          <CardDescription className="text-xs text-muted-foreground leading-relaxed">
            If an eligible account exists for <span className="font-medium text-foreground">{email.trim()}</span>, we have sent password reset instructions. The link expires in 15 minutes.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <Link to="/login" className="block">
            <Button type="button" variant="outline" className="w-full">
              Return to Sign In
            </Button>
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border-border bg-surface shadow-[var(--iq-shadow-sm)]">
      <CardHeader className="space-y-1.5 pb-4">
        <Link
          to="/login"
          className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground mb-1"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Sign In
        </Link>
        <CardTitle className="text-xl font-semibold text-foreground">Forgot password</CardTitle>
        <CardDescription className="text-xs text-muted-foreground">
          Enter your verified account email address to receive a one-time password reset link.
        </CardDescription>
      </CardHeader>

      <CardContent>
        {error && (
          <div
            role="alert"
            className="mb-4 p-3 rounded-[6px] bg-[var(--iq-destructive-bg)] border border-[var(--iq-destructive-border)] text-[var(--iq-destructive)] text-xs flex items-center gap-2"
          >
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="Email Address"
            type="email"
            placeholder="name@business.com"
            icon={Mail}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            required
          />

          <Button type="submit" disabled={submitting} isLoading={submitting} className="w-full h-10 text-sm font-medium">
            Send Reset Link
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
