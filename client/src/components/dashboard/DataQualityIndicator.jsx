import React from 'react';
import { ShieldCheck } from 'lucide-react';
import { InlineAlert } from '@/components/ui/InlineAlert';
import { Badge } from '@/components/ui/Badge';

/**
 * DataQualityIndicator
 * Communicates historical cost snapshot completeness for Admin financial metrics.
 */
export function DataQualityIndicator({
  hasUnverifiedCost,
  unverifiedSalesCount = 0,
  compactWhenVerified = false,
}) {
  if (!hasUnverifiedCost) {
    if (compactWhenVerified) {
      return (
        <Badge variant="success" size="xs" showDot className="gap-1">
          <span>Costs Verified</span>
        </Badge>
      );
    }
    return (
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <Badge variant="success" className="gap-1">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Verified Cost Snapshots</span>
        </Badge>
        <span className="hidden sm:inline">
          All sales in this period have verified historical unit cost snapshots.
        </span>
      </div>
    );
  }

  return (
    <InlineAlert
      variant="warning"
      title={`Historical cost data incomplete (${unverifiedSalesCount} ${
        unverifiedSalesCount === 1 ? 'sale' : 'sales'
      })`}
    >
      <p>
        COGS, Gross Profit, and Gross Margin are marked as <strong>Unavailable</strong> for this
        period because {unverifiedSalesCount} historical{' '}
        {unverifiedSalesCount === 1 ? 'transaction lacks' : 'transactions lack'} verified unit cost
        snapshots. Revenue and tax totals remain exact.
      </p>
    </InlineAlert>
  );
}
