import React from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { formatCurrency } from '@/utils/formatters';

export function TrendChartCard({ data = [], isAdmin = false, currency = 'INR' }) {
  const hasActivity = data.some((d) => (d.salesRevenue || 0) > 0 || (d.purchaseExpenditure || 0) > 0);
  const totalSales = data.reduce((sum, d) => sum + (d.salesRevenue || 0), 0);

  return (
    <div className="bg-white p-5 rounded-[12px] border border-[#E5E7EB] shadow-xs space-y-3">
      <div className="flex items-center justify-between border-b border-gray-100 pb-3">
        <div>
          <h3 className="text-base font-bold text-[#111827]">
            {isAdmin ? 'Sales & Purchase Trend' : 'Your Sales Trend'}
          </h3>
          <p className="text-xs text-[#6B7280]">Database-aggregated period performance</p>
        </div>
        <span className="text-xs font-bold text-[#111827]">
          Period Sales: {formatCurrency(totalSales, true, currency)}
        </span>
      </div>

      {!hasActivity ? (
        <div className="h-60 flex items-center justify-center text-xs text-[#6B7280]">
          No completed transactions recorded for this period.
        </div>
      ) : (
        <div className="h-60 w-full pt-2">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 5, right: 5, left: -10, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F5F9" />
              <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#6B7280' }} />
              <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#6B7280' }} />
              <Tooltip
                formatter={(val, name) => [
                  val === null ? 'Unavailable' : formatCurrency(val, true, currency),
                  name === 'salesRevenue'
                    ? 'Sales Revenue'
                    : name === 'purchaseExpenditure'
                    ? 'Purchase Expenditure'
                    : name,
                ]}
                contentStyle={{
                  backgroundColor: '#111827',
                  borderRadius: '6px',
                  color: '#fff',
                  fontSize: '11px',
                  border: 'none',
                }}
              />
              <Area
                type="monotone"
                dataKey="salesRevenue"
                stroke="#111827"
                strokeWidth={2}
                fill="#111827"
                fillOpacity={0.08}
              />
              {isAdmin && (
                <Area
                  type="monotone"
                  dataKey="purchaseExpenditure"
                  stroke="#64748B"
                  strokeWidth={1.5}
                  strokeDasharray="4 4"
                  fill="transparent"
                />
              )}
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
