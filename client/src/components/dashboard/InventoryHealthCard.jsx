import React from 'react';
import { Link } from 'react-router-dom';
import { Boxes, ArrowUpRight } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { formatCurrency } from '@/utils/formatters';

/**
 * InventoryHealthCard
 * Displays real-time stock status distribution with drill-down links and Admin inventory valuation.
 */
export function InventoryHealthCard({
  operational = {},
  financial = null,
  isAdmin = false,
  currency = 'INR',
}) {
  const total = Number(operational.totalActiveProducts || 0);
  const inStock = Number(operational.inStockCount || 0);
  const lowStock = Number(operational.lowStockCount || 0);
  const outOfStock = Number(operational.outOfStockCount || 0);

  const pct = (count) => (total > 0 ? Math.round((count / total) * 100) : 0);

  const buckets = [
    {
      key: 'in_stock',
      status: 'in_stock',
      count: inStock,
      percent: pct(inStock),
      barClass: 'bg-[var(--iq-success)]',
      to: '/products?status=in_stock',
    },
    {
      key: 'low_stock',
      status: 'low_stock',
      count: lowStock,
      percent: pct(lowStock),
      barClass: 'bg-[var(--iq-warning)]',
      to: '/products?status=low_stock',
    },
    {
      key: 'out_of_stock',
      status: 'out_of_stock',
      count: outOfStock,
      percent: pct(outOfStock),
      barClass: 'bg-[var(--iq-destructive)]',
      to: '/products?status=out_of_stock',
    },
  ];

  return (
    <Card className="h-full flex flex-col">
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Boxes className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>Inventory Health</span>
            </CardTitle>
            <CardDescription className="mt-1">
              {total} active catalog {total === 1 ? 'product' : 'products'}
            </CardDescription>
          </div>
          <Link
            to="/products"
            className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
          >
            <span>Catalog</span>
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </CardHeader>

      <CardContent className="flex-1 flex flex-col justify-between gap-4">
        <div className="space-y-4">
          {/* Segmented stock distribution bar */}
          <div
            className="h-3 w-full rounded-full bg-muted overflow-hidden flex"
            role="img"
            aria-label={`Inventory distribution: ${inStock} in stock, ${lowStock} low stock, ${outOfStock} out of stock`}
          >
            {total > 0 &&
              buckets.map((b) =>
                b.count > 0 ? (
                  <div
                    key={b.key}
                    className={`${b.barClass} h-full transition-all duration-300`}
                    style={{ width: `${(b.count / total) * 100}%` }}
                  />
                ) : null
              )}
          </div>

          <div className="space-y-2.5">
            {buckets.map((b) => (
              <Link
                key={b.key}
                to={b.to}
                className="flex items-center justify-between p-2.5 rounded-md border border-border hover:bg-muted/40 transition-colors"
              >
                <div className="flex items-center gap-2.5">
                  <StatusBadge status={b.status} />
                </div>
                <div className="flex items-center gap-3 tabular-nums text-xs">
                  <span className="font-semibold text-foreground">{b.count}</span>
                  <span className="text-muted-foreground w-9 text-right">{b.percent}%</span>
                </div>
              </Link>
            ))}
          </div>
        </div>

        {isAdmin && financial && (
          <div className="pt-3 border-t border-border grid grid-cols-2 gap-3 text-xs">
            <div>
              <p className="text-muted-foreground">Inventory Cost</p>
              <p className="font-semibold text-foreground tabular-nums mt-0.5">
                {formatCurrency(financial.inventoryCostValue, true, currency)}
              </p>
            </div>
            <div>
              <p className="text-muted-foreground">Retail Value</p>
              <p className="font-semibold text-foreground tabular-nums mt-0.5">
                {formatCurrency(financial.inventoryRetailValue, true, currency)}
              </p>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
