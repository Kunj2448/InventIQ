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
import {
  CHART_COLORS,
  CHART_AXIS_PROPS,
  CHART_GRID_PROPS,
  CHART_TOOLTIP_STYLE,
} from '@/lib/chartTheme';

export function TrendChartCard({ data = [], isAdmin = false, currency = 'INR' }) {
  const hasActivity = data.some((d) => (d.salesRevenue || 0) > 0 || (d.purchaseExpenditure || 0) > 0);
  const totalSales = data.reduce((sum, d) => sum + (d.salesRevenue || 0), 0);

  return (
    <div className="bg-surface p-5 rounded-lg border border-border shadow-[var(--iq-shadow-xs)] space-y-3">
      <div className="flex items-center justify-between border-b border-border pb-3">
        <div>
          <h3 className="text-base font-semibold text-foreground">
            {isAdmin ? 'Sales & Purchase Trend' : 'Your Sales Trend'}
          </h3>
          <p className="text-xs text-muted-foreground">Database-aggregated period performance</p>
        </div>
        <span className="text-xs font-semibold text-foreground tabular-nums">
          Period Sales: {formatCurrency(totalSales, true, currency)}
        </span>
      </div>

      {!hasActivity ? (
        <div className="h-60 flex items-center justify-center text-xs text-muted-foreground">
          No completed transactions recorded for this period.
        </div>
      ) : (
        <div className="h-60 w-full pt-2">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 5, right: 5, left: -10, bottom: 0 }}>
              <CartesianGrid {...CHART_GRID_PROPS} />
              <XAxis dataKey="label" {...CHART_AXIS_PROPS} />
              <YAxis {...CHART_AXIS_PROPS} />
              <Tooltip
                formatter={(val, name) => [
                  val === null ? 'Unavailable' : formatCurrency(val, true, currency),
                  name === 'salesRevenue'
                    ? 'Sales Revenue'
                    : name === 'purchaseExpenditure'
                    ? 'Purchase Expenditure'
                    : name,
                ]}
                contentStyle={CHART_TOOLTIP_STYLE}
              />
              <Area
                type="monotone"
                dataKey="salesRevenue"
                stroke={CHART_COLORS.sales}
                strokeWidth={2}
                fill={CHART_COLORS.sales}
                fillOpacity={0.12}
              />
              {isAdmin && (
                <Area
                  type="monotone"
                  dataKey="purchaseExpenditure"
                  stroke={CHART_COLORS.purchases}
                  strokeWidth={1.75}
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
