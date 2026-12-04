import React from 'react';

export function MetricCard({ title, value, subtitle, growthPct, icon: Icon }) {
  const isUnavailable = value === null || value === undefined || value === 'Unavailable';

  return (
    <div className="bg-white p-5 rounded-[12px] border border-[#E5E7EB] shadow-xs flex flex-col justify-between space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-[#6B7280]">{title}</span>
        {Icon && (
          <div className="p-2 rounded-lg bg-slate-100 text-slate-700">
            <Icon className="h-4 w-4" />
          </div>
        )}
      </div>

      <div className="flex items-baseline justify-between gap-2">
        <p className={`text-2xl font-bold tracking-tight ${isUnavailable ? 'text-amber-700 text-base' : 'text-[#111827]'}`}>
          {isUnavailable ? 'Unavailable' : value}
        </p>
        {growthPct !== null && growthPct !== undefined && (
          <span
            className={`text-[11px] font-semibold px-1.5 py-0.5 rounded ${
              growthPct > 0
                ? 'bg-emerald-50 text-emerald-700'
                : growthPct < 0
                ? 'bg-rose-50 text-rose-700'
                : 'bg-slate-100 text-slate-600'
            }`}
          >
            {growthPct > 0 ? `+${growthPct}%` : `${growthPct}%`}
          </span>
        )}
      </div>

      {subtitle && <p className="text-[11px] text-[#6B7280]">{subtitle}</p>}
    </div>
  );
}
