import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Sun,
  Moon,
  Monitor,
  Lock,
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
} from 'lucide-react';
import authService from '@/services/authService';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';

const THEME_OPTIONS = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
];

export function StaffSettingsPage() {
  const { setTheme } = useTheme();
  const { logout } = useAuth();
  const navigate = useNavigate();

  const [selectedTheme, setSelectedTheme] = useState('system');
  const [compactView, setCompactView] = useState(false);
  const [prefSaving, setPrefSaving] = useState(false);
  const [prefMessage, setPrefMessage] = useState(null);
  const [prefError, setPrefError] = useState(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [pwSaving, setPwSaving] = useState(false);
  const [pwError, setPwError] = useState(null);
  const [pwSuccess, setPwSuccess] = useState(null);

  useEffect(() => {
    let active = true;
    authService
      .getAccountSettings()
      .then((res) => {
        if (!active || !res.success || !res.data?.preferences) return;
        const { theme: savedTheme, compactView: savedCompact } = res.data.preferences;
        if (savedTheme) {
          setSelectedTheme(savedTheme);
        }
        setCompactView(Boolean(savedCompact));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleThemeSelect = async (mode) => {
    setSelectedTheme(mode);
    setTheme(mode);
    setPrefMessage(null);
    setPrefError(null);
    setPrefSaving(true);
    try {
      const res = await authService.updateAccountSettings({ theme: mode });
      if (res.success) {
        setPrefMessage('Appearance preference saved.');
      } else {
        setPrefError(res.message || 'Unable to save theme preference.');
      }
    } catch (err) {
      setPrefError(err.response?.data?.message || 'Unable to save theme preference.');
    } finally {
      setPrefSaving(false);
    }
  };

  const handleCompactToggle = async () => {
    const nextValue = !compactView;
    setCompactView(nextValue);
    setPrefMessage(null);
    setPrefError(null);
    setPrefSaving(true);
    try {
      const res = await authService.updateAccountSettings({ compactView: nextValue });
      if (res.success) {
        setPrefMessage('Personal preference saved.');
      } else {
        setPrefError(res.message || 'Unable to save preference.');
      }
    } catch (err) {
      setPrefError(err.response?.data?.message || 'Unable to save preference.');
    } finally {
      setPrefSaving(false);
    }
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    if (pwSaving) return;
    setPwError(null);
    setPwSuccess(null);

    if (!currentPassword) {
      setPwError('Current password is required.');
      return;
    }
    if (newPassword.length < 12) {
      setPwError('New password must be at least 12 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError('Password confirmation does not match.');
      return;
    }

    setPwSaving(true);
    try {
      const res = await authService.changeAccountPassword({
        currentPassword,
        newPassword,
        confirmPassword,
      });
      if (res.success) {
        setPwSuccess('Password updated. All active sessions have been signed out.');
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
        await logout();
        navigate('/login', { replace: true });
      } else {
        setPwError(res.message || 'Unable to update password.');
      }
    } catch (err) {
      setPwError(err.response?.data?.message || 'Unable to update password.');
    } finally {
      setPwSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-semibold text-foreground tracking-tight">
          Personal Settings
        </h1>
        <p className="text-xs sm:text-sm text-muted-foreground mt-1">
          Configure your personal display preferences and account security.
        </p>
      </div>

      {/* Personal Preferences */}
      <Card className="border-border bg-surface shadow-[var(--iq-shadow-sm)]">
        <CardHeader>
          <CardTitle className="text-base font-semibold text-foreground">Appearance</CardTitle>
          <CardDescription className="text-xs text-muted-foreground">
            Choose light, dark, or system theme for your personal workspace.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {prefError && (
            <div
              role="alert"
              className="p-3 rounded-[6px] bg-[var(--iq-destructive-bg)] border border-[var(--iq-destructive-border)] text-[var(--iq-destructive)] text-xs flex items-center gap-2"
            >
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{prefError}</span>
            </div>
          )}
          {prefMessage && (
            <div
              role="status"
              className="p-3 rounded-[6px] bg-primary/10 border border-primary/20 text-primary text-xs flex items-center gap-2"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{prefMessage}</span>
            </div>
          )}

          <div className="grid grid-cols-3 gap-2.5" role="radiogroup" aria-label="Theme mode">
            {THEME_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const active = selectedTheme === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  disabled={prefSaving}
                  onClick={() => handleThemeSelect(opt.value)}
                  className={`p-3 rounded-[8px] border text-left flex items-center gap-2 transition-colors ${
                    active
                      ? 'border-primary bg-primary/10 text-primary font-semibold'
                      : 'border-border bg-background text-foreground hover:border-primary/50'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="text-xs">{opt.label}</span>
                </button>
              );
            })}
          </div>

          <label className="flex items-center justify-between gap-3 pt-2 cursor-pointer">
            <div>
              <div className="text-xs font-medium text-foreground">Compact spacing</div>
              <div className="text-[11px] text-muted-foreground">
                Use tighter spacing across your personal account views.
              </div>
            </div>
            <input
              type="checkbox"
              checked={compactView}
              disabled={prefSaving}
              onChange={handleCompactToggle}
              className="h-4 w-4 accent-primary"
            />
          </label>
        </CardContent>
      </Card>

      {/* Account Security / Password Change */}
      <Card className="border-border bg-surface shadow-[var(--iq-shadow-sm)]">
        <CardHeader>
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-primary" aria-hidden="true" />
            <CardTitle className="text-base font-semibold text-foreground">Account Security</CardTitle>
          </div>
          <CardDescription className="text-xs text-muted-foreground">
            Update your password. Changing your password signs out all active sessions.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {pwError && (
            <div
              role="alert"
              className="mb-4 p-3 rounded-[6px] bg-[var(--iq-destructive-bg)] border border-[var(--iq-destructive-border)] text-[var(--iq-destructive)] text-xs flex items-center gap-2"
            >
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{pwError}</span>
            </div>
          )}
          {pwSuccess && (
            <div
              role="status"
              className="mb-4 p-3 rounded-[6px] bg-primary/10 border border-primary/20 text-primary text-xs flex items-center gap-2"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{pwSuccess}</span>
            </div>
          )}

          <form onSubmit={handlePasswordChange} className="space-y-3.5 max-w-md">
            <div>
              <label htmlFor="sec-current-pw" className="block text-xs font-medium text-foreground mb-1">
                Current Password
              </label>
              <Input
                id="sec-current-pw"
                type={showPasswords ? 'text' : 'password'}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
              />
            </div>

            <div>
              <label htmlFor="sec-new-pw" className="block text-xs font-medium text-foreground mb-1">
                New Password
              </label>
              <div className="relative">
                <Input
                  id="sec-new-pw"
                  type={showPasswords ? 'text' : 'password'}
                  placeholder="Minimum 12 characters"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPasswords((v) => !v)}
                  aria-label={showPasswords ? 'Hide passwords' : 'Show passwords'}
                  className="absolute right-2.5 top-2.5 text-muted-foreground hover:text-foreground"
                >
                  {showPasswords ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="sec-confirm-pw" className="block text-xs font-medium text-foreground mb-1">
                Confirm New Password
              </label>
              <Input
                id="sec-confirm-pw"
                type={showPasswords ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
              />
            </div>

            <Button type="submit" disabled={pwSaving}>
              {pwSaving ? 'Updating Password...' : 'Update Password'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
