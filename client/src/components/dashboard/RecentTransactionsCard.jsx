import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { StatusIndicator } from '@/components/ui/StatusBadge';
import { EmptyState } from '@/components/common/EmptyState';
import { formatCurrency, formatDate } from '@/utils/formatters';

export function RecentTransactionsCard({
  title,
  items = [],
  type = 'sale',
  currency = 'INR',
  timeZone = 'Asia/Kolkata',
  viewAllTo,
  embedded = false,
}) {
  const linkTo = viewAllTo || (type === 'sale' ? '/sales' : '/purchases');

  const content =
    !Array.isArray(items) || items.length === 0 ? (
      <EmptyState
        framed={false}
        title={type === 'sale' ? 'No recent sales' : 'No recent purchases'}
        description={
          type === 'sale'
            ? 'Sales transactions will appear here as they are billed.'
            : 'Supplier stock receipts will appear here once recorded.'
        }
      />
    ) : (
      <div className="divide-y divide-border text-xs">
        {items.map((tx) => (
          <Link
            key={tx._id}
            to={`${type === 'sale' ? '/sales' : '/purchases'}?search=${encodeURIComponent(
              tx.invoiceNumber || ''
            )}`}
            className="py-2.5 px-4 flex items-center justify-between gap-3 hover:bg-surface-hover transition-colors"
          >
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
            <div className="text-right shrink-0 space-y-0.5">
              <p className="font-semibold text-foreground tabular-nums">
                {formatCurrency(tx.totalAmount, true, currency)}
              </p>
              <StatusIndicator status={tx.paymentStatus} />
            </div>
          </Link>
        ))}
      </div>
    );

  if (embedded) return content;

  return (
    <section className="h-full rounded-[8px] border border-border bg-surface flex flex-col overflow-hidden">
      <div className="px-4 py-3 border-b border-border flex items-center justify-between gap-2">
        <h2 className="text-[13px] font-semibold text-foreground">{title}</h2>
        <Link
          to={linkTo}
          className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
        >
          <span>View all</span>
          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>
      <div className="flex-1">{content}</div>
    </section>
  );
}
