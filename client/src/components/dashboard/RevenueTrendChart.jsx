import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { TrendingUp } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { EmptyState } from '@/components/common/EmptyState';
import {
  CHART_AXIS_PROPS,
  CHART_COLORS,
  CHART_GRID_PROPS,
  CHART_TOOLTIP_STYLE,
} from '@/lib/chartTheme';
import { formatCurrency } from '@/utils/formatters';

/**
 * RevenueTrendChart
 * Interactive BI trend chart supporting Sales, Net Sales (Excl. Tax), Purchases (Admin),
 * Gross Profit (Admin), and Orders over time.
 */
export function RevenueTrendChart({
  data = [],
  isAdmin = false,
  currency = 'INR',
  granularity = 'day',
}) {
  const seriesOptions = useMemo(() => {
    const base = [
      {
        key: 'salesRevenue',
        label: 'Total Sales',
        color: CHART_COLORS.primary,
        type: 'area',
        isCurrency: true,
      },
      {
        key: 'netSalesExclTax',
        label: 'Net Sales (Excl. Tax)',
        color: CHART_COLORS.info,
        type: 'area',
        isCurrency: true,
      },
    ];
    if (isAdmin) {
      base.push(
        {
          key: 'purchaseExpenditure',
          label: 'Purchases',
          color: CHART_COLORS.warning,
          type: 'bar',
          isCurrency: true,
        },
        {
          key: 'grossProfit',
          label: 'Gross Profit',
          color: CHART_COLORS.success,
          type: 'area',
          isCurrency: true,
        }
      );
    }
    base.push({
      key: 'orders',
      label: 'Orders',
      color: CHART_COLORS.purple,
      type: 'bar',
      isCurrency: false,
    });
    return base;
  }, [isAdmin]);

  const [selectedKey, setSelectedKey] = useState('salesRevenue');

  const activeSeries =
    seriesOptions.find((opt) => opt.key === selectedKey) || seriesOptions[0];

  const hasAnyValues = useMemo(() => {
    if (!Array.isArray(data) || data.length === 0) return false;
    return data.some((point) => Number(point[activeSeries.key] || 0) !== 0);
  }, [data, activeSeries.key]);

  const hasNullProfit =
    activeSeries.key === 'grossProfit' &&
    data.some((point) => point.grossProfit === null || point.grossProfit === undefined);

  const periodTotal = useMemo(() => {
    if (!Array.isArray(data) || hasNullProfit) return null;
    return data.reduce((sum, item) => sum + Number(item[activeSeries.key] || 0), 0);
  }, [data, activeSeries.key, hasNullProfit]);

  const formatValue = (val) => {
    if (val === null || val === undefined) return 'Unavailable';
    return activeSeries.isCurrency ? formatCurrency(val, false, currency) : `${val}`;
  };

  return (
    <Card className="h-full flex flex-col">
      <CardHeader className="pb-3">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>Performance Trend</span>
            </CardTitle>
            <CardDescription className="mt-1">
              {granularity === 'month' ? 'Monthly' : 'Daily'} {activeSeries.label.toLowerCase()} across
              the selected period
            </CardDescription>
          </div>

          <div
            className="flex flex-wrap items-center gap-1 rounded-md border border-border bg-muted/40 p-1"
            role="tablist"
            aria-label="Chart metric selector"
          >
            {seriesOptions.map((option) => {
              const active = option.key === activeSeries.key;
              return (
                <button
                  key={option.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedKey(option.key)}
                  className={`px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-surface text-foreground shadow-[var(--iq-shadow-xs)] border border-border'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>
      </CardHeader>

      <CardContent className="flex-1 flex flex-col justify-between">
        {!Array.isArray(data) || data.length === 0 || (!hasAnyValues && !hasNullProfit) ? (
          <div className="py-10">
            <EmptyState
              title="No trend activity yet"
              description={`No ${activeSeries.label.toLowerCase()} recorded during this period.`}
            />
          </div>
        ) : hasNullProfit ? (
          <div className="py-10">
            <EmptyState
              title="Gross profit unavailable"
              description="One or more days in this period contain sales without verified historical cost snapshots."
            />
          </div>
        ) : (
          <>
            <div
              className="h-72 w-full"
              role="img"
              aria-label={`${activeSeries.label} ${granularity === 'month' ? 'monthly' : 'daily'} trend chart`}
            >
              <ResponsiveContainer width="100%" height="100%">
                {activeSeries.type === 'bar' ? (
                  <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid {...CHART_GRID_PROPS} />
                    <XAxis dataKey="label" {...CHART_AXIS_PROPS} />
                    <YAxis
                      {...CHART_AXIS_PROPS}
                      width={activeSeries.isCurrency ? 64 : 40}
                      tickFormatter={(v) =>
                        activeSeries.isCurrency ? formatCurrency(v, false, currency) : v
                      }
                    />
                    <Tooltip
                      contentStyle={CHART_TOOLTIP_STYLE}
                      formatter={(val) => [formatValue(val), activeSeries.label]}
                    />
                    <Bar
                      dataKey={activeSeries.key}
                      name={activeSeries.label}
                      fill={activeSeries.color}
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                ) : (
                  <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id={`iq-grad-${activeSeries.key}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={activeSeries.color} stopOpacity={0.28} />
                        <stop offset="95%" stopColor={activeSeries.color} stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid {...CHART_GRID_PROPS} />
                    <XAxis dataKey="label" {...CHART_AXIS_PROPS} />
                    <YAxis
                      {...CHART_AXIS_PROPS}
                      width={64}
                      tickFormatter={(v) => formatCurrency(v, false, currency)}
                    />
                    <Tooltip
                      contentStyle={CHART_TOOLTIP_STYLE}
                      formatter={(val) => [formatValue(val), activeSeries.label]}
                    />
                    <Area
                      type="monotone"
                      dataKey={activeSeries.key}
                      name={activeSeries.label}
                      stroke={activeSeries.color}
                      strokeWidth={2}
                      fill={`url(#iq-grad-${activeSeries.key})`}
                      activeDot={{ r: 5 }}
                    />
                  </AreaChart>
                )}
              </ResponsiveContainer>
            </div>

            <div className="mt-3 pt-3 border-t border-border flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>
                Showing {data.length} {granularity === 'month' ? 'monthly' : 'daily'} intervals
              </span>
              <span className="font-medium text-foreground tabular-nums">
                Period {activeSeries.label}: {formatValue(periodTotal)}
              </span>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
