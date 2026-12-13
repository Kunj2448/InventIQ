import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { UserCheck, KeyRound, LogOut, CheckCircle2, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import authService from '@/services/authService';
import { useToast } from '@/context/ToastContext';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { RecoveryCodesSection } from '@/components/account/RecoveryCodesSection';

export function AccountProfileSecurityPage() {
  const { user, workspace, logout, logoutAll, refreshUser } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [pwForm, setPwForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [pwSaving, setPwSaving] = useState(false);
  const [pwError, setPwError] = useState('');
  const [pwSuccess, setPwSuccess] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    if (pwSaving) return;
    setPwError('');
    setPwSuccess('');
    if (!pwForm.currentPassword) {
      setPwError('Current password is required.');
      return;
    }
    if (pwForm.newPassword.length < 12) {
      setPwError('New password must be at least 12 characters long.');
      return;
    }
    if (new TextEncoder().encode(pwForm.newPassword).length > 72) {
      setPwError('New password must not exceed 72 UTF-8 bytes.');
      return;
    }
    if (pwForm.newPassword !== pwForm.confirmPassword) {
      setPwError('Passwords do not match.');
      return;
    }
    setPwSaving(true);
    try {
      await authService.changeAccountPassword({
        currentPassword: pwForm.currentPassword,
        newPassword: pwForm.newPassword,
        confirmPassword: pwForm.confirmPassword,
      });
      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setPwSuccess('Password updated. All active sessions have been revoked.');
      showToast('Password updated. Please sign in again.', 'success');
      await refreshUser?.();
    } catch (err) {
      setPwError(err?.response?.data?.message || err?.message || 'Unable to change password.');
    } finally {
      setPwSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          My Profile &amp; Security
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Personal account identity and security controls, separate from{' '}
          {workspace?.companyName || 'company'} business settings.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="border-border bg-surface">
          <CardHeader>
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <UserCheck className="h-4 w-4 text-primary" />
              Personal Identity
            </CardTitle>
            <CardDescription className="text-xs">
              Verified account details used across InventIQ.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="flex justify-between py-1.5 border-b border-border">
              <span className="text-muted-foreground">Full Name</span>
              <span className="font-medium text-foreground">{user?.fullName || '—'}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-border">
              <span className="text-muted-foreground">Email Address</span>
              <span className="font-medium text-foreground">{user?.email || '—'}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-border">
              <span className="text-muted-foreground">Email Verification</span>
              <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                <CheckCircle2 className="h-3.5 w-3.5" /> Verified
              </span>
            </div>
            <div className="flex justify-between py-1.5">
              <span className="text-muted-foreground">Active Company Role</span>
              <span className="font-medium text-foreground">
                {workspace?.companyRole === 'company_admin' ? 'Company Admin' : 'Staff'}
              </span>
            </div>
            <div className="pt-3 flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={async () => {
                  await logout();
                  navigate('/login', { replace: true, state: null });
                }}
              >
                <LogOut className="h-3.5 w-3.5 mr-1.5" />
                Sign Out
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={async () => {
                  await logoutAll();
                  navigate('/login', { replace: true, state: null });
                }}
              >
                Sign Out All Devices
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card className="border-border bg-surface">
          <CardHeader>
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-primary" />
              Change Password
            </CardTitle>
            <CardDescription className="text-xs">
              Updating your password invalidates other active sessions.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handlePasswordChange} className="space-y-3">
              {pwError && (
                <div role="alert" className="text-xs text-red-600 dark:text-red-400">
                  {pwError}
                </div>
              )}
              {pwSuccess && (
                <div role="status" className="text-xs text-emerald-700 dark:text-emerald-400">
                  {pwSuccess}
                </div>
              )}
              <div>
                <label
                  htmlFor="acct-cur-pw"
                  className="block text-xs font-medium text-foreground mb-1"
                >
                  Current Password
                </label>
                <div className="relative">
                  <input
                    id="acct-cur-pw"
                    type={showPasswords ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={pwForm.currentPassword}
                    onChange={(e) => setPwForm((f) => ({ ...f, currentPassword: e.target.value }))}
                    required
                    className="w-full h-9 px-3 pr-9 rounded-[6px] border border-border bg-background text-sm text-foreground"
                  />
                  <button
                    type="button"
                    aria-label={showPasswords ? 'Hide passwords' : 'Show passwords'}
                    onClick={() => setShowPasswords((v) => !v)}
                    className="absolute right-2 top-1.5 min-w-6 min-h-6 flex items-center justify-center text-muted-foreground hover:text-foreground"
                  >
                    {showPasswords ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              <div>
                <label
                  htmlFor="acct-new-pw"
                  className="block text-xs font-medium text-foreground mb-1"
                >
                  New Password
                </label>
                <input
                  id="acct-new-pw"
                  type={showPasswords ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={pwForm.newPassword}
                  onChange={(e) => setPwForm((f) => ({ ...f, newPassword: e.target.value }))}
                  placeholder="Minimum 12 characters"
                  required
                  className="w-full h-9 px-3 rounded-[6px] border border-border bg-background text-sm text-foreground"
                />
              </div>
              <div>
                <label
                  htmlFor="acct-conf-pw"
                  className="block text-xs font-medium text-foreground mb-1"
                >
                  Confirm New Password
                </label>
                <input
                  id="acct-conf-pw"
                  type={showPasswords ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={pwForm.confirmPassword}
                  onChange={(e) => setPwForm((f) => ({ ...f, confirmPassword: e.target.value }))}
                  required
                  className="w-full h-9 px-3 rounded-[6px] border border-border bg-background text-sm text-foreground"
                />
              </div>
              <Button type="submit" size="sm" disabled={pwSaving}>
                {pwSaving ? 'Updating...' : 'Update Password'}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
      <RecoveryCodesSection />
    </div>
  );
}
