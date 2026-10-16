import React from 'react';
import { Calendar, Download, FileSpreadsheet, Filter } from 'lucide-react';
import { Button } from '@/components/ui/Button';

/**
 * ReportFilters Component
 * Filter bar supporting Date Range Presets, Custom Date Range, Category/Supplier dropdowns, and Export CSV/Excel buttons.
 */
export function ReportFilters({
  datePreset,
  onDatePresetChange,
  startDate,
  onStartDateChange,
  endDate,
  onEndDateChange,
  category,
  onCategoryChange,
  supplier,
  onSupplierChange,
  categories = [],
  suppliers = [],
  onExportCSV,
  onExportExcel,
  activeReportType,
}) {
  return (
    <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm mb-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Date Presets */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center space-x-1.5 text-xs font-semibold text-slate-500 mr-1">
            <Calendar className="h-4 w-4 text-blue-600" />
            <span>Timeframe:</span>
          </div>

          <select
            value={datePreset}
            onChange={(e) => onDatePresetChange(e.target.value)}
            className="h-9 px-3 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-semibold focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none transition-all cursor-pointer"
          >
            <option value="all_time">All Time</option>
            <option value="today">Today</option>
            <option value="last_7_days">Last 7 Days</option>
            <option value="last_30_days">Last 30 Days</option>
            <option value="this_month">This Month</option>
            <option value="this_year">This Year</option>
            <option value="custom">Custom Date Range</option>
          </select>

          {/* Category Filter */}
          {activeReportType === 'inventory' && (
            <select
              value={category}
              onChange={(e) => onCategoryChange(e.target.value)}
              className="h-9 px-3 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:bg-white focus:ring-2 focus:ring-blue-500 transition-all cursor-pointer"
            >
              <option value="all">All Categories</option>
              {categories.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.categoryName}
                </option>
              ))}
            </select>
          )}

          {/* Supplier Filter */}
          {(activeReportType === 'purchases' || activeReportType === 'inventory') && (
            <select
              value={supplier}
              onChange={(e) => onSupplierChange(e.target.value)}
              className="h-9 px-3 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:bg-white focus:ring-2 focus:ring-blue-500 transition-all cursor-pointer"
            >
              <option value="all">All Suppliers</option>
              {suppliers.map((s) => (
                <option key={s._id} value={s._id}>
                  {s.supplierName}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Export Buttons */}
        <div className="flex items-center space-x-2">
          <Button variant="secondary" size="sm" onClick={onExportCSV} className="h-9 text-xs">
            <Download className="mr-1.5 h-3.5 w-3.5 text-emerald-600" />
            <span>Export CSV</span>
          </Button>

          <Button variant="primary" size="sm" onClick={onExportExcel} className="h-9 text-xs">
            <FileSpreadsheet className="mr-1.5 h-3.5 w-3.5" />
            <span>Export Excel</span>
          </Button>
        </div>
      </div>

      {/* Custom Date Range Picker */}
      {datePreset === 'custom' && (
        <div className="pt-3 border-t border-slate-100 flex items-center space-x-3 text-xs animate-fadeIn">
          <div className="flex items-center space-x-2">
            <span className="font-semibold text-slate-500">From:</span>
            <input
              type="date"
              value={startDate}
              onChange={(e) => onStartDateChange(e.target.value)}
              className="h-9 px-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:ring-2 focus:ring-blue-500 focus:outline-none"
            />
          </div>

          <div className="flex items-center space-x-2">
            <span className="font-semibold text-slate-500">To:</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => onEndDateChange(e.target.value)}
              className="h-9 px-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:ring-2 focus:ring-blue-500 focus:outline-none"
            />
          </div>
        </div>
      )}
    </div>
  );
}
