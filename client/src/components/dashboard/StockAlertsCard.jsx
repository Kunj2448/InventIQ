import React from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowUpRight } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { EmptyState } from '@/components/common/EmptyState';

export function StockAlertsCard({ lowStockProducts = [] }) {
  return (
    <Card className="h-full flex flex-col">
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-sm">
              <AlertTriangle className="h-4 w-4 text-[var(--iq-warning)]" aria-hidden="true" />
              <span>Stock Alerts</span>
            </CardTitle>
            <CardDescription className="mt-1">
              Out-of-stock and low-stock items prioritized
            </CardDescription>
          </div>
          <Link
            to="/products?status=low_stock"
            className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline shrink-0"
          >
            <span>Restock</span>
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </CardHeader>

      <CardContent className="flex-1">
        {!Array.isArray(lowStockProducts) || lowStockProducts.length === 0 ? (
          <EmptyState
            title="All stock levels healthy"
            description="No active products are currently at or below minimum stock thresholds."
          />
        ) : (
          <div className="divide-y divide-border text-xs">
            {lowStockProducts.slice(0, 6).map((prod) => {
              const isOut = Number(prod.stockQuantity || 0) === 0;
              return (
                <div key={prod._id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium text-foreground truncate">{prod.productName}</p>
                    <p className="text-[11px] text-muted-foreground font-mono truncate">
                      {prod.sku}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="tabular-nums font-semibold text-foreground">
                      {prod.stockQuantity}/{prod.minimumStock} {prod.unit || 'pcs'}
                    </span>
                    <StatusBadge status={isOut ? 'out_of_stock' : 'low_stock'} />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
