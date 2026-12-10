import React, { useCallback, useEffect, useState } from 'react';
import { Settings, Save, Lock } from 'lucide-react';
import platformService from '@/services/platformService';
import { Button } from '@/components/ui/Button';

export function PlatformSettingsPage() {
  const [form, setForm] = useState({
    platformName: 'InventIQ',
    allowCompanyRegistration: true,
    allowStaffRegistration: true,
    requireEmailVerification: true,
    requireSuperAdminMfa: true,
    connectionRequestExpiryHours: 72,
    maintenanceMode: false,
    maintenanceMessage: 'InventIQ is undergoing scheduled maintenance. Business operations are temporarily paused.',
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await platformService.getSettings();
      const data = res?.data?.settings || res?.settings || res?.data || res;
      if (data) {
        setForm({
          platformName: data.platformName || 'InventIQ',
          allowCompanyRegistration: Boolean(data.allowCompanyRegistration),
          allowStaffRegistration: Boolean(data.allowStaffRegistration),
          requireEmailVerification: Boolean(data.requireEmailVerification),
          requireSuperAdminMfa: true,
          connectionRequestExpiryHours: Number(data.connectionRequestExpiryHours || 72),
          maintenanceMode: Boolean(data.maintenanceMode),
          maintenanceMessage:
            data.maintenanceMessage ||
            'InventIQ is undergoing scheduled maintenance. Business operations are temporarily paused.',
        });
      }
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Failed to load settings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      await platformService.updateSettings({
        platformName: form.platformName,
        allowCompanyRegistration: form.allowCompanyRegistration,
        allowStaffRegistration: form.allowStaffRegistration,
        connectionRequestExpiryHours: Number(form.connectionRequestExpiryHours),
        maintenanceMode: form.maintenanceMode,
        maintenanceMessage: form.maintenanceMessage,
      });
      setSuccess('Platform settings updated and recorded in audit log.');
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-sm text-muted-foreground">Loading settings...</div>;
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Platform Settings</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Configure global SaaS registration policies, request expiry, and maintenance controls.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-[8px] border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 p-3 text-sm text-red-700 dark:text-red-300"
        >
          {error}
        </div>
      )}
      {success && (
        <div
          role="status"
          className="rounded-[8px] border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 p-3 text-sm text-emerald-700 dark:text-emerald-300"
        >
          {success}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="rounded-[8px] border border-border bg-surface p-5 space-y-5"
      >
        <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <Settings className="h-4 w-4 text-primary" />
          Global Governance Controls
        </div>

        <div>
          <label htmlFor="platformName" className="block text-xs font-medium text-foreground mb-1">
            Platform Display Name
          </label>
          <input
            id="platformName"
            type="text"
            value={form.platformName}
            onChange={(e) => setForm((f) => ({ ...f, platformName: e.target.value }))}
            className="w-full h-9 px-3 rounded-[6px] border border-border bg-background text-sm text-foreground"
            required
          />
        </div>

        <div className="space-y-3 pt-2 border-t border-border">
          <label className="flex items-center justify-between gap-3 cursor-pointer">
            <div>
              <div className="text-sm font-medium text-foreground">Allow Company Registration</div>
              <div className="text-xs text-muted-foreground">
                Permit new business owners to register Company Admin accounts.
              </div>
            </div>
            <input
              type="checkbox"
              checked={form.allowCompanyRegistration}
              onChange={(e) =>
                setForm((f) => ({ ...f, allowCompanyRegistration: e.target.checked }))
              }
              className="h-4 w-4 accent-primary"
            />
          </label>

          <label className="flex items-center justify-between gap-3 cursor-pointer">
            <div>
              <div className="text-sm font-medium text-foreground">Allow Staff Registration</div>
              <div className="text-xs text-muted-foreground">
                Permit independent Staff users to create personal accounts.
              </div>
            </div>
            <input
              type="checkbox"
              checked={form.allowStaffRegistration}
              onChange={(e) => setForm((f) => ({ ...f, allowStaffRegistration: e.target.checked }))}
              className="h-4 w-4 accent-primary"
            />
          </label>

          <div className="rounded-[6px] border border-border bg-muted/40 p-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-foreground">
              <Lock className="h-4 w-4 text-primary shrink-0" />
              <span>
                <strong>Require Email Verification:</strong> Permanently enforced before company onboarding or staff connection.
              </span>
            </div>
            <span className="text-[11px] font-semibold text-primary shrink-0">Locked ON</span>
          </div>

          <label className="flex items-center justify-between gap-3 cursor-pointer">
            <div>
              <div className="text-sm font-medium text-foreground">Maintenance Mode</div>
              <div className="text-xs text-muted-foreground">
                Pause company business operations and new registrations while preserving Super Admin and personal account access.
              </div>
            </div>
            <input
              type="checkbox"
              checked={form.maintenanceMode}
              onChange={(e) => setForm((f) => ({ ...f, maintenanceMode: e.target.checked }))}
              className="h-4 w-4 accent-primary"
            />
          </label>

          <div>
            <label htmlFor="maintenanceMessage" className="block text-xs font-medium text-foreground mb-1">
              Maintenance Message
            </label>
            <input
              id="maintenanceMessage"
              type="text"
              maxLength={300}
              value={form.maintenanceMessage}
              onChange={(e) => setForm((f) => ({ ...f, maintenanceMessage: e.target.value }))}
              className="w-full h-9 px-3 rounded-[6px] border border-border bg-background text-sm text-foreground"
            />
          </div>
        </div>

        <div className="pt-2 border-t border-border">
          <label
            htmlFor="connectionRequestExpiryHours"
            className="block text-xs font-medium text-foreground mb-1"
          >
            Connection Request Expiry (hours)
          </label>
          <input
            id="connectionRequestExpiryHours"
            type="number"
            min={1}
            max={720}
            value={form.connectionRequestExpiryHours}
            onChange={(e) =>
              setForm((f) => ({ ...f, connectionRequestExpiryHours: e.target.value }))
            }
            className="w-40 h-9 px-3 rounded-[6px] border border-border bg-background text-sm text-foreground"
            required
          />
        </div>

        <div className="rounded-[6px] border border-border bg-muted/40 p-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-foreground">
            <Lock className="h-4 w-4 text-primary shrink-0" />
            <span>
              <strong>Mandatory Super Admin MFA:</strong> Permanently enforced and cannot be
              disabled.
            </span>
          </div>
          <span className="text-[11px] font-semibold text-primary">Locked ON</span>
        </div>

        <div className="flex justify-end">
          <Button type="submit" disabled={saving}>
            <Save className="h-4 w-4 mr-1.5" />
            {saving ? 'Saving...' : 'Save Settings'}
          </Button>
        </div>
      </form>
    </div>
  );
}
