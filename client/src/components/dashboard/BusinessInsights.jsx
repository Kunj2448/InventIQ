import React, { useMemo } from 'react';
import { Lightbulb, AlertTriangle, TrendingUp, Wallet, CheckCircle2 } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { formatCurrency, formatCount } from '@/utils/formatters';

/**
 * BusinessInsights
 * Deterministic rule-based insights derived strictly from verified dashboard API metrics.
 */
export function BusinessInsights({ data, isAdmin = false, currency = 'INR' }) {
  const insights = useMemo(() => {
    if (!data) return [];
    const list = [];
    const op = data.operational || {};
    const fin = data.financial || {};

    if (Number(op.outOfStockCount || 0) > 0) {
      list.push({
        id: 'out-of-stock',
        tone: 'danger',
        icon: AlertTriangle,
        title: `${op.outOfStockCount} ${op.outOfStockCount === 1 ? 'product is' : 'products are'} out of stock`,
        detail: isAdmin
          ? 'Create a supplier purchase order to restore availability and prevent lost sales.'
          : 'Notify an administrator to restock unavailable catalog items.',
      });
    } else if (Number(op.lowStockCount || 0) > 0) {
      list.push({
        id: 'low-stock',
        tone: 'warning',
        icon: AlertTriangle,
        title: `${op.lowStockCount} ${op.lowStockCount === 1 ? 'item is' : 'items are'} at or below minimum stock`,
        detail: 'Review stock alerts to plan replenishment before inventory runs out.',
      });
    }

    if (op.salesGrowthPct !== null && op.salesGrowthPct !== undefined) {
      if (op.salesGrowthPct >= 10) {
        list.push({
          id: 'sales-growth-up',
          tone: 'success',
          icon: TrendingUp,
          title: `Sales revenue is up ${op.salesGrowthPct}% vs previous period`,
          detail: `${formatCount(op.periodSalesCount, 'order')} totaling ${formatCurrency(
            op.periodSalesRevenue,
            true,
            currency
          )}.`,
        });
      } else if (op.salesGrowthPct <= -10) {
        list.push({
          id: 'sales-growth-down',
          tone: 'warning',
          icon: TrendingUp,
          title: `Sales revenue is down ${Math.abs(op.salesGrowthPct)}% vs previous period`,
          detail: 'Compare top-performing products and category trends to spot shifts in demand.',
        });
      }
    }

    if (isAdmin && Number(fin.periodOutstandingAmount || 0) > 0) {
      list.push({
        id: 'outstanding-receivables',
        tone: 'warning',
        icon: Wallet,
        title: `${formatCurrency(fin.periodOutstandingAmount, true, currency)} in outstanding receivables`,
        detail: 'Follow up on partial or pending invoices from this period.',
      });
    }

    if (list.length === 0) {
      list.push({
        id: 'steady-operations',
        tone: 'success',
        icon: CheckCircle2,
        title: 'Operations are running within healthy thresholds',
        detail: 'No critical stock shortages or overdue receivable spikes detected in this period.',
      });
    }

    return list.slice(0, 3);
  }, [data, isAdmin, currency]);

  const toneStyles = {
    danger: 'text-[var(--iq-destructive)] bg-[var(--iq-destructive-bg)] border-[var(--iq-destructive-border)]',
    warning: 'text-[var(--iq-warning)] bg-[var(--iq-warning-bg)] border-[var(--iq-warning-border)]',
    success: 'text-[var(--iq-success)] bg-[var(--iq-success-bg)] border-[var(--iq-success-border)]',
  };

  return (
    <Card className="h-full flex flex-col">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2">
          <Lightbulb className="h-4 w-4 text-primary" aria-hidden="true" />
          <span>Operational Insights</span>
        </CardTitle>
        <CardDescription>Rule-based highlights computed from live database metrics</CardDescription>
      </CardHeader>
      <CardContent className="space-y-2.5">
        {insights.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.id}
              className="flex items-start gap-3 p-3 rounded-lg border border-border bg-muted/20"
            >
              <span
                className={`h-7 w-7 rounded-md border flex items-center justify-center shrink-0 mt-0.5 ${
                  toneStyles[item.tone] || toneStyles.success
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-foreground">{item.title}</p>
                <p className="text-[11px] text-muted-foreground mt-0.5">{item.detail}</p>
              </div>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
