import React, { useState } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { Lock, Mail, ArrowRight, Eye, EyeOff, AlertCircle, Boxes } from 'lucide-react';
import { useAuth, resolveDefaultRouteForAccessState } from '@/context/AuthContext';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { login, error, setError } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const from = location.state?.from?.pathname || null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!email.trim() || !password) return;

    setIsSubmitting(true);
    setError(null);

    const result = await login(email.trim(), password);
    setIsSubmitting(false);

    if (result.success) {
      const target =
        result.accessState && !['COMPANY_ADMIN_READY', 'STAFF_READY'].includes(result.accessState)
          ? resolveDefaultRouteForAccessState(result.accessState)
          : from || resolveDefaultRouteForAccessState(result.accessState);
      navigate(target, { replace: true });
    }
  };

  return (
    <Card className="border-border bg-surface shadow-[var(--iq-shadow-sm)]">
      <CardHeader className="space-y-1.5 pb-4">
        <div className="flex lg:hidden items-center gap-2 mb-2">
          <span className="h-7 w-7 rounded-[6px] bg-primary text-primary-foreground flex items-center justify-center">
            <Boxes className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="text-sm font-semibold text-foreground">InventIQ</span>
        </div>
        <CardTitle className="text-xl font-semibold text-foreground">Sign in to InventIQ</CardTitle>
        <CardDescription className="text-xs text-muted-foreground">
          Sign in to access your InventIQ workspace or personal account.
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

          <div className="relative">
            <Input
              label="Password"
              type={showPassword ? 'text' : 'password'}
              placeholder="••••••••"
              icon={Lock}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
              className="pr-9"
            />
            <button
              type="button"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-3 top-9 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>

          <p className="text-[11px] text-muted-foreground text-right">
            Signed-in users can update passwords in Account Settings. Self-service password recovery is not yet available.
          </p>

          <Button
            type="submit"
            disabled={isSubmitting}
            isLoading={isSubmitting}
            variant="primary"
            className="w-full h-10 text-sm font-medium"
          >
            <span>Sign In</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </form>
        <div className="mt-4 pt-3 border-t border-border text-center text-xs text-muted-foreground">
          New to InventIQ?{' '}
          <Link to="/register" className="text-primary font-medium hover:underline">
            Create an account
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
