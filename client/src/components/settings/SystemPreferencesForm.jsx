import React, { useState, useEffect } from 'react';
import { Sliders, Save, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';

export function SystemPreferencesForm({ settings, onSave, isLoading }) {
  const [formData, setFormData] = useState({
    dateFormat: 'YYYY-MM-DD',
    timeFormat: '12h',
    theme: 'light',
    pageSize: 10,
  });

  useEffect(() => {
    if (settings) {
      setFormData({
        dateFormat: settings.dateFormat || 'YYYY-MM-DD',
        timeFormat: settings.timeFormat || '12h',
        theme: settings.theme || 'light',
        pageSize: settings.pageSize || 10,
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
        <div className="p-2 bg-emerald-50 text-emerald-600 rounded-xl">
          <Sliders className="h-5 w-5" />
        </div>
        <div>
          <h3 className="text-base font-bold text-slate-900">System Display Preferences</h3>
          <p className="text-xs text-slate-500">Customize date formats, visual themes, and table pagination defaults.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block font-semibold text-slate-700 mb-1.5">Date Display Format</label>
          <select
            name="dateFormat"
            value={formData.dateFormat}
            onChange={handleChange}
            className="w-full h-10 px-3 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none transition-all cursor-pointer"
          >
            <option value="YYYY-MM-DD">YYYY-MM-DD (Standard ISO)</option>
            <option value="DD/MM/YYYY">DD/MM/YYYY (UK & India)</option>
            <option value="MM/DD/YYYY">MM/DD/YYYY (US Standard)</option>
          </select>
        </div>

        <div>
          <label className="block font-semibold text-slate-700 mb-1.5">Time Display Format</label>
          <select
            name="timeFormat"
            value={formData.timeFormat}
            onChange={handleChange}
            className="w-full h-10 px-3 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none transition-all cursor-pointer"
          >
            <option value="12h">12-Hour Clock (e.g. 02:30 PM)</option>
            <option value="24h">24-Hour Clock (e.g. 14:30)</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block font-semibold text-slate-700 mb-1.5">Application Theme Mode</label>
          <select
            name="theme"
            value={formData.theme}
            onChange={handleChange}
            className="w-full h-10 px-3 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none transition-all cursor-pointer"
          >
            <option value="light">Light Mode (Clean Slate & Blue)</option>
            <option value="dark">Dark Mode (Sleek Obsidian)</option>
            <option value="system">Sync with System Preference</option>
          </select>
        </div>

        <div>
          <label className="block font-semibold text-slate-700 mb-1.5">Default Table Items Per Page</label>
          <select
            name="pageSize"
            value={formData.pageSize}
            onChange={handleChange}
            className="w-full h-10 px-3 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none transition-all cursor-pointer"
          >
            <option value={10}>10 Items Per Page</option>
            <option value={25}>25 Items Per Page</option>
            <option value={50}>50 Items Per Page</option>
          </select>
        </div>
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
              <span>Save System Preferences</span>
            </>
          )}
        </Button>
      </div>
    </form>
  );
}
