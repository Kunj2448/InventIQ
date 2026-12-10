import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { formatCurrency, formatCount } from '@/utils/formatters';

/**
 * InventoryHealthCard
 * Live inventory valuation (Admin), proportional stock distribution with 1-decimal precision,
 * and integrated Requires Attention SKUs.
 */
export function InventoryHealthCard({
  operational = {},
  financial = null,
  lowStockProducts = [],
  isAdmin = false,
  currency = 'INR',
}) {
  const total = Number(operational.totalActiveProducts || 0);
  const inStock = Number(operational.inStockCount || 0);
  const lowStock = Number(operational.lowStockCount || 0);
  const outOfStock = Number(operational.outOfStockCount || 0);

  const pctNum = (count) => (total > 0 ? (count / total) * 100 : 0);
  const pctLabel = (count) => {
    const val = pctNum(count);
    return Number.isInteger(val) ? `${val}%` : `${val.toFixed(1)}%`;
  };

  const buckets = [
    {
      key: 'in_stock',
      label: 'In Stock',
      count: inStock,
      pct: pctNum(inStock),
      pctText: pctLabel(inStock),
      dotClass: 'bg-[var(--iq-success)]',
      to: '/products?status=in_stock',
    },
    {
      key: 'low_stock',
      label: 'Low',
      count: lowStock,
      pct: pctNum(lowStock),
      pctText: pctLabel(lowStock),
      dotClass: 'bg-[var(--iq-warning)]',
      to: '/products?status=low_stock',
    },
    {
      key: 'out_of_stock',
      label: 'Out',
      count: outOfStock,
      pct: pctNum(outOfStock),
      pctText: pctLabel(outOfStock),
      dotClass: 'bg-[var(--iq-destructive)]',
      to: '/products?status=out_of_stock',
    },
  ];

  const attentionItems = Array.isArray(lowStockProducts) ? lowStockProducts.slice(0, 4) : [];

  return (
    <section
      aria-label="Live inventory health"
      className="h-full rounded-[8px] border border-border bg-surface flex flex-col"
    >
      <div className="px-4 py-3 border-b border-border flex items-center justify-between gap-2">
        <h3 className="text-[13px] font-semibold text-foreground">Live Inventory Health</h3>
        <Link
          to="/products"
          className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
        >
          <span>Catalog</span>
          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      <div className="p-4 flex-1 flex flex-col gap-4">
        {isAdmin && financial ? (
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <p className="text-xs text-muted-foreground">Current Stock Cost Value</p>
              <p className="text-[11px] text-muted-foreground mt-0.5 tabular-nums">
                Retail: {formatCurrency(financial.inventoryRetailValue, true, currency)} · {formatCount(total, 'SKU')}
              </p>
            </div>
            <p className="text-lg font-bold text-foreground tabular-nums">
              {formatCurrency(financial.inventoryCostValue, true, currency)}
            </p>
          </div>
        ) : (
          <div className="flex items-baseline justify-between gap-2">
            <p className="text-xs text-muted-foreground">Active Catalog SKUs</p>
            <p className="text-lg font-bold text-foreground tabular-nums">{total}</p>
          </div>
        )}

        <div>
          <div
            className="h-2 w-full rounded-[4px] bg-muted overflow-hidden flex gap-0.5"
            role="img"
            aria-label={`Stock distribution: ${inStock} in stock, ${lowStock} low stock, ${outOfStock} out of stock`}
          >
            {buckets.map(
              (b) =>
                b.pct > 0 && (
                  <div
                    key={b.key}
                    style={{ width: `${b.pct}%` }}
                    className={b.dotClass}
                  />
                )
            )}
          </div>

          <div className="mt-2.5 grid grid-cols-3 gap-2">
            {buckets.map((b) => (
              <Link
                key={b.key}
                to={b.to}
                className="rounded-[5px] px-2 py-1.5 hover:bg-surface-hover transition-colors"
              >
                <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                  <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${b.dotClass}`} />
                  <span>{b.label}</span>
                </div>
                <div className="mt-0.5 text-xs font-semibold text-foreground tabular-nums">
                  {b.count} <span className="font-normal text-muted-foreground">({b.pctText})</span>
                </div>
              </Link>
            ))}
          </div>
        </div>

        <div className="pt-3 border-t border-border flex-1 flex flex-col">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-foreground">Requires Attention</span>
            {attentionItems.length > 0 && (
              <Link
                to="/products?status=low_stock"
                className="text-[11px] font-medium text-primary hover:underline"
              >
                View all
              </Link>
            )}
          </div>

          {total === 0 ? (
            <div className="my-auto py-3 space-y-2">
              <p className="text-xs text-muted-foreground">
                No products in catalog yet. Add products to monitor stock health.
              </p>
              {isAdmin && (
                <Link
                  to="/products/new"
                  className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                >
                  <span>Add your first product</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              )}
            </div>
          ) : attentionItems.length === 0 ? (
            <p className="text-xs text-muted-foreground my-auto py-3">
              All active SKUs are above their low-stock thresholds.
            </p>
          ) : (
            <div className="space-y-1.5">
              {attentionItems.map((item) => {
                const isOut = Number(item.stockQuantity || 0) <= 0;
                return (
                  <Link
                    key={item._id}
                    to={`/products?search=${encodeURIComponent(item.sku || item.productName)}`}
                    className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-[5px] border border-border bg-background hover:bg-surface-hover transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-foreground truncate">{item.productName}</p>
                      <p className="text-[11px] font-mono text-muted-foreground truncate">
                        {item.sku} · Min {item.lowStockThreshold ?? 5}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 px-1.5 py-0.5 rounded-[4px] text-[11px] font-semibold tabular-nums ${
                        isOut
                          ? 'bg-[var(--iq-destructive-bg)] text-[var(--iq-destructive)]'
                          : 'bg-[var(--iq-warning-bg)] text-[var(--iq-warning)]'
                      }`}
                    >
                      {item.stockQuantity} {item.unit || 'left'}
                    </span>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
