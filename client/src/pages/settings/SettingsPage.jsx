import React, { useState, useEffect, useCallback } from 'react';
import { Building2, FileText, Sliders, ShieldCheck, CheckCircle2, AlertCircle } from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { PageContainer } from '@/components/common/PageContainer';
import { SkeletonCard } from '@/components/ui/Skeleton';
import { ErrorCard } from '@/components/common/ErrorCard';
import { BusinessProfileForm } from '@/components/settings/BusinessProfileForm';
import { InvoiceSettingsForm } from '@/components/settings/InvoiceSettingsForm';
import { SystemPreferencesForm } from '@/components/settings/SystemPreferencesForm';
import { AccountSecurityForm } from '@/components/settings/AccountSecurityForm';

import settingService from '@/services/settingService';

export function SettingsPage() {
  const [activeTab, setActiveTab] = useState('business');

  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState(null);

  const [toast, setToast] = useState(null);

  const showToast = (type, message) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4500);
  };

  const fetchSettings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await settingService.getSettings();
      if (res.success && res.data?.settings) {
        setSettings(res.data.settings);
      } else {
        throw new Error(res.message || 'Failed to load system settings');
      }
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Error fetching system settings';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  const handleSaveBusinessProfile = async (formData) => {
    setActionLoading(true);
    try {
      const res = await settingService.updateBusinessProfile(formData);
      if (res.success && res.data?.settings) {
        setSettings(res.data.settings);
        showToast('success', 'Business profile saved successfully!');
      } else {
        throw new Error(res.message || 'Failed to update business profile');
      }
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Error updating business profile';
      showToast('error', msg);
    } finally {
      setActionLoading(false);
    }
  };

  const handleSaveInvoiceSettings = async (formData) => {
    setActionLoading(true);
    try {
      const res = await settingService.updateInvoiceSettings(formData);
      if (res.success && res.data?.settings) {
        setSettings(res.data.settings);
        showToast('success', 'Invoice preferences saved successfully!');
      } else {
        throw new Error(res.message || 'Failed to update invoice settings');
      }
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Error updating invoice settings';
      showToast('error', msg);
    } finally {
      setActionLoading(false);
    }
  };

  const handleSavePreferences = async (formData) => {
    setActionLoading(true);
    try {
      const res = await settingService.updatePreferences(formData);
      if (res.success && res.data?.settings) {
        setSettings(res.data.settings);
        showToast('success', 'System preferences saved successfully!');
      } else {
        throw new Error(res.message || 'Failed to update preferences');
      }
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Error updating preferences';
      showToast('error', msg);
    } finally {
      setActionLoading(false);
    }
  };

  const handleSaveSecurityPolicies = async (formData) => {
    setActionLoading(true);
    try {
      const res = await settingService.updateSecuritySettings(formData);
      if (res.success && res.data?.settings) {
        setSettings(res.data.settings);
        showToast('success', 'Security policies saved successfully!');
      } else {
        throw new Error(res.message || 'Failed to update security policies');
      }
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Error updating security policies';
      showToast('error', msg);
    } finally {
      setActionLoading(false);
    }
  };

  const handleChangeAdminPassword = async (passwordData) => {
    setActionLoading(true);
    try {
      const res = await settingService.changeAdminPassword(passwordData);
      if (res.success) {
        showToast('success', 'Admin password updated successfully!');
      } else {
        throw new Error(res.message || 'Failed to change admin password');
      }
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Error changing password';
      showToast('error', msg);
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <PageContainer>
      {/* Toast Notification Banner */}
      {toast && (
        <div
          className={`p-3.5 rounded-lg border flex items-center justify-between transition-all text-xs font-semibold shadow-xs ${
            toast.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-rose-50 text-rose-800 border-rose-200'
          }`}
        >
          <div className="flex items-center space-x-2">
            {toast.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />
            )}
            <span>{toast.message}</span>
          </div>
          <button onClick={() => setToast(null)} className="text-slate-400 hover:text-slate-600 ml-4 cursor-pointer">
            ✕
          </button>
        </div>
      )}

      {/* Page Header */}
      <PageHeader
        title="Settings & Business Profile"
        description="Configure store branding, receipt invoice formatting, default currency, timeframes, and administrator security."
      />

      {/* Navigation Tabs */}
      <div className="flex border-b border-slate-200 mb-5 text-xs font-semibold text-slate-600 space-x-2 bg-white px-3 pt-1.5 rounded-xl shadow-xs border overflow-x-auto">
        {[
          { id: 'business', label: 'Business Profile', icon: Building2 },
          { id: 'invoice', label: 'Invoice & Receipts', icon: FileText },
          { id: 'preferences', label: 'System Preferences', icon: Sliders },
          { id: 'security', label: 'Account & Security', icon: ShieldCheck },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`py-2.5 px-3 border-b-2 transition-all flex items-center space-x-1.5 whitespace-nowrap cursor-pointer ${
                isActive
                  ? 'border-blue-600 text-blue-600 font-bold'
                  : 'border-transparent text-slate-500 hover:text-slate-900'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Main Content Form Tabs */}
      {loading ? (
        <SkeletonCard />
      ) : error ? (
        <ErrorCard title="Unable to load settings" message={error} onRetry={fetchSettings} />
      ) : (
        <>
          {activeTab === 'business' && (
            <BusinessProfileForm
              settings={settings}
              onSave={handleSaveBusinessProfile}
              isLoading={actionLoading}
            />
          )}

          {activeTab === 'invoice' && (
            <InvoiceSettingsForm
              settings={settings}
              onSave={handleSaveInvoiceSettings}
              isLoading={actionLoading}
            />
          )}

          {activeTab === 'preferences' && (
            <SystemPreferencesForm
              settings={settings}
              onSave={handleSavePreferences}
              isLoading={actionLoading}
            />
          )}

          {activeTab === 'security' && (
            <AccountSecurityForm
              settings={settings}
              onSaveSecurityPolicies={handleSaveSecurityPolicies}
              onChangePassword={handleChangeAdminPassword}
              isLoading={actionLoading}
            />
          )}
        </>
      )}
    </PageContainer>
  );
}
