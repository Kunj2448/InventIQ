import React from 'react';
import { Layers } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { EmptyState } from '@/components/common/EmptyState';
import { formatCurrency } from '@/utils/formatters';

/**
 * CategoryPerformanceChart
 * Admin-only breakdown of period sales revenue and inventory retail value by category.
 */
export function CategoryPerformanceChart({ categories = [], currency = 'INR' }) {
  const sorted = [...(Array.isArray(categories) ? categories : [])]
    .sort((a, b) => Number(b.salesRevenue || 0) - Number(a.salesRevenue || 0))
    .slice(0, 6);

  const maxRevenue = sorted.reduce(
    (max, item) => Math.max(max, Number(item.salesRevenue || 0)),
    0
  );

  return (
    <Card className="h-full flex flex-col">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2">
          <Layers className="h-4 w-4 text-primary" aria-hidden="true" />
          <span>Category Performance</span>
        </CardTitle>
        <CardDescription className="mt-1">
          Period sales and retail stock value by current product category
        </CardDescription>
      </CardHeader>

      <CardContent className="flex-1 flex flex-col justify-between gap-4">
        {sorted.length === 0 ? (
          <EmptyState
            title="No categories found"
            description="Add active products and categories to track category performance."
          />
        ) : (
          <div className="space-y-3">
            {sorted.map((cat) => {
              const rev = Number(cat.salesRevenue || 0);
              const widthPct = maxRevenue > 0 ? Math.max(4, Math.round((rev / maxRevenue) * 100)) : 0;
              return (
                <div key={cat._id || cat.categoryName} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <span className="font-medium text-foreground truncate block">
                        {cat.categoryName || 'Uncategorized'}
                      </span>
                      <span className="text-[11px] text-muted-foreground tabular-nums">
                        {cat.productCount} SKUs · {cat.totalStock} in stock
                        {cat.inventoryRetailValue !== undefined &&
                          ` · Stock ${formatCurrency(cat.inventoryRetailValue, false, currency)}`}
                      </span>
                    </div>
                    <span className="font-semibold text-foreground tabular-nums shrink-0">
                      {formatCurrency(rev, true, currency)}
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                    <div
                      className="h-full bg-primary rounded-full transition-all duration-300"
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <p className="text-[11px] text-muted-foreground pt-2 border-t border-border">
          Category attribution reflects each product&apos;s current category assignment.
        </p>
      </CardContent>
    </Card>
  );
}
