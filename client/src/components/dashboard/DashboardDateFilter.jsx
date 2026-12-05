import React from 'react';
import { RefreshCw, Calendar } from 'lucide-react';

const PRESETS = [
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: '7days', label: 'Last 7 Days' },
  { value: '30days', label: 'Last 30 Days' },
  { value: 'this_month', label: 'This Month' },
  { value: 'previous_month', label: 'Previous Month' },
  { value: 'custom', label: 'Custom Range' },
];

export function DashboardDateFilter({
  datePreset,
  onPresetChange,
  customRange,
  onCustomRangeChange,
  onRefresh,
  loading,
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex items-center space-x-1.5 bg-surface border border-border rounded-lg px-2.5 py-1.5 shadow-[var(--iq-shadow-xs)]">
        <Calendar className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
        <select
          aria-label="Dashboard Date Range"
          value={datePreset}
          onChange={(e) => onPresetChange(e.target.value)}
          className="text-xs font-medium text-foreground bg-surface focus:outline-none cursor-pointer"
        >
          {PRESETS.map((p) => (
            <option key={p.value} value={p.value}>
              {p.label}
            </option>
          ))}
        </select>
      </div>

      {datePreset === 'custom' && (
        <div className="flex items-center gap-1.5">
          <input
            type="date"
            aria-label="Start Date"
            value={customRange.startDate}
            onChange={(e) => onCustomRangeChange({ ...customRange, startDate: e.target.value })}
            className="text-xs border border-border rounded-lg px-2 py-1.5 bg-surface text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          />
          <span className="text-xs text-muted-foreground">to</span>
          <input
            type="date"
            aria-label="End Date"
            value={customRange.endDate}
            onChange={(e) => onCustomRangeChange({ ...customRange, endDate: e.target.value })}
            className="text-xs border border-border rounded-lg px-2 py-1.5 bg-surface text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>
      )}

      <button
        type="button"
        onClick={onRefresh}
        disabled={loading}
        aria-label="Refresh dashboard"
        className="inline-flex items-center space-x-1.5 px-3 py-1.5 text-xs font-medium bg-surface border border-border rounded-lg text-foreground hover:bg-muted/50 disabled:opacity-50 cursor-pointer shadow-[var(--iq-shadow-xs)] transition-colors"
      >
        <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
        <span>Refresh</span>
      </button>
    </div>
  );
}
