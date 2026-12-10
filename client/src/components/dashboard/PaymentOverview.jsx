import React from 'react';
import { Wallet } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { formatCurrency } from '@/utils/formatters';

/**
 * PaymentOverview
 * Admin-only receivables and payment status breakdown for the selected period.
 */
export function PaymentOverview({ financial = {}, currency = 'INR' }) {
  const totalPayable = Number(financial.periodTotalPayable || 0);
  const collected = Number(financial.periodCollectedAmount || 0);
  const outstanding = Number(financial.periodOutstandingAmount || 0);
  const collectionPct =
    totalPayable > 0 ? Math.min(100, Math.round((collected / totalPayable) * 100)) : 0;

  const breakdown = financial.paymentBreakdown || {};
  const paidCount = Number(breakdown.paidCount || 0);
  const partialCount = Number(breakdown.partialCount || 0);
  const pendingCount = Number(breakdown.pendingCount || 0);
  const legacyCount = Number(breakdown.legacyWithoutPaidAmountCount || 0);

  return (
    <Card className="h-full flex flex-col">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2">
          <Wallet className="h-4 w-4 text-primary" aria-hidden="true" />
          <span>Payment &amp; Receivables</span>
        </CardTitle>
        <CardDescription className="mt-1">
          Collection progress across tax-inclusive sales payable
        </CardDescription>
      </CardHeader>

      <CardContent className="flex-1 flex flex-col justify-between gap-4 @container">
        <div className="space-y-3">
          <div className="grid grid-cols-1 @[420px]:grid-cols-3 gap-2.5 text-xs">
            <div className="rounded-md border border-border p-2.5 bg-muted/20 min-w-0">
              <p className="text-muted-foreground">Total Payable</p>
              <p className="font-semibold text-foreground tabular-nums mt-1 text-sm whitespace-nowrap">
                {formatCurrency(totalPayable, true, currency)}
              </p>
            </div>
            <div className="rounded-md border border-border p-2.5 bg-[var(--iq-success-bg)]/50 min-w-0">
              <p className="text-muted-foreground">Collected</p>
              <p className="font-semibold text-[var(--iq-success)] tabular-nums mt-1 text-sm whitespace-nowrap">
                {formatCurrency(collected, true, currency)}
              </p>
            </div>
            <div className="rounded-md border border-border p-2.5 bg-[var(--iq-warning-bg)]/50 min-w-0">
              <p className="text-muted-foreground">Outstanding</p>
              <p className="font-semibold text-[var(--iq-warning)] tabular-nums mt-1 text-sm whitespace-nowrap">
                {formatCurrency(outstanding, true, currency)}
              </p>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="text-muted-foreground">Collection rate</span>
              <span className="font-semibold text-foreground tabular-nums">{collectionPct}%</span>
            </div>
            <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
              <div
                className="h-full bg-[var(--iq-success)] transition-all duration-300"
                style={{ width: `${collectionPct}%` }}
              />
            </div>
          </div>
        </div>

        <div className="space-y-2 pt-3 border-t border-border">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <StatusBadge status="paid" />
              <span className="font-semibold tabular-nums text-foreground">{paidCount}</span>
            </div>
            <div className="flex items-center gap-2">
              <StatusBadge status="partial" />
              <span className="font-semibold tabular-nums text-foreground">{partialCount}</span>
            </div>
            <div className="flex items-center gap-2">
              <StatusBadge status="pending" />
              <span className="font-semibold tabular-nums text-foreground">{pendingCount}</span>
            </div>
          </div>

          {legacyCount > 0 && (
            <p className="text-[11px] text-muted-foreground">
              {legacyCount} legacy {legacyCount === 1 ? 'sale' : 'sales'} without recorded{' '}
              <code>paidAmount</code> inferred from payment status.
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
