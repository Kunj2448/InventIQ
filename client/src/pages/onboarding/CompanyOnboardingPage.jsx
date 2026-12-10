import React, { useState, useRef } from 'react';
import { flushSync } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { Building2, ArrowLeft, ArrowRight, CheckCircle2, AlertCircle, LogOut } from 'lucide-react';
import authService from '@/services/authService';
import { useAuth } from '@/context/AuthContext';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';

const BUSINESS_CATEGORIES = [
  'Electronics',
  'Mobile accessories',
  'Grocery',
  'Clothing',
  'Pharmacy',
  'Hardware',
  'Stationery',
  'General retail',
  'Wholesale',
  'Other',
];

export function CompanyOnboardingPage() {
  const navigate = useNavigate();
  const { user, logout, completeMfaAuth } = useAuth();
  const idempotencyKeyRef = useRef(
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `onb-${Date.now()}`
  );

  const [step, setStep] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [createdResult, setCreatedResult] = useState(null);

  const [form, setForm] = useState({
    companyName: '',
    businessCategory: 'General retail',
    businessEmail: user?.email || '',
    businessPhone: user?.phone || '',
    street: '',
    city: '',
    state: '',
    postalCode: '',
    country: 'India',
    gstNumber: '',
    currency: 'INR',
    timeZone: 'Asia/Kolkata',
    dateFormat: 'DD/MM/YYYY',
    invoicePrefix: 'INV-2026-',
    purchasePrefix: 'PUR-2026-',
    lowStockThreshold: 5,
    taxRegistered: false,
  });

  const updateField = (key, val) => setForm((prev) => ({ ...prev, [key]: val }));

  const handleNext = () => {
    setError(null);
    if (step === 1 && form.companyName.trim().length < 2) {
      setError('Company name must be at least 2 characters.');
      return;
    }
    setStep((s) => Math.min(4, s + 1));
  };

  const handleCreateCompany = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError(null);

    try {
      const payload = {
        ...form,
        companyName: form.companyName.trim(),
        lowStockThreshold: Number(form.lowStockThreshold) || 5,
      };
      const res = await authService.createCompanyOnboarding(payload, idempotencyKeyRef.current);
      if (res.success && res.data) {
        setCreatedResult(res.data);
      } else {
        setError(res.message || 'Unable to create company workspace.');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to create company workspace.');
    } finally {
      setSubmitting(false);
    }
  };

  if (createdResult) {
    const ws = createdResult.workspace || {};
    return (
      <div className="min-h-screen bg-background text-foreground flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-xl space-y-5">
          <Card className="border-border bg-surface shadow-[var(--iq-shadow-sm)]">
            <CardHeader className="space-y-2">
              <div className="h-10 w-10 rounded-[8px] bg-primary/10 text-primary flex items-center justify-center">
                <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
              </div>
              <CardTitle className="text-xl font-semibold text-foreground">
                Company workspace created
              </CardTitle>
              <CardDescription className="text-xs text-muted-foreground">
                Your isolated InventIQ workspace is active and ready for operations.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="rounded-[8px] border border-border bg-background p-4 text-xs space-y-2">
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">Company Name</span>
                  <span className="font-semibold text-foreground">{ws.companyName || form.companyName}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">Public Company ID</span>
                  <span className="font-mono font-medium text-foreground">{ws.publicCompanyId || 'Assigned'}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">Workspace Status</span>
                  <span className="font-medium text-primary">Active</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">Company Admin</span>
                  <span className="text-foreground">
                    {user?.fullName || user?.name || 'Owner'} ({user?.email || 'Verified'})
                  </span>
                </div>
              </div>

              <div className="rounded-[8px] border border-border bg-muted/30 p-3.5 text-xs space-y-1">
                <p className="font-semibold text-foreground">Inviting Staff Members</p>
                <p className="text-muted-foreground leading-relaxed">
                  Your Public Company ID identifies your business, while Staff must enter a separate secret Company Connection ID to request access. Generate your one-time secret Connection ID anytime from Team Management.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                <Button
                  type="button"
                  className="flex-1"
                  onClick={() => {
                    flushSync(() => completeMfaAuth(createdResult));
                    navigate('/dashboard', { replace: true });
                  }}
                >
                  Open Dashboard
                  <ArrowRight className="h-3.5 w-3.5 ml-1.5" aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="flex-1"
                  onClick={() => {
                    flushSync(() => completeMfaAuth(createdResult));
                    navigate('/company/employees', { replace: true });
                  }}
                >
                  Manage Staff
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4 sm:p-6">
      <Card className="w-full max-w-xl border-border bg-surface shadow-[var(--iq-shadow-sm)]">
        <CardHeader className="space-y-1.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-primary">
              <Building2 className="h-5 w-5" aria-hidden="true" />
              <CardTitle className="text-lg font-semibold text-foreground">
                Company Workspace Setup
              </CardTitle>
            </div>
            <span className="text-xs font-medium text-muted-foreground">Step {step} of 4</span>
          </div>
          <CardDescription className="text-xs text-muted-foreground">
            {step === 1 && 'Step 1 — Business Information'}
            {step === 2 && 'Step 2 — Contact & Location (Optional fields can be skipped)'}
            {step === 3 && 'Step 3 — Business & Invoice Preferences'}
            {step === 4 && 'Step 4 — Review & Create Company'}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {error && (
            <div
              role="alert"
              className="p-3 bg-[var(--iq-destructive-bg)] border border-[var(--iq-destructive-border)] rounded-md flex items-center gap-2 text-[var(--iq-destructive)] text-xs"
            >
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-3">
              <div>
                <label htmlFor="onb-company-name" className="block text-xs font-medium text-foreground mb-1">
                  Company Name
                </label>
                <Input
                  id="onb-company-name"
                  placeholder="Apex Retail Electronics"
                  value={form.companyName}
                  onChange={(e) => updateField('companyName', e.target.value)}
                  required
                />
              </div>
              <div>
                <label htmlFor="onb-category" className="block text-xs font-medium text-foreground mb-1">
                  Business Category
                </label>
                <select
                  id="onb-category"
                  value={form.businessCategory}
                  onChange={(e) => updateField('businessCategory', e.target.value)}
                  className="flex h-9 w-full rounded-[5px] border border-input bg-surface px-3 py-1.5 text-[13px] text-foreground"
                >
                  {BUSINESS_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="onb-bemail" className="block text-xs font-medium text-foreground mb-1">
                  Business Email
                </label>
                <Input
                  id="onb-bemail"
                  type="email"
                  value={form.businessEmail}
                  onChange={(e) => updateField('businessEmail', e.target.value)}
                />
              </div>
              <div>
                <label htmlFor="onb-bphone" className="block text-xs font-medium text-foreground mb-1">
                  Business Phone
                </label>
                <Input
                  id="onb-bphone"
                  value={form.businessPhone}
                  onChange={(e) => updateField('businessPhone', e.target.value)}
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="onb-street" className="block text-xs font-medium text-foreground mb-1">
                  Street Address
                </label>
                <Input
                  id="onb-street"
                  value={form.street}
                  onChange={(e) => updateField('street', e.target.value)}
                />
              </div>
              <div>
                <label htmlFor="onb-city" className="block text-xs font-medium text-foreground mb-1">
                  City
                </label>
                <Input
                  id="onb-city"
                  value={form.city}
                  onChange={(e) => updateField('city', e.target.value)}
                />
              </div>
              <div>
                <label htmlFor="onb-state" className="block text-xs font-medium text-foreground mb-1">
                  State
                </label>
                <Input
                  id="onb-state"
                  value={form.state}
                  onChange={(e) => updateField('state', e.target.value)}
                />
              </div>
              <div>
                <label htmlFor="onb-pin" className="block text-xs font-medium text-foreground mb-1">
                  PIN Code
                </label>
                <Input
                  id="onb-pin"
                  value={form.postalCode}
                  onChange={(e) => updateField('postalCode', e.target.value)}
                />
              </div>
              <div>
                <label htmlFor="onb-gst" className="block text-xs font-medium text-foreground mb-1">
                  GSTIN (Optional)
                </label>
                <Input
                  id="onb-gst"
                  value={form.gstNumber}
                  onChange={(e) => updateField('gstNumber', e.target.value.toUpperCase())}
                />
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="onb-inv-prefix" className="block text-xs font-medium text-foreground mb-1">
                  Invoice Prefix
                </label>
                <Input
                  id="onb-inv-prefix"
                  value={form.invoicePrefix}
                  onChange={(e) => updateField('invoicePrefix', e.target.value)}
                />
              </div>
              <div>
                <label htmlFor="onb-pur-prefix" className="block text-xs font-medium text-foreground mb-1">
                  Purchase Prefix
                </label>
                <Input
                  id="onb-pur-prefix"
                  value={form.purchasePrefix}
                  onChange={(e) => updateField('purchasePrefix', e.target.value)}
                />
              </div>
              <div>
                <label htmlFor="onb-date-fmt" className="block text-xs font-medium text-foreground mb-1">
                  Date Format
                </label>
                <select
                  id="onb-date-fmt"
                  value={form.dateFormat}
                  onChange={(e) => updateField('dateFormat', e.target.value)}
                  className="flex h-9 w-full rounded-[5px] border border-input bg-surface px-3 py-1.5 text-[13px] text-foreground"
                >
                  <option value="DD/MM/YYYY">DD/MM/YYYY</option>
                  <option value="YYYY-MM-DD">YYYY-MM-DD</option>
                  <option value="MM/DD/YYYY">MM/DD/YYYY</option>
                </select>
              </div>
              <div>
                <label htmlFor="onb-low-stock" className="block text-xs font-medium text-foreground mb-1">
                  Default Low-Stock Threshold
                </label>
                <Input
                  id="onb-low-stock"
                  type="number"
                  min={0}
                  value={form.lowStockThreshold}
                  onChange={(e) => updateField('lowStockThreshold', e.target.value)}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.taxRegistered}
                    onChange={(e) => updateField('taxRegistered', e.target.checked)}
                  />
                  Business is GST-registered
                </label>
              </div>
            </div>
          )}

          {step === 4 && (
            <form onSubmit={handleCreateCompany} className="space-y-3">
              <div className="rounded-md border border-border bg-muted/40 p-3 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Company Name</span>
                  <span className="font-semibold text-foreground">{form.companyName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Category</span>
                  <span className="text-foreground">{form.businessCategory}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Currency / Time Zone</span>
                  <span className="text-foreground">{form.currency} · {form.timeZone}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Invoice / Purchase Prefix</span>
                  <span className="font-mono text-foreground">{form.invoicePrefix} / {form.purchasePrefix}</span>
                </div>
              </div>
              <Button type="submit" className="w-full" disabled={submitting}>
                <CheckCircle2 className="h-4 w-4 mr-2" aria-hidden="true" />
                {submitting ? 'Creating Company Workspace...' : 'Create Company Workspace'}
              </Button>
            </form>
          )}

          <div className="flex items-center justify-between pt-2 border-t border-border">
            <div className="flex gap-2">
              {step > 1 && (
                <Button type="button" variant="outline" size="sm" onClick={() => setStep((s) => s - 1)}>
                  <ArrowLeft className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
                  Back
                </Button>
              )}
              <Button type="button" variant="ghost" size="sm" onClick={logout}>
                <LogOut className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
                Sign Out
              </Button>
            </div>
            {step < 4 && (
              <Button type="button" size="sm" onClick={handleNext}>
                Next
                <ArrowRight className="h-3.5 w-3.5 ml-1" aria-hidden="true" />
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
