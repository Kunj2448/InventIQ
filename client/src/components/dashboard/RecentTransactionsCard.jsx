import React from 'react';
import { Link } from 'react-router-dom';
import { Receipt, ArrowUpRight } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { EmptyState } from '@/components/common/EmptyState';
import { formatCurrency, formatDate } from '@/utils/formatters';

export function RecentTransactionsCard({
  title,
  items = [],
  type = 'sale',
  currency = 'INR',
  timeZone = 'Asia/Kolkata',
  viewAllTo,
}) {
  const linkTo = viewAllTo || (type === 'sale' ? '/sales' : '/purchases');

  return (
    <Card className="h-full flex flex-col">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-sm">
            <Receipt className="h-4 w-4 text-primary" aria-hidden="true" />
            <span>{title}</span>
          </CardTitle>
          <Link
            to={linkTo}
            className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
          >
            <span>View all</span>
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </CardHeader>

      <CardContent className="flex-1">
        {!Array.isArray(items) || items.length === 0 ? (
          <EmptyState
            title={type === 'sale' ? 'No recent sales' : 'No recent purchases'}
            description={
              type === 'sale'
                ? 'Sales transactions will appear here as they are billed.'
                : 'Supplier purchase orders will appear here once recorded.'
            }
          />
        ) : (
          <div className="divide-y divide-border text-xs">
            {items.map((tx) => (
              <div key={tx._id} className="py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold text-foreground truncate font-mono">
                    {tx.invoiceNumber}
                  </p>
                  <p className="text-[11px] text-muted-foreground truncate mt-0.5">
                    {formatDate(type === 'sale' ? tx.saleDate : tx.purchaseDate, timeZone)}
                    {type === 'purchase' && tx.supplier?.supplierName
                      ? ` · ${tx.supplier.supplierName}`
                      : ''}
                    {type === 'sale' && tx.soldBy?.fullName ? ` · ${tx.soldBy.fullName}` : ''}
                  </p>
                </div>
                <div className="text-right shrink-0 space-y-1">
                  <p className="font-semibold text-foreground tabular-nums">
                    {formatCurrency(tx.totalAmount, true, currency)}
                  </p>
                  <div>
                    <StatusBadge status={tx.paymentStatus} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
