import React, { useState, useEffect, useCallback } from 'react';
import { SkeletonCard } from '@/components/ui/Skeleton';
import { ErrorCard } from '@/components/common/ErrorCard';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select, Switch, Textarea } from '@/components/ui/FormControls';
import { NumberInput } from '@/components/ui/NumberInput';
import { FormSection } from '@/components/ui/FormSection';
import { InlineAlert } from '@/components/ui/InlineAlert';
import { useTheme } from '@/context/ThemeContext';
import { useToast } from '@/context/ToastContext';
import settingService from '@/services/settingService';

const SECTIONS = [
  { id: 'business', label: 'Business Profile', desc: 'Store identity, contact, and address' },
  { id: 'regional', label: 'Currency & Timezone', desc: 'Regional currency and timezone defaults' },
  { id: 'invoice', label: 'Invoice & Receipts', desc: 'Document prefixes and receipt footer' },
  { id: 'preferences', label: 'System Preferences', desc: 'Appearance and display defaults' },
  { id: 'security', label: 'Account & Security', desc: 'Password and session policies' },
];

export function SettingsPage() {
  const { setTheme } = useTheme();
  const { showToast } = useToast();

  const [activeSection, setActiveSection] = useState('business');
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const [profile, setProfile] = useState({
    businessName: '',
    ownerName: '',
    email: '',
    phone: '',
    gstNumber: '',
    address: '',
    city: '',
    state: '',
    country: 'India',
    postalCode: '',
    currency: 'INR',
    currencySymbol: '₹',
    timeZone: 'Asia/Kolkata',
  });

  const [invoice, setInvoice] = useState({
    invoicePrefix: 'INV-',
    startingInvoiceNumber: 1001,
    purchasePrefix: 'PO-',
    invoiceFooter: '',
    showLogoOnInvoice: true,
  });

  const [prefs, setPrefs] = useState({
    dateFormat: 'DD/MM/YYYY',
    timeFormat: '12h',
    theme: 'light',
    pageSize: 10,
  });

  const [security, setSecurity] = useState({
    sessionTimeoutMinutes: 60,
    minPasswordLength: 8,
    maxLoginAttempts: 5,
  });

  const [pwForm, setPwForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [pwError, setPwError] = useState('');

  const hydrate = (s) => {
    if (!s) return;
    setProfile({
      businessName: s.businessName || '',
      ownerName: s.ownerName || '',
      email: s.email || '',
      phone: s.phone || '',
      gstNumber: s.gstNumber || '',
      address: s.address || '',
      city: s.city || '',
      state: s.state || '',
      country: s.country || 'India',
      postalCode: s.postalCode || '',
      currency: s.currency || 'INR',
      currencySymbol: s.currencySymbol || '₹',
      timeZone: s.timeZone || 'Asia/Kolkata',
    });
    setInvoice({
      invoicePrefix: s.invoicePrefix || 'INV-',
      startingInvoiceNumber: s.startingInvoiceNumber || 1001,
      purchasePrefix: s.purchasePrefix || 'PO-',
      invoiceFooter: s.invoiceFooter || '',
      showLogoOnInvoice: s.showLogoOnInvoice !== undefined ? s.showLogoOnInvoice : true,
    });
    setPrefs({
      dateFormat: s.dateFormat || 'DD/MM/YYYY',
      timeFormat: s.timeFormat || '12h',
      theme: s.theme || 'light',
      pageSize: s.pageSize || 10,
    });
    setSecurity({
      sessionTimeoutMinutes: s.sessionTimeoutMinutes || 60,
      minPasswordLength: s.minPasswordLength || 8,
      maxLoginAttempts: s.maxLoginAttempts || 5,
    });
  };

  const fetchSettings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await settingService.getSettings();
      if (res?.success && res.data?.settings) {
        setSettings(res.data.settings);
        hydrate(res.data.settings);
      } else {
        throw new Error(res?.message || 'Failed to load system settings');
      }
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Error fetching system settings');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await settingService.updateBusinessProfile(profile);
      if (res?.success && res.data?.settings) {
        setSettings(res.data.settings);
        hydrate(res.data.settings);
        window.dispatchEvent(
          new CustomEvent('inventiq:settings-updated', { detail: res.data.settings })
        );
        showToast({ title: 'Saved', message: 'Business settings updated.', variant: 'success' });
      }
    } catch (err) {
      showToast({
        title: 'Save failed',
        message: err?.response?.data?.message || err?.message || 'Error updating settings',
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveInvoice = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await settingService.updateInvoiceSettings(invoice);
      if (res?.success && res.data?.settings) {
        setSettings(res.data.settings);
        hydrate(res.data.settings);
        showToast({ title: 'Saved', message: 'Invoice & receipt preferences updated.', variant: 'success' });
      }
    } catch (err) {
      showToast({
        title: 'Save failed',
        message: err?.response?.data?.message || err?.message || 'Error updating invoice settings',
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSavePrefs = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await settingService.updatePreferences(prefs);
      if (res?.success && res.data?.settings) {
        setSettings(res.data.settings);
        hydrate(res.data.settings);
        if (prefs.theme === 'light' || prefs.theme === 'dark' || prefs.theme === 'system') {
          setTheme(prefs.theme);
        }
        showToast({ title: 'Saved', message: 'System preferences updated.', variant: 'success' });
      }
    } catch (err) {
      showToast({
        title: 'Save failed',
        message: err?.response?.data?.message || err?.message || 'Error updating preferences',
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSecurity = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await settingService.updateSecuritySettings(security);
      if (res?.success && res.data?.settings) {
        setSettings(res.data.settings);
        hydrate(res.data.settings);
        showToast({ title: 'Saved', message: 'Security policies updated.', variant: 'success' });
      }
    } catch (err) {
      showToast({
        title: 'Save failed',
        message: err?.response?.data?.message || err?.message || 'Error updating security policies',
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPwError('');
    if (!pwForm.currentPassword) {
      setPwError('Current password is required.');
      return;
    }
    const minLen = Number(security.minPasswordLength) || 8;
    if (!pwForm.newPassword || pwForm.newPassword.length < minLen) {
      setPwError(`New password must be at least ${minLen} characters.`);
      return;
    }
    if (pwForm.newPassword !== pwForm.confirmPassword) {
      setPwError('New password and confirmation do not match.');
      return;
    }
    setSaving(true);
    try {
      const res = await settingService.changeAdminPassword({
        currentPassword: pwForm.currentPassword,
        newPassword: pwForm.newPassword,
      });
      if (res?.success) {
        setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
        showToast({ title: 'Password updated', message: 'Admin password changed.', variant: 'success' });
      } else {
        throw new Error(res?.message || 'Failed to change password');
      }
    } catch (err) {
      setPwError(err?.response?.data?.message || err?.message || 'Unable to change password.');
    } finally {
      setSaving(false);
    }
  };

  if (loading && !settings) {
    return (
      <div className="max-w-5xl mx-auto space-y-4">
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  }

  if (error && !settings) {
    return (
      <div className="max-w-5xl mx-auto">
        <ErrorCard title="Failed to load settings" message={error} onRetry={fetchSettings} />
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-foreground">Settings</h1>
        <p className="text-xs text-muted-foreground mt-0.5">
          Configure store identity, invoice numbering, regional defaults, and account security.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Section Navigation Rail */}
        <nav
          aria-label="Settings sections"
          className="lg:col-span-3 rounded-[8px] border border-border bg-surface p-2 flex lg:flex-col gap-1 overflow-x-auto"
        >
          {SECTIONS.map((s) => {
            const active = activeSection === s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setActiveSection(s.id)}
                className={`text-left px-3 py-2 rounded-[5px] text-xs transition-colors cursor-pointer shrink-0 lg:shrink ${
                  active
                    ? 'bg-accent text-accent-foreground font-semibold'
                    : 'text-muted-foreground hover:text-foreground hover:bg-surface-hover font-medium'
                }`}
              >
                <div>{s.label}</div>
                <div className="hidden lg:block text-[11px] font-normal text-muted-foreground mt-0.5">
                  {s.desc}
                </div>
              </button>
            );
          })}
        </nav>

        {/* Active Settings Content */}
        <div className="lg:col-span-9">
          {activeSection === 'business' && (
            <form onSubmit={handleSaveProfile} className="space-y-5">
              <FormSection title="Store Identity" description="Displayed in navigation, receipts, and printed documents.">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input
                    label="Business Name"
                    required
                    value={profile.businessName}
                    onChange={(e) => setProfile((p) => ({ ...p, businessName: e.target.value }))}
                  />
                  <Input
                    label="Owner / Primary Contact"
                    value={profile.ownerName}
                    onChange={(e) => setProfile((p) => ({ ...p, ownerName: e.target.value }))}
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <Input
                    label="Business Email"
                    type="email"
                    value={profile.email}
                    onChange={(e) => setProfile((p) => ({ ...p, email: e.target.value }))}
                  />
                  <Input
                    label="Phone"
                    value={profile.phone}
                    onChange={(e) => setProfile((p) => ({ ...p, phone: e.target.value }))}
                  />
                  <Input
                    label="Tax / GST Registration"
                    value={profile.gstNumber}
                    onChange={(e) => setProfile((p) => ({ ...p, gstNumber: e.target.value.toUpperCase() }))}
                    className="font-mono uppercase"
                  />
                </div>
              </FormSection>

              <FormSection title="Store Address" description="Physical retail store address printed on customer receipts.">
                <Input
                  label="Street Address"
                  value={profile.address}
                  onChange={(e) => setProfile((p) => ({ ...p, address: e.target.value }))}
                />
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  <Input
                    label="City"
                    value={profile.city}
                    onChange={(e) => setProfile((p) => ({ ...p, city: e.target.value }))}
                  />
                  <Input
                    label="State"
                    value={profile.state}
                    onChange={(e) => setProfile((p) => ({ ...p, state: e.target.value }))}
                  />
                  <Input
                    label="Postal Code"
                    value={profile.postalCode}
                    onChange={(e) => setProfile((p) => ({ ...p, postalCode: e.target.value }))}
                    className="font-mono"
                  />
                  <Input
                    label="Country"
                    value={profile.country}
                    onChange={(e) => setProfile((p) => ({ ...p, country: e.target.value }))}
                  />
                </div>
              </FormSection>

              <div className="flex justify-end">
                <Button type="submit" isLoading={saving}>Save Business Profile</Button>
              </div>
            </form>
          )}

          {activeSection === 'regional' && (
            <form onSubmit={handleSaveProfile} className="space-y-5">
              <FormSection title="Currency & Timezone" description="Regional defaults used for formatting prices and timestamps.">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <Input
                    label="Currency Code"
                    value={profile.currency}
                    onChange={(e) => setProfile((p) => ({ ...p, currency: e.target.value.toUpperCase() }))}
                    className="font-mono uppercase"
                  />
                  <Input
                    label="Currency Symbol"
                    value={profile.currencySymbol}
                    onChange={(e) => setProfile((p) => ({ ...p, currencySymbol: e.target.value }))}
                  />
                  <Select
                    label="Timezone"
                    value={profile.timeZone}
                    onChange={(e) => setProfile((p) => ({ ...p, timeZone: e.target.value }))}
                    options={[
                      { value: 'Asia/Kolkata', label: 'Asia/Kolkata (IST)' },
                      { value: 'UTC', label: 'UTC' },
                      { value: 'America/New_York', label: 'America/New_York' },
                      { value: 'Europe/London', label: 'Europe/London' },
                    ]}
                  />
                </div>
              </FormSection>
              <div className="flex justify-end">
                <Button type="submit" isLoading={saving}>Save Regional Settings</Button>
              </div>
            </form>
          )}

          {activeSection === 'invoice' && (
            <form onSubmit={handleSaveInvoice} className="space-y-5">
              <FormSection title="Numbering & Receipt Footer" description="Configure invoice prefixes and customer receipt footer text.">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <Input
                    label="Sales Invoice Prefix"
                    value={invoice.invoicePrefix}
                    onChange={(e) => setInvoice((p) => ({ ...p, invoicePrefix: e.target.value }))}
                    className="font-mono"
                  />
                  <NumberInput
                    label="Starting Sequence"
                    value={invoice.startingInvoiceNumber}
                    onChange={(e) => setInvoice((p) => ({ ...p, startingInvoiceNumber: Number(e.target.value) }))}
                  />
                  <Input
                    label="Purchase Receipt Prefix"
                    value={invoice.purchasePrefix}
                    onChange={(e) => setInvoice((p) => ({ ...p, purchasePrefix: e.target.value }))}
                    className="font-mono"
                  />
                </div>
                <Textarea
                  label="Receipt Footer Message"
                  rows={2}
                  value={invoice.invoiceFooter}
                  onChange={(e) => setInvoice((p) => ({ ...p, invoiceFooter: e.target.value }))}
                  placeholder="Thank you for your business!"
                />
                <Switch
                  label="Show store header on printed receipts"
                  checked={invoice.showLogoOnInvoice}
                  onCheckedChange={(val) => setInvoice((p) => ({ ...p, showLogoOnInvoice: val }))}
                />
              </FormSection>
              <div className="flex justify-end">
                <Button type="submit" isLoading={saving}>Save Invoice Preferences</Button>
              </div>
            </form>
          )}

          {activeSection === 'preferences' && (
            <form onSubmit={handleSavePrefs} className="space-y-5">
              <FormSection title="Display Preferences" description="Theme preference syncs immediately with your workspace appearance.">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Select
                    label="Default Theme"
                    value={prefs.theme}
                    onChange={(e) => setPrefs((p) => ({ ...p, theme: e.target.value }))}
                    options={[
                      { value: 'light', label: 'Light Mode' },
                      { value: 'dark', label: 'Dark Mode' },
                      { value: 'system', label: 'System Preference' },
                    ]}
                  />
                  <Select
                    label="Default Table Page Size (Saved Setting)"
                    value={String(prefs.pageSize)}
                    onChange={(e) => setPrefs((p) => ({ ...p, pageSize: Number(e.target.value) }))}
                    options={[
                      { value: '10', label: '10 rows' },
                      { value: '25', label: '25 rows' },
                      { value: '50', label: '50 rows' },
                    ]}
                  />
                </div>
              </FormSection>
              <div className="flex justify-end">
                <Button type="submit" isLoading={saving}>Save Preferences</Button>
              </div>
            </form>
          )}

          {activeSection === 'security' && (
            <div className="space-y-5">
              <form onSubmit={handleSaveSecurity} className="space-y-4">
                <FormSection title="Security Policies" description="Configure session timeout and password policy thresholds.">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <NumberInput
                      label="Session Timeout (mins)"
                      min="5"
                      value={security.sessionTimeoutMinutes}
                      onChange={(e) => setSecurity((p) => ({ ...p, sessionTimeoutMinutes: Number(e.target.value) }))}
                    />
                    <NumberInput
                      label="Min Password Length"
                      min="6"
                      value={security.minPasswordLength}
                      onChange={(e) => setSecurity((p) => ({ ...p, minPasswordLength: Number(e.target.value) }))}
                    />
                    <NumberInput
                      label="Max Login Attempts"
                      min="3"
                      value={security.maxLoginAttempts}
                      onChange={(e) => setSecurity((p) => ({ ...p, maxLoginAttempts: Number(e.target.value) }))}
                    />
                  </div>
                </FormSection>
                <div className="flex justify-end">
                  <Button type="submit" isLoading={saving}>Save Security Policies</Button>
                </div>
              </form>

              <form onSubmit={handleChangePassword} className="space-y-4">
                <FormSection title="Change Admin Password" description="Update your administrator login password.">
                  {pwError && (
                    <InlineAlert variant="error" title="Password error">
                      <p>{pwError}</p>
                    </InlineAlert>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <Input
                      label="Current Password"
                      type="password"
                      value={pwForm.currentPassword}
                      onChange={(e) => setPwForm((p) => ({ ...p, currentPassword: e.target.value }))}
                    />
                    <Input
                      label="New Password"
                      type="password"
                      value={pwForm.newPassword}
                      onChange={(e) => setPwForm((p) => ({ ...p, newPassword: e.target.value }))}
                    />
                    <Input
                      label="Confirm Password"
                      type="password"
                      value={pwForm.confirmPassword}
                      onChange={(e) => setPwForm((p) => ({ ...p, confirmPassword: e.target.value }))}
                    />
                  </div>
                </FormSection>
                <div className="flex justify-end">
                  <Button type="submit" variant="outline" isLoading={saving}>Update Password</Button>
                </div>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default SettingsPage;
