import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import {
  Building2,
  Users,
  ArrowRight,
  ArrowLeft,
  Eye,
  EyeOff,
  AlertCircle,
  CheckCircle2,
  Mail,
  Lock,
  User as UserIcon,
  Phone,
} from 'lucide-react';
import authService from '@/services/authService';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';

import { MIN_PASSWORD_LENGTH, MAX_PASSWORD_BYTES, getUtf8ByteLength } from '@/utils/passwordPolicy';

function evaluatePasswordStrength(pw) {
  if (!pw) return { label: `Enter at least ${MIN_PASSWORD_LENGTH} characters`, valid: false };
  if (pw.length < MIN_PASSWORD_LENGTH) {
    return { label: `${pw.length}/${MIN_PASSWORD_LENGTH} characters minimum`, valid: false };
  }
  if (getUtf8ByteLength(pw) > MAX_PASSWORD_BYTES) {
    return { label: `Exceeds ${MAX_PASSWORD_BYTES}-byte limit`, valid: false };
  }
  const hasMix = /[A-Z]/.test(pw) && /[a-z]/.test(pw) && /\d/.test(pw);
  return {
    label: hasMix
      ? pw.length >= 12
        ? 'Strong passphrase'
        : 'Good password (12+ chars recommended)'
      : 'Meets minimum length (mix uppercase & digits recommended)',
    valid: true,
  };
}

export function RegisterPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const isCompanyFormRoute = location.pathname === '/register/company';
  const isStaffFormRoute = location.pathname === '/register/staff';
  const isFormRoute = isCompanyFormRoute || isStaffFormRoute;
  const activeAccountType = isStaffFormRoute ? 'staff' : isCompanyFormRoute ? 'company_admin' : null;

  const [selectedType, setSelectedType] = useState(activeAccountType);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [submitted, setSubmitted] = useState(false);
  const [recoveryCodes, setRecoveryCodes] = useState([]);
  const [codesSaved, setCodesSaved] = useState(false);
  const [copiedCodes, setCopiedCodes] = useState(false);

  const strength = evaluatePasswordStrength(password);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);

    if (fullName.trim().length < 2) {
      setError('Full name must be at least 2 characters.');
      return;
    }
    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters long.`);
      return;
    }
    if (getUtf8ByteLength(password) > MAX_PASSWORD_BYTES) {
      setError(`Password must not exceed ${MAX_PASSWORD_BYTES} UTF-8 bytes.`);
      return;
    }
    if (password !== confirmPassword) {
      setError('Password confirmation does not match.');
      return;
    }
    if (!termsAccepted) {
      setError('Please accept the Terms of Service and Privacy Policy.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        fullName: fullName.trim(),
        email: email.trim(),
        phone: phone.trim() || undefined,
        password,
        confirmPassword,
        termsAccepted: true,
        termsVersion: 'v3.0-draft',
      };
      const res =
        activeAccountType === 'staff' || selectedType === 'staff'
          ? await authService.registerStaff(payload)
          : await authService.registerCompanyAdmin(payload);
      if (res.success) {
        setRecoveryCodes(res.data?.recoveryCodes || []);
        setSubmitted(true);
      } else {
        setError(res.message || 'Registration failed.');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to complete registration.');
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    const canContinue = recoveryCodes.length === 0 || codesSaved;
    return (
      <Card className="border-border bg-surface shadow-[var(--iq-shadow-sm)]">
        <CardHeader className="space-y-2">
          <div className="h-10 w-10 rounded-[8px] bg-primary/10 text-primary flex items-center justify-center">
            <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
          </div>
          <CardTitle className="text-xl font-semibold text-foreground">Account created</CardTitle>
          <CardDescription className="text-xs text-muted-foreground leading-relaxed">
            Your account for <span className="font-medium text-foreground">{email.trim()}</span> is active and ready to sign in.{' '}
            {isStaffFormRoute || selectedType === 'staff'
              ? 'Save your single-use recovery codes below before connecting to your company.'
              : 'Save your single-use recovery codes below before setting up your company workspace.'}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {recoveryCodes.length > 0 && (
            <div className="rounded-[8px] border border-border bg-background p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-foreground">
                  Single-Use Password Recovery Codes
                </span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(recoveryCodes.join('\n')).catch(() => {});
                    setCopiedCodes(true);
                  }}
                  className="text-xs font-medium text-primary hover:underline cursor-pointer"
                >
                  {copiedCodes ? 'Copied' : 'Copy all'}
                </button>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Store these codes in a safe place. They are shown only once and are required if you ever forget your password.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 font-mono text-[11px]">
                {recoveryCodes.map((code) => (
                  <div key={code} className="px-2 py-1 rounded bg-surface border border-border text-foreground select-all">
                    {code}
                  </div>
                ))}
              </div>
              <label className="flex items-start gap-2 pt-1 text-xs text-foreground cursor-pointer">
                <input
                  type="checkbox"
                  checked={codesSaved}
                  onChange={(e) => setCodesSaved(e.target.checked)}
                  className="mt-0.5 rounded border-input accent-primary"
                />
                <span>I have saved these recovery codes in a secure place.</span>
              </label>
            </div>
          )}
          <Button
            type="button"
            className="w-full"
            disabled={!canContinue}
            onClick={() => navigate('/login')}
          >
            Continue to Sign In
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (!isFormRoute && !selectedType) {
    return (
      <Card className="border-border bg-surface shadow-[var(--iq-shadow-sm)]">
        <CardHeader className="space-y-1.5 pb-4">
          <CardTitle className="text-xl font-semibold text-foreground">Create your InventIQ account</CardTitle>
          <CardDescription className="text-xs text-muted-foreground">
            Choose how you will use InventIQ.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <button
            type="button"
            onClick={() => {
              setSelectedType('company_admin');
              navigate('/register/company');
            }}
            className="w-full text-left p-4 rounded-[8px] border border-border bg-background hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-colors cursor-pointer flex items-start gap-3"
          >
            <div className="h-9 w-9 rounded-[6px] bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <Building2 className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-semibold text-foreground">Company Admin</div>
              <div className="text-xs font-medium text-foreground mt-0.5">Manage your business</div>
              <p className="text-xs text-muted-foreground mt-0.5">
                Create your company workspace, manage inventory, monitor sales and manage your employees.
              </p>
              <span className="inline-flex items-center gap-1 text-xs font-medium text-primary mt-2">
                Create Company Account
              </span>
            </div>
            <ArrowRight className="h-4 w-4 text-muted-foreground mt-1 shrink-0" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => {
              setSelectedType('staff');
              navigate('/register/staff');
            }}
            className="w-full text-left p-4 rounded-[8px] border border-border bg-background hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-colors cursor-pointer flex items-start gap-3"
          >
            <div className="h-9 w-9 rounded-[6px] bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <Users className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-semibold text-foreground">Staff</div>
              <div className="text-xs font-medium text-foreground mt-0.5">Join your company</div>
              <p className="text-xs text-muted-foreground mt-0.5">
                Create a personal Staff account and request access to your employer&apos;s InventIQ workspace.
              </p>
              <span className="inline-flex items-center gap-1 text-xs font-medium text-primary mt-2">
                Create Staff Account
              </span>
            </div>
            <ArrowRight className="h-4 w-4 text-muted-foreground mt-1 shrink-0" aria-hidden="true" />
          </button>

          <p className="text-xs text-center text-muted-foreground pt-2">
            Already have an account?{' '}
            <Link to="/login" className="text-primary font-medium hover:underline">
              Sign in
            </Link>
          </p>
        </CardContent>
      </Card>
    );
  }

  const isStaffMode = isStaffFormRoute || selectedType === 'staff';

  return (
    <Card className="border-border bg-surface shadow-[var(--iq-shadow-sm)]">
      <CardHeader className="space-y-1.5 pb-4">
        <div className="flex items-center justify-between">
          <CardTitle className="text-xl font-semibold text-foreground">
            {isStaffMode ? 'Staff Registration' : 'Company Admin Registration'}
          </CardTitle>
          <button
            type="button"
            onClick={() => {
              setSelectedType(null);
              navigate('/register');
            }}
            className="text-xs text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back
          </button>
        </div>
        <CardDescription className="text-xs text-muted-foreground">
          {isStaffMode
            ? 'Create your personal Staff account to connect with your employer.'
            : 'Create your Company Admin account to set up your company workspace.'}
        </CardDescription>
      </CardHeader>

      <CardContent>
        {error && (
          <div
            role="alert"
            className="mb-4 p-3 bg-[var(--iq-destructive-bg)] border border-[var(--iq-destructive-border)] rounded-md flex items-center gap-2 text-[var(--iq-destructive)] text-xs"
          >
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label htmlFor="reg-fullname" className="block text-xs font-medium text-foreground mb-1">
              Full Name
            </label>
            <div className="relative">
              <UserIcon className="h-4 w-4 text-muted-foreground absolute left-3 top-2.5" aria-hidden="true" />
              <Input
                id="reg-fullname"
                className="pl-9"
                placeholder="Aarav Mehta"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
              />
            </div>
          </div>

          <div>
            <label htmlFor="reg-email" className="block text-xs font-medium text-foreground mb-1">
              {isStaffMode ? 'Email Address' : 'Work Email Address'}
            </label>
            <div className="relative">
              <Mail className="h-4 w-4 text-muted-foreground absolute left-3 top-2.5" aria-hidden="true" />
              <Input
                id="reg-email"
                type="email"
                autoComplete="email"
                className="pl-9"
                placeholder={isStaffMode ? 'you@example.com' : 'owner@company.in'}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
          </div>

          <div>
            <label htmlFor="reg-phone" className="block text-xs font-medium text-foreground mb-1">
              Mobile Number <span className="text-muted-foreground">(Optional)</span>
            </label>
            <div className="relative">
              <Phone className="h-4 w-4 text-muted-foreground absolute left-3 top-2.5" aria-hidden="true" />
              <Input
                id="reg-phone"
                type="tel"
                className="pl-9"
                placeholder="+91 98765 43210"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label htmlFor="reg-password" className="block text-xs font-medium text-foreground mb-1">
              Password
            </label>
            <div className="relative">
              <Lock className="h-4 w-4 text-muted-foreground absolute left-3 top-2.5" aria-hidden="true" />
              <Input
                id="reg-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                className="pl-9 pr-9"
                placeholder={`Minimum ${MIN_PASSWORD_LENGTH} characters`}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              <button
                type="button"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-3 top-2.5 text-muted-foreground hover:text-foreground"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <p className="text-[11px] text-muted-foreground mt-1">{strength.label}</p>
          </div>

          <div>
            <label htmlFor="reg-confirm-password" className="block text-xs font-medium text-foreground mb-1">
              Confirm Password
            </label>
            <Input
              id="reg-confirm-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="Re-enter password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
            />
          </div>

          <label className="flex items-start gap-2 text-xs text-muted-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={termsAccepted}
              onChange={(e) => setTermsAccepted(e.target.checked)}
              className="mt-0.5"
              required
            />
            <span>
              I accept the InventIQ Terms of Service and Privacy Policy (Draft v3.0).
            </span>
          </label>

          <Button type="submit" className="w-full" disabled={submitting}>
            {submitting
              ? 'Creating Account...'
              : isStaffMode
                ? 'Create Staff Account'
                : 'Create Company Admin Account'}
          </Button>
        </form>

        <p className="text-xs text-center text-muted-foreground mt-4">
          Already registered?{' '}
          <Link to="/login" className="text-primary font-medium hover:underline">
            Sign in
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}
