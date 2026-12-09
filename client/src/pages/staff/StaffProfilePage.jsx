import React, { useState, useEffect, useCallback } from 'react';
import {
  User as UserIcon,
  Mail,
  Phone,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import authService from '@/services/authService';
import { useAuth } from '@/context/AuthContext';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';

export function StaffProfilePage() {
  const { refreshUser } = useAuth();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authService.getAccountProfile();
      if (res.success && res.data?.profile) {
        setProfile(res.data.profile);
        setFullName(res.data.profile.fullName || '');
        setPhone(res.data.profile.phone || '');
      } else {
        setError(res.message || 'Unable to load personal profile.');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to load personal profile.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const hasUnsavedChanges =
    Boolean(profile) &&
    (fullName.trim() !== (profile.fullName || '') || phone.trim() !== (profile.phone || ''));

  const handleCancel = () => {
    setEditing(false);
    setError(null);
    setSuccess(null);
    if (profile) {
      setFullName(profile.fullName || '');
      setPhone(profile.phone || '');
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (saving) return;
    setError(null);
    setSuccess(null);

    if (fullName.trim().length < 2) {
      setError('Full name must be at least 2 characters.');
      return;
    }

    setSaving(true);
    try {
      const res = await authService.updateAccountProfile({
        fullName: fullName.trim(),
        phone: phone.trim(),
      });
      if (res.success && res.data?.profile) {
        setProfile(res.data.profile);
        setFullName(res.data.profile.fullName || '');
        setPhone(res.data.profile.phone || '');
        setEditing(false);
        setSuccess('Personal profile updated successfully.');
        await refreshUser();
      } else {
        setError(res.message || 'Unable to update profile.');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to update profile.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="py-12 flex items-center justify-center gap-2 text-xs text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />
        <span>Loading personal profile...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-foreground tracking-tight">
            My Profile
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground mt-1">
            Manage your personal InventIQ identity details.
          </p>
        </div>
        {!editing && profile && (
          <Button type="button" variant="outline" size="sm" onClick={() => setEditing(true)}>
            Edit Profile
          </Button>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="p-3 rounded-[6px] bg-[var(--iq-destructive-bg)] border border-[var(--iq-destructive-border)] text-[var(--iq-destructive)] text-xs flex items-center gap-2"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div
          role="status"
          className="p-3 rounded-[6px] bg-primary/10 border border-primary/20 text-primary text-xs flex items-center gap-2"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{success}</span>
        </div>
      )}

      <Card className="border-border bg-surface shadow-[var(--iq-shadow-sm)]">
        <CardHeader>
          <CardTitle className="text-base font-semibold text-foreground">
            Personal Information
          </CardTitle>
          <CardDescription className="text-xs text-muted-foreground">
            Your email address is verified and read-only.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="staff-profile-name" className="block text-xs font-medium text-foreground mb-1">
                  Full Name
                </label>
                <div className="relative">
                  <UserIcon className="h-4 w-4 text-muted-foreground absolute left-3 top-2.5" aria-hidden="true" />
                  <Input
                    id="staff-profile-name"
                    className="pl-9"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    disabled={!editing}
                    required
                  />
                </div>
              </div>

              <div>
                <label htmlFor="staff-profile-email" className="block text-xs font-medium text-foreground mb-1">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="h-4 w-4 text-muted-foreground absolute left-3 top-2.5" aria-hidden="true" />
                  <Input
                    id="staff-profile-email"
                    className="pl-9"
                    value={profile?.email || ''}
                    disabled
                    readOnly
                  />
                </div>
              </div>

              <div>
                <label htmlFor="staff-profile-phone" className="block text-xs font-medium text-foreground mb-1">
                  Mobile Number
                </label>
                <div className="relative">
                  <Phone className="h-4 w-4 text-muted-foreground absolute left-3 top-2.5" aria-hidden="true" />
                  <Input
                    id="staff-profile-phone"
                    className="pl-9"
                    placeholder="Optional mobile number"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    disabled={!editing}
                  />
                </div>
              </div>

              <div>
                <span className="block text-xs font-medium text-foreground mb-1">
                  Account Type
                </span>
                <div className="h-9 px-3 rounded-[6px] border border-border bg-background flex items-center text-xs text-foreground capitalize">
                  {profile?.accountType || 'staff'}
                </div>
              </div>

              <div>
                <span className="block text-xs font-medium text-foreground mb-1">
                  Email Verification Status
                </span>
                <div className="h-9 px-3 rounded-[6px] border border-border bg-background flex items-center gap-1.5 text-xs text-primary font-medium">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{profile?.emailVerified ? 'Verified' : 'Unverified'}</span>
                </div>
              </div>

              <div>
                <span className="block text-xs font-medium text-foreground mb-1">
                  Company Connection Status
                </span>
                <div className="h-9 px-3 rounded-[6px] border border-border bg-background flex items-center text-xs text-amber-800 dark:text-amber-400 font-medium">
                  {profile?.connectionStatus === 'connected'
                    ? 'Connected'
                    : profile?.connectionStatus === 'pending'
                      ? 'Connection Pending'
                      : 'Not connected'}
                </div>
              </div>
            </div>

            {editing && (
              <div className="flex flex-wrap items-center gap-2.5 pt-2">
                <Button type="submit" disabled={saving || !hasUnsavedChanges}>
                  {saving ? 'Saving...' : 'Save Changes'}
                </Button>
                <Button type="button" variant="outline" onClick={handleCancel} disabled={saving}>
                  Cancel
                </Button>
                {hasUnsavedChanges && (
                  <span className="text-xs text-muted-foreground">You have unsaved changes.</span>
                )}
              </div>
            )}
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
