import React, { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Lock, Mail, ArrowRight, ShieldCheck, UserCheck, Eye, EyeOff, AlertCircle, Loader2 } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { login, error, setError } = useAuth();

  const [roleSelection, setRoleSelection] = useState('admin');
  const [email, setEmail] = useState('admin@inventiq.com');
  const [password, setPassword] = useState('admin123');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const from = location.state?.from?.pathname || '/dashboard';

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!email || !password) return;

    setIsSubmitting(true);
    setError(null);

    const result = await login(email, password);
    setIsSubmitting(false);

    if (result.success) {
      navigate(from, { replace: true });
    }
  };

  const handleRoleToggle = (selected) => {
    setRoleSelection(selected);
    setError(null);
    if (selected === 'admin') {
      setEmail('admin@inventiq.com');
      setPassword('admin123');
    } else {
      setEmail('staff@inventiq.com');
      setPassword('staff123');
    }
  };

  return (
    <Card className="border-slate-800 bg-slate-900/95 text-white shadow-xl">
      <CardHeader className="space-y-1.5 pb-3 text-center">
        <CardTitle className="text-xl font-bold text-white">Welcome to InventIQ</CardTitle>
        <CardDescription className="text-slate-400 text-xs">
          Sign in to access your smart inventory management portal
        </CardDescription>

        {/* Role Selector Preset Tabs */}
        <div className="pt-2">
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-800 rounded-lg border border-slate-700/80">
            <button
              type="button"
              onClick={() => handleRoleToggle('admin')}
              className={`flex items-center justify-center space-x-1.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                roleSelection === 'admin'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Admin Preset</span>
            </button>
            <button
              type="button"
              onClick={() => handleRoleToggle('staff')}
              className={`flex items-center justify-center space-x-1.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                roleSelection === 'staff'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <UserCheck className="h-3.5 w-3.5" />
              <span>Staff Preset</span>
            </button>
          </div>
        </div>
      </CardHeader>

      <CardContent>
        {/* Error Alert */}
        {error && (
          <div className="mb-4 p-3 bg-rose-500/10 border border-rose-500/30 rounded-lg flex items-center space-x-2.5 text-rose-400 text-xs">
            <AlertCircle className="h-4 w-4 shrink-0" />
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
            required
            className="bg-slate-800 border-slate-700 text-white placeholder-slate-500 focus:ring-blue-500"
          />

          <div className="relative">
            <Input
              label="Password"
              type={showPassword ? 'text' : 'password'}
              placeholder="••••••••"
              icon={Lock}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className="bg-slate-800 border-slate-700 text-white placeholder-slate-500 focus:ring-blue-500 pr-9"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-3 top-8 text-slate-400 hover:text-slate-200 transition-colors"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-400">
            <label className="flex items-center space-x-2 cursor-pointer">
              <input
                type="checkbox"
                defaultChecked
                className="rounded border-slate-700 bg-slate-800 text-blue-600 focus:ring-blue-500"
              />
              <span>Remember me</span>
            </label>
            <span className="text-blue-400 hover:underline cursor-pointer">Forgot password?</span>
          </div>

          <Button
            type="submit"
            disabled={isSubmitting}
            variant="primary"
            className="w-full h-10 text-sm font-bold shadow-xs flex items-center justify-center space-x-2"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Authenticating...</span>
              </>
            ) : (
              <>
                <span>Sign In as {roleSelection === 'admin' ? 'Administrator' : 'Staff'}</span>
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </Button>

          <p className="text-center text-[11px] text-slate-500 pt-1">
            InventIQ Auth • Secured with JWT & bcrypt
          </p>
        </form>
      </CardContent>
    </Card>
  );
}
