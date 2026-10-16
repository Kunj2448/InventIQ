import React, { useState, useEffect } from 'react';
import { FileText, Save, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';

export function InvoiceSettingsForm({ settings, onSave, isLoading }) {
  const [formData, setFormData] = useState({
    invoicePrefix: 'INV-',
    startingInvoiceNumber: 1001,
    purchasePrefix: 'PO-',
    invoiceFooter: '',
    showLogoOnInvoice: true,
  });

  useEffect(() => {
    if (settings) {
      setFormData({
        invoicePrefix: settings.invoicePrefix || 'INV-',
        startingInvoiceNumber: settings.startingInvoiceNumber || 1001,
        purchasePrefix: settings.purchasePrefix || 'PO-',
        invoiceFooter: settings.invoiceFooter || '',
        showLogoOnInvoice: settings.showLogoOnInvoice !== undefined ? settings.showLogoOnInvoice : true,
      });
    }
  }, [settings]);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    onSave(formData);
  };

  return (
    <form onSubmit={handleSubmit} className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-sm space-y-6 text-xs">
      <div className="flex items-center space-x-3 border-b border-slate-100 pb-4">
        <div className="p-2 bg-purple-50 text-purple-600 rounded-xl">
          <FileText className="h-5 w-5" />
        </div>
        <div>
          <h3 className="text-base font-bold text-slate-900">Invoice & Receipt Preferences</h3>
          <p className="text-xs text-slate-500">Configure auto-increment invoice numbers, prefixes, and footer notices.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Input
          label="Sales Invoice Prefix"
          name="invoicePrefix"
          placeholder="INV-"
          value={formData.invoicePrefix}
          onChange={handleChange}
        />

        <Input
          label="Starting Invoice Number"
          name="startingInvoiceNumber"
          type="number"
          placeholder="1001"
          value={formData.startingInvoiceNumber}
          onChange={handleChange}
        />

        <Input
          label="Purchase Order Prefix"
          name="purchasePrefix"
          placeholder="PO-"
          value={formData.purchasePrefix}
          onChange={handleChange}
        />
      </div>

      <div>
        <label className="block font-semibold text-slate-700 mb-1.5">Invoice Footer Note & Terms</label>
        <textarea
          name="invoiceFooter"
          rows="3"
          placeholder="e.g. Thank you for choosing InventIQ! For support, email support@inventiq.com"
          value={formData.invoiceFooter}
          onChange={handleChange}
          className="w-full p-3 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none transition-all"
        />
      </div>

      <div className="flex items-center space-x-2 pt-1">
        <input
          type="checkbox"
          id="showLogoOnInvoice"
          name="showLogoOnInvoice"
          checked={formData.showLogoOnInvoice}
          onChange={handleChange}
          className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
        />
        <label htmlFor="showLogoOnInvoice" className="text-xs font-semibold text-slate-700 cursor-pointer">
          Display Business Logo on Customer Sales Receipts and Invoices
        </label>
      </div>

      <div className="pt-4 border-t border-slate-100 flex items-center justify-end">
        <Button type="submit" variant="primary" disabled={isLoading}>
          {isLoading ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              <span>Saving Preferences...</span>
            </>
          ) : (
            <>
              <Save className="mr-2 h-4 w-4" />
              <span>Save Invoice Settings</span>
            </>
          )}
        </Button>
      </div>
    </form>
  );
}
