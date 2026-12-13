import React, { useEffect, useState } from 'react';
import { ShieldCheck, KeyRound, RefreshCw, Copy, Check, UserCog } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import authService from '@/services/authService';
import platformService from '@/services/platformService';
import { Button } from '@/components/ui/Button';

export function PlatformProfilePage() {
  const { user, refreshUser } = useAuth();

  const [fullName, setFullName] = useState(user?.fullName || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMsg, setProfileMsg] = useState('');
  const [profileError, setProfileError] = useState('');

  const [securityStatus, setSecurityStatus] = useState(null);
  const [loadingSecurity, setLoadingSecurity] = useState(true);
  const [regenPassword, setRegenPassword] = useState('');
  const [regenTotp, setRegenTotp] = useState('');
  const [regenConfirm, setRegenConfirm] = useState(false);
  const [newRecoveryCodes, setNewRecoveryCodes] = useState(null);
  const [regenError, setRegenError] = useState('');
  const [regenerating, setRegenerating] = useState(false);
  const [copiedCodes, setCopiedCodes] = useState(false);

  const loadSecurity = async () => {
    setLoadingSecurity(true);
    try {
      const res = await authService.getPlatformSecurityStatus();
      setSecurityStatus(res?.data || null);
    } catch {
      setSecurityStatus(null);
    } finally {
      setLoadingSecurity(false);
    }
  };

  useEffect(() => {
    loadSecurity();
  }, []);

  useEffect(() => {
    if (user) {
      setFullName(user.fullName || '');
      setPhone(user.phone || '');
    }
  }, [user]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (profileSaving) return;
    setProfileSaving(true);
    setProfileError('');
    setProfileMsg('');
    try {
      await platformService.updateProfile({ fullName, phone });
      await refreshUser();
      setProfileMsg('Super Admin profile updated.');
    } catch (err) {
      setProfileError(err?.response?.data?.message || err?.message || 'Unable to update profile.');
    } finally {
      setProfileSaving(false);
    }
  };

  const handleRegenerateCodes = async (e) => {
    e.preventDefault();
    if (regenerating) return;
    setRegenError('');
    if (!regenConfirm) {
      setRegenError('Confirm that regenerating recovery codes will invalidate all previous codes.');
      return;
    }
    setRegenerating(true);
    try {
      const res = await authService.regenerateMfaRecoveryCodes({
        currentPassword: regenPassword,
        code: regenTotp.trim(),
        confirm: true,
      });
      setNewRecoveryCodes(res?.data?.recoveryCodes || []);
      setRegenPassword('');
      setRegenTotp('');
      setRegenConfirm(false);
      await loadSecurity();
    } catch (err) {
      setRegenError(
        err?.response?.data?.message || err?.message || 'Unable to regenerate recovery codes.'
      );
    } finally {
      setRegenerating(false);
    }
  };

  const handleCopyCodes = async () => {
    if (!newRecoveryCodes?.length) return;
    try {
      await navigator.clipboard.writeText(newRecoveryCodes.join('\n'));
      setCopiedCodes(true);
      setTimeout(() => setCopiedCodes(false), 2000);
    } catch {
      // Fallback handled visually
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          My Profile & Account Security
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Manage your platform owner identity, MFA status, and single-use recovery codes.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Profile Form */}
        <form
          onSubmit={handleSaveProfile}
          className="rounded-[8px] border border-border bg-surface p-5 space-y-4"
        >
          <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <UserCog className="h-4 w-4 text-primary" />
            Owner Profile
          </div>
          {profileError && (
            <div className="text-xs text-red-600 dark:text-red-400">{profileError}</div>
          )}
          {profileMsg && (
            <div className="text-xs text-emerald-600 dark:text-emerald-400">{profileMsg}</div>
          )}
          <div>
            <label htmlFor="sa-email" className="block text-xs font-medium text-muted-foreground mb-1">
              Owner Email
            </label>
            <input
              id="sa-email"
              type="email"
              value={user?.email || ''}
              disabled
              className="w-full h-9 px-3 rounded-[6px] border border-border bg-muted/40 text-sm text-muted-foreground"
            />
          </div>
          <div>
            <label htmlFor="sa-name" className="block text-xs font-medium text-foreground mb-1">
              Full Name
            </label>
            <input
              id="sa-name"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
              className="w-full h-9 px-3 rounded-[6px] border border-border bg-background text-sm text-foreground"
            />
          </div>
          <div>
            <label htmlFor="sa-phone" className="block text-xs font-medium text-foreground mb-1">
              Phone (optional)
            </label>
            <input
              id="sa-phone"
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full h-9 px-3 rounded-[6px] border border-border bg-background text-sm text-foreground"
            />
          </div>
          <Button type="submit" disabled={profileSaving}>
            {profileSaving ? 'Saving...' : 'Save Profile'}
          </Button>
        </form>

        {/* MFA & Recovery Status */}
        <section className="rounded-[8px] border border-border bg-surface p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <ShieldCheck className="h-4 w-4 text-primary" />
              MFA & Security Status
            </div>
            <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
              {loadingSecurity ? 'Checking...' : securityStatus?.mfaEnabled ? 'MFA Active' : 'Pending'}
            </span>
          </div>

          {!loadingSecurity && securityStatus?.remainingRecoveryCodesCount === 0 && (
            <div
              role="alert"
              className="rounded-[6px] border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/30 p-3 text-xs text-red-700 dark:text-red-300"
            >
              <strong>Security Warning:</strong> You have 0 remaining single-use recovery codes. Regenerate recovery codes below immediately.
            </div>
          )}

          <dl className="space-y-2 text-xs">
            <div className="flex justify-between py-1 border-b border-border">
              <dt className="text-muted-foreground">Authentication Level</dt>
              <dd className="font-mono text-foreground">
                {securityStatus?.authenticationLevel || 'mfa_verified'}
              </dd>
            </div>
            <div className="flex justify-between py-1 border-b border-border">
              <dt className="text-muted-foreground">Remaining Recovery Codes</dt>
              <dd className="font-mono text-foreground">
                {securityStatus?.remainingRecoveryCodesCount ?? '—'}
              </dd>
            </div>
            <div className="flex justify-between py-1">
              <dt className="text-muted-foreground">Active Super Admin Sessions</dt>
              <dd className="font-mono text-foreground">
                {securityStatus?.activeSessionsCount ?? '—'}
              </dd>
            </div>
          </dl>

          <form onSubmit={handleRegenerateCodes} className="space-y-3 pt-3 border-t border-border">
            <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
              <KeyRound className="h-3.5 w-3.5 text-primary" />
              Regenerate Recovery Codes
            </div>
            {regenError && <div className="text-xs text-red-600 dark:text-red-400">{regenError}</div>}
            <input
              type="password"
              value={regenPassword}
              onChange={(e) => setRegenPassword(e.target.value)}
              placeholder="Current owner password"
              aria-label="Current owner password"
              required
              className="w-full h-9 px-3 rounded-[6px] border border-border bg-background text-sm text-foreground"
            />
            <input
              type="text"
              value={regenTotp}
              onChange={(e) => setRegenTotp(e.target.value)}
              placeholder="6-digit authenticator code"
              aria-label="6-digit authenticator code"
              required
              className="w-full h-9 px-3 rounded-[6px] border border-border bg-background text-sm text-foreground font-mono"
            />
            <label className="flex items-start gap-2 text-xs text-muted-foreground cursor-pointer">
              <input
                type="checkbox"
                checked={regenConfirm}
                onChange={(e) => setRegenConfirm(e.target.checked)}
                className="mt-0.5"
              />
              <span>I understand that regenerating recovery codes invalidates all previous codes.</span>
            </label>
            <Button type="submit" variant="outline" size="sm" disabled={regenerating}>
              <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${regenerating ? 'animate-spin' : ''}`} />
              {regenerating ? 'Regenerating...' : 'Regenerate Recovery Codes'}
            </Button>
          </form>

          {newRecoveryCodes?.length ? (
            <div className="rounded-[6px] border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                  Save your new recovery codes now
                </span>
                <button
                  type="button"
                  onClick={handleCopyCodes}
                  className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                >
                  {copiedCodes ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  {copiedCodes ? 'Copied' : 'Copy'}
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5 font-mono text-xs text-foreground">
                {newRecoveryCodes.map((code) => (
                  <div key={code} className="px-2 py-1 rounded bg-background border border-border">
                    {code}
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </section>
      </div>
    </div>
  );
}
