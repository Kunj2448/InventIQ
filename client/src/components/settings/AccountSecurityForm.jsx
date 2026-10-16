import React, { useState, useEffect } from 'react';
import { ShieldCheck, Lock, Save, Loader2, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';

export function AccountSecurityForm({
  settings,
  onSaveSecurityPolicies,
  onChangePassword,
  isLoading,
}) {
  // Password state
  const [passwordData, setPasswordData] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [passwordError, setPasswordError] = useState(null);

  // Security policies state
  const [securityData, setSecurityData] = useState({
    sessionTimeoutMinutes: 60,
    minPasswordLength: 8,
    maxLoginAttempts: 5,
  });

  useEffect(() => {
    if (settings) {
      setSecurityData({
        sessionTimeoutMinutes: settings.sessionTimeoutMinutes || 60,
        minPasswordLength: settings.minPasswordLength || 8,
        maxLoginAttempts: settings.maxLoginAttempts || 5,
      });
    }
  }, [settings]);

  const handlePasswordSubmit = (e) => {
    e.preventDefault();
    if (!passwordData.currentPassword) {
      setPasswordError('Current Password is required.');
      return;
    }
    if (!passwordData.newPassword || passwordData.newPassword.length < 6) {
      setPasswordError('New password must be at least 6 characters long.');
      return;
    }
    if (passwordData.newPassword !== passwordData.confirmPassword) {
      setPasswordError('New password and confirm password do not match.');
      return;
    }

    onChangePassword({
      currentPassword: passwordData.currentPassword,
      newPassword: passwordData.newPassword,
    });
    setPasswordData({ currentPassword: '', newPassword: '', confirmPassword: '' });
    setPasswordError(null);
  };

  const handleSecuritySubmit = (e) => {
    e.preventDefault();
    onSaveSecurityPolicies(securityData);
  };

  return (
    <div className="space-y-6 text-xs">
      {/* 1. Admin Change Password Card */}
      <form onSubmit={handlePasswordSubmit} className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-sm space-y-5">
        <div className="flex items-center space-x-3 border-b border-slate-100 pb-4">
          <div className="p-2 bg-amber-50 text-amber-600 rounded-xl">
            <Lock className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900">Change Admin Password</h3>
            <p className="text-xs text-slate-500">Update your primary administrator login credentials.</p>
          </div>
        </div>

        {passwordError && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-xl flex items-center space-x-2 text-red-600 text-xs font-medium">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{passwordError}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Input
            label="Current Password *"
            type="password"
            name="currentPassword"
            placeholder="••••••••"
            value={passwordData.currentPassword}
            onChange={(e) => {
              setPasswordData((p) => ({ ...p, currentPassword: e.target.value }));
              setPasswordError(null);
            }}
            required
          />

          <Input
            label="New Password *"
            type="password"
            name="newPassword"
            placeholder="Min 6 characters"
            value={passwordData.newPassword}
            onChange={(e) => {
              setPasswordData((p) => ({ ...p, newPassword: e.target.value }));
              setPasswordError(null);
            }}
            required
          />

          <Input
            label="Confirm New Password *"
            type="password"
            name="confirmPassword"
            placeholder="Re-enter new password"
            value={passwordData.confirmPassword}
            onChange={(e) => {
              setPasswordData((p) => ({ ...p, confirmPassword: e.target.value }));
              setPasswordError(null);
            }}
            required
          />
        </div>

        <div className="pt-3 border-t border-slate-100 flex items-center justify-end">
          <Button type="submit" variant="primary" disabled={isLoading}>
            {isLoading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                <span>Updating Password...</span>
              </>
            ) : (
              <>
                <Lock className="mr-2 h-4 w-4" />
                <span>Update Password</span>
              </>
            )}
          </Button>
        </div>
      </form>

      {/* 2. Security Policy Rules Card */}
      <form onSubmit={handleSecuritySubmit} className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-sm space-y-5">
        <div className="flex items-center space-x-3 border-b border-slate-100 pb-4">
          <div className="p-2 bg-red-50 text-red-600 rounded-xl">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900">Security & Session Policies</h3>
            <p className="text-xs text-slate-500">Configure idle session timeouts and login security rules.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block font-semibold text-slate-700 mb-1.5">Session Idle Timeout (Minutes)</label>
            <input
              type="number"
              min="5"
              max="480"
              value={securityData.sessionTimeoutMinutes}
              onChange={(e) => setSecurityData((s) => ({ ...s, sessionTimeoutMinutes: Number(e.target.value) }))}
              className="w-full h-10 px-3 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-bold focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1.5">Min Required Password Length</label>
            <input
              type="number"
              min="6"
              max="24"
              value={securityData.minPasswordLength}
              onChange={(e) => setSecurityData((s) => ({ ...s, minPasswordLength: Number(e.target.value) }))}
              className="w-full h-10 px-3 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-bold focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1.5">Max Failed Login Attempt Limit</label>
            <input
              type="number"
              min="3"
              max="10"
              value={securityData.maxLoginAttempts}
              onChange={(e) => setSecurityData((s) => ({ ...s, maxLoginAttempts: Number(e.target.value) }))}
              className="w-full h-10 px-3 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-bold focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100 flex items-center justify-end">
          <Button type="submit" variant="primary" disabled={isLoading}>
            {isLoading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                <span>Saving Policies...</span>
              </>
            ) : (
              <>
                <Save className="mr-2 h-4 w-4" />
                <span>Save Security Policies</span>
              </>
            )}
          </Button>
        </div>
      </form>
    </div>
  );
}
