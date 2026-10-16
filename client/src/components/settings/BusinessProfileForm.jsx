import React, { useState, useEffect } from 'react';
import { Building2, Save, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';

export function BusinessProfileForm({ settings, onSave, isLoading }) {
  const [formData, setFormData] = useState({
    businessName: '',
    businessLogo: '',
    ownerName: '',
    email: '',
    phone: '',
    gstNumber: '',
    address: '',
    city: '',
    state: '',
    country: '',
    postalCode: '',
    currency: 'USD',
    currencySymbol: '$',
    timeZone: 'America/Los_Angeles',
  });

  useEffect(() => {
    if (settings) {
      setFormData({
        businessName: settings.businessName || '',
        businessLogo: settings.businessLogo || '',
        ownerName: settings.ownerName || '',
        email: settings.email || '',
        phone: settings.phone || '',
        gstNumber: settings.gstNumber || '',
        address: settings.address || '',
        city: settings.city || '',
        state: settings.state || '',
        country: settings.country || '',
        postalCode: settings.postalCode || '',
        currency: settings.currency || 'USD',
        currencySymbol: settings.currencySymbol || '$',
        timeZone: settings.timeZone || 'America/Los_Angeles',
      });
    }
  }, [settings]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    onSave(formData);
  };

  return (
    <form onSubmit={handleSubmit} className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-sm space-y-6 text-xs">
      <div className="flex items-center space-x-3 border-b border-slate-100 pb-4">
        <div className="p-2 bg-blue-50 text-blue-600 rounded-xl">
          <Building2 className="h-5 w-5" />
        </div>
        <div>
          <h3 className="text-base font-bold text-slate-900">Business Profile & Organization</h3>
          <p className="text-xs text-slate-500">Configure store branding, contact details, and location for receipts and invoices.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Input
          label="Business Name *"
          name="businessName"
          placeholder="e.g. InventIQ Retail Solutions"
          value={formData.businessName}
          onChange={handleChange}
          required
        />

        <Input
          label="Business Logo URL"
          name="businessLogo"
          placeholder="https://example.com/logo.png"
          value={formData.businessLogo}
          onChange={handleChange}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Input
          label="Owner Name"
          name="ownerName"
          placeholder="e.g. Kunj Vaghani"
          value={formData.ownerName}
          onChange={handleChange}
        />

        <Input
          label="Contact Email"
          name="email"
          type="email"
          placeholder="contact@inventiq.com"
          value={formData.email}
          onChange={handleChange}
        />

        <Input
          label="Contact Phone"
          name="phone"
          placeholder="+1 800-555-0100"
          value={formData.phone}
          onChange={handleChange}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Input
          label="Street Address"
          name="address"
          placeholder="100 Enterprise Way, Suite 400"
          value={formData.address}
          onChange={handleChange}
        />

        <Input
          label="GST / Tax Identification Number"
          name="gstNumber"
          placeholder="27AAAAA0000A1Z5"
          value={formData.gstNumber}
          onChange={handleChange}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <Input
          label="City"
          name="city"
          placeholder="San Francisco"
          value={formData.city}
          onChange={handleChange}
        />

        <Input
          label="State"
          name="state"
          placeholder="CA"
          value={formData.state}
          onChange={handleChange}
        />

        <Input
          label="Country"
          name="country"
          placeholder="United States"
          value={formData.country}
          onChange={handleChange}
        />

        <Input
          label="Postal Code"
          name="postalCode"
          placeholder="94105"
          value={formData.postalCode}
          onChange={handleChange}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
        <div>
          <label className="block font-semibold text-slate-700 mb-1.5">Currency Code</label>
          <select
            name="currency"
            value={formData.currency}
            onChange={handleChange}
            className="w-full h-10 px-3 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none transition-all cursor-pointer"
          >
            <option value="USD">USD (US Dollar)</option>
            <option value="INR">INR (Indian Rupee)</option>
            <option value="EUR">EUR (Euro)</option>
            <option value="GBP">GBP (British Pound)</option>
            <option value="CAD">CAD (Canadian Dollar)</option>
          </select>
        </div>

        <Input
          label="Currency Symbol"
          name="currencySymbol"
          placeholder="$"
          value={formData.currencySymbol}
          onChange={handleChange}
        />

        <div>
          <label className="block font-semibold text-slate-700 mb-1.5">Time Zone</label>
          <select
            name="timeZone"
            value={formData.timeZone}
            onChange={handleChange}
            className="w-full h-10 px-3 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none transition-all cursor-pointer"
          >
            <option value="America/Los_Angeles">Pacific Time (US & Canada)</option>
            <option value="America/New_York">Eastern Time (US & Canada)</option>
            <option value="Asia/Kolkata">India Standard Time (IST)</option>
            <option value="Europe/London">Greenwich Mean Time (GMT)</option>
          </select>
        </div>
      </div>

      <div className="pt-4 border-t border-slate-100 flex items-center justify-end">
        <Button type="submit" variant="primary" disabled={isLoading}>
          {isLoading ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              <span>Saving Changes...</span>
            </>
          ) : (
            <>
              <Save className="mr-2 h-4 w-4" />
              <span>Save Business Profile</span>
            </>
          )}
        </Button>
      </div>
    </form>
  );
}
