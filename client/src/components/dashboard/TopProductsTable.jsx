import React, { useState } from 'react';
import { Award } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { EmptyState } from '@/components/common/EmptyState';
import { formatCurrency } from '@/utils/formatters';

/**
 * TopProductsTable
 * Displays top-selling products by Revenue or Quantity using archived-safe sale snapshots.
 */
export function TopProductsTable({
  topByRevenue = [],
  topByQuantity = [],
  isAdmin = false,
  currency = 'INR',
}) {
  const [mode, setMode] = useState('revenue');
  const rows = mode === 'quantity' ? topByQuantity : topByRevenue;

  return (
    <Card className="h-full flex flex-col">
      <CardHeader className="pb-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Award className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>Product Performance</span>
            </CardTitle>
            <CardDescription className="mt-1">
              Top 5 products in the selected period
            </CardDescription>
          </div>

          <div
            className="inline-flex items-center rounded-md border border-border bg-muted/40 p-1"
            role="tablist"
            aria-label="Product ranking metric"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'revenue'}
              onClick={() => setMode('revenue')}
              className={`px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer ${
                mode === 'revenue'
                  ? 'bg-surface text-foreground shadow-[var(--iq-shadow-xs)] border border-border'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              By Revenue
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'quantity'}
              onClick={() => setMode('quantity')}
              className={`px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer ${
                mode === 'quantity'
                  ? 'bg-surface text-foreground shadow-[var(--iq-shadow-xs)] border border-border'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              By Quantity
            </button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="flex-1">
        {!Array.isArray(rows) || rows.length === 0 ? (
          <EmptyState
            title="No product sales yet"
            description="Complete sales in this period to see top-performing products."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border text-muted-foreground">
                  <th className="py-2 pr-3 font-medium">Product</th>
                  <th className="py-2 px-2 font-medium text-right">Units</th>
                  <th className="py-2 px-2 font-medium text-right">Revenue</th>
                  {isAdmin && (
                    <th
                      className="py-2 pl-2 font-medium text-right"
                      title="Item-level profit before transaction-level discounts"
                    >
                      Profit (Pre-Disc.)
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((item, idx) => (
                  <tr key={item._id || `${item.sku}-${idx}`} className="hover:bg-muted/30">
                    <td className="py-2.5 pr-3">
                      <p className="font-medium text-foreground truncate max-w-[180px]">
                        {item.productName || 'Catalog Product'}
                      </p>
                      {item.sku && (
                        <p className="text-[11px] text-muted-foreground font-mono">{item.sku}</p>
                      )}
                    </td>
                    <td className="py-2.5 px-2 text-right tabular-nums text-foreground">
                      {item.unitsSold} {item.unit || 'pcs'}
                    </td>
                    <td className="py-2.5 px-2 text-right tabular-nums font-medium text-foreground">
                      {formatCurrency(item.revenue, true, currency)}
                    </td>
                    {isAdmin && (
                      <td className="py-2.5 pl-2 text-right tabular-nums">
                        {item.grossProfit === null || item.grossProfit === undefined ? (
                          <span className="text-muted-foreground">Unavailable</span>
                        ) : (
                          <span className="font-medium text-[var(--iq-success)]">
                            {formatCurrency(item.grossProfit, true, currency)}
                          </span>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
