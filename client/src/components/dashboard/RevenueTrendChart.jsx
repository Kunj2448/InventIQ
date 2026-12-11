import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import {
  CHART_AXIS_PROPS,
  CHART_COLORS,
  CHART_GRID_PROPS,
  CHART_TOOLTIP_STYLE,
} from '@/lib/chartTheme';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { formatCurrency, formatCompactCurrency, formatCount } from '@/utils/formatters';

/**
 * RevenueTrendChart
 * Multi-series financial & operational visualization using actual daily data points
 * (no smooth curve interpolation).
 */
export function RevenueTrendChart({
  data = [],
  isAdmin = false,
  currency = 'INR',
  granularity = 'day',
  embedded = false,
  emptyAction = null,
}) {
  const modeOptions = useMemo(() => {
    if (!isAdmin) {
      return [
        { value: 'sales', label: 'Sales' },
        { value: 'orders', label: 'Orders' },
      ];
    }
    return [
      { value: 'comparison', label: 'Sales vs Purchases' },
      { value: 'profit', label: 'Gross Profit' },
      { value: 'orders', label: 'Orders' },
    ];
  }, [isAdmin]);

  const [mode, setMode] = useState(isAdmin ? 'comparison' : 'sales');

  const hasAnyValues = useMemo(() => {
    if (!Array.isArray(data) || data.length === 0) return false;
    return data.some(
      (p) =>
        Number(p.salesRevenue || 0) !== 0 ||
        Number(p.netSalesExclTax || 0) !== 0 ||
        Number(p.purchaseExpenditure || 0) !== 0 ||
        Number(p.orders || 0) !== 0
    );
  }, [data]);

  const hasNullProfit =
    mode === 'profit' &&
    data.some((point) => point.grossProfit === null || point.grossProfit === undefined);

  const formatVal = (val, isCurrency = true) => {
    if (val === null || val === undefined) return 'Unavailable';
    return isCurrency ? formatCurrency(val, true, currency) : formatCount(val, 'order');
  };

  const renderChart = () => {
    if (!hasAnyValues) {
      return (
        <div className="min-h-[140px] py-6 px-4 flex flex-col items-center justify-center text-center gap-2 text-xs text-muted-foreground">
          <p>No {granularity === 'month' ? 'monthly' : 'daily'} transactions recorded for this period.</p>
          {emptyAction && (
            <Link
              to={emptyAction.to}
              className="inline-flex items-center px-3 py-1.5 rounded-[5px] border border-border bg-surface text-foreground font-medium hover:bg-surface-hover transition-colors"
            >
              {emptyAction.label}
            </Link>
          )}
        </div>
      );
    }

    if (hasNullProfit) {
      return (
        <div className="h-56 flex flex-col items-center justify-center text-center px-4">
          <p className="text-xs font-semibold text-[var(--iq-warning)]">
            Gross profit series unavailable for this period
          </p>
          <p className="text-xs text-muted-foreground mt-1 max-w-md">
            One or more historical sales in this range lack verified unit cost snapshots.
          </p>
        </div>
      );
    }

    if (mode === 'comparison' && isAdmin) {
      return (
        <ResponsiveContainer width="100%" height={224}>
          <BarChart data={data} margin={{ top: 8, right: 12, left: 4, bottom: 0 }} barGap={4}>
            <CartesianGrid {...CHART_GRID_PROPS} />
            <XAxis dataKey="label" {...CHART_AXIS_PROPS} />
            <YAxis
              {...CHART_AXIS_PROPS}
              width={64}
              domain={[0, 'auto']}
              tickFormatter={(v) => formatCompactCurrency(v, currency)}
            />
            <Tooltip
              contentStyle={CHART_TOOLTIP_STYLE}
              formatter={(value, name) => [formatVal(value, true), name]}
            />
            <Bar
              isAnimationActive={false}
              dataKey="netSalesExclTax"
              name="Net Sales (Excl. Tax)"
              fill={CHART_COLORS.primary}
              radius={[3, 3, 0, 0]}
              maxBarSize={24}
            />
            <Bar
              isAnimationActive={false}
              dataKey="purchaseExpenditure"
              name="Purchases"
              fill={CHART_COLORS.warning}
              radius={[3, 3, 0, 0]}
              maxBarSize={24}
            />
          </BarChart>
        </ResponsiveContainer>
      );
    }

    if (mode === 'profit' && isAdmin) {
      return (
        <ResponsiveContainer width="100%" height={224}>
          <LineChart data={data} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
            <CartesianGrid {...CHART_GRID_PROPS} />
            <XAxis dataKey="label" {...CHART_AXIS_PROPS} />
            <YAxis
              {...CHART_AXIS_PROPS}
              width={64}
              domain={[0, 'auto']}
              tickFormatter={(v) => formatCompactCurrency(v, currency)}
            />
            <Tooltip
              contentStyle={CHART_TOOLTIP_STYLE}
              formatter={(value, name) => [formatVal(value, true), name]}
            />
            <Line
              isAnimationActive={false}
              type="linear"
              dataKey="netSalesExclTax"
              name="Net Sales (Excl. Tax)"
              stroke={CHART_COLORS.info}
              strokeWidth={1.75}
              dot={{ r: 2.5 }}
            />
            <Line
              isAnimationActive={false}
              type="linear"
              dataKey="grossProfit"
              name="Gross Profit"
              stroke={CHART_COLORS.success}
              strokeWidth={2}
              dot={{ r: 3 }}
            />
          </LineChart>
        </ResponsiveContainer>
      );
    }

    if (mode === 'orders') {
      return (
        <ResponsiveContainer width="100%" height={224}>
          <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid {...CHART_GRID_PROPS} />
            <XAxis dataKey="label" {...CHART_AXIS_PROPS} />
            <YAxis {...CHART_AXIS_PROPS} width={40} domain={[0, 'auto']} allowDecimals={false} />
            <Tooltip
              contentStyle={CHART_TOOLTIP_STYLE}
              formatter={(value) => [formatVal(value, false), 'Orders']}
            />
            <Bar
              isAnimationActive={false}
              dataKey="orders"
              name="Orders"
              fill={CHART_COLORS.primary}
              radius={[3, 3, 0, 0]}
              maxBarSize={26}
            />
          </BarChart>
        </ResponsiveContainer>
      );
    }

    return (
      <ResponsiveContainer width="100%" height={224}>
        <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid {...CHART_GRID_PROPS} />
          <XAxis dataKey="label" {...CHART_AXIS_PROPS} />
          <YAxis
            {...CHART_AXIS_PROPS}
            width={56}
            domain={[0, 'auto']}
            tickFormatter={(v) => formatCurrency(v, false, currency)}
          />
          <Tooltip
            contentStyle={CHART_TOOLTIP_STYLE}
            formatter={(value) => [formatVal(value, true), 'Total Payable']}
          />
          <Bar
            isAnimationActive={false}
            dataKey="salesRevenue"
            name="Total Payable"
            fill={CHART_COLORS.primary}
            radius={[3, 3, 0, 0]}
            maxBarSize={26}
          />
        </BarChart>
      </ResponsiveContainer>
    );
  };

  return (
    <div className={embedded ? 'p-4' : 'rounded-[8px] border border-border bg-surface p-4'}>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div>
          <h2 className="text-[13px] font-semibold text-foreground">
            {isAdmin ? 'Financial Trend (Actual Daily Data)' : 'Daily Sales Performance'}
          </h2>
          {mode === 'comparison' && isAdmin && (
            <div className="flex items-center gap-4 mt-1 text-[11.5px] text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-[2px]" style={{ background: CHART_COLORS.primary }} />
                Net Sales (Excl. Tax)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-[2px]" style={{ background: CHART_COLORS.warning }} />
                Purchases
              </span>
            </div>
          )}
        </div>

        <SegmentedControl
          size="sm"
          options={modeOptions}
          value={mode}
          onChange={setMode}
          ariaLabel="Chart series mode"
        />
      </div>

      {renderChart()}
    </div>
  );
}
