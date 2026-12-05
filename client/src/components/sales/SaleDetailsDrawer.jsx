import React, { useState, useEffect, useCallback } from 'react';
import { Receipt, Printer, Wallet, XCircle } from 'lucide-react';
import { Drawer } from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Skeleton } from '@/components/ui/Skeleton';
import { ErrorCard } from '@/components/common/ErrorCard';
import { InlineAlert } from '@/components/ui/InlineAlert';
import saleService from '@/services/saleService';
import { formatCurrency, formatDateTime } from '@/utils/formatters';

export function SaleDetailsDrawer({
  saleId,
  isOpen,
  onClose,
  isAdmin = false,
  onViewReceipt,
  onRecordPayment,
  onCancelSale,
}) {
  const [sale, setSale] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const loadSale = useCallback(async () => {
    if (!isOpen || !saleId) return undefined;
    const controller = new AbortController();
    setLoading(true);
    setError('');
    try {
      const res = await saleService.getSaleById(saleId, controller.signal);
      if (res?.success && res.data?.sale) {
        setSale(res.data.sale);
      } else {
        setError(res?.message || 'Failed to load sale details');
      }
    } catch (err) {
      if (err?.name !== 'CanceledError' && err?.name !== 'AbortError') {
        setError(err?.response?.data?.message || err?.message || 'Error loading sale details');
      }
    } finally {
      setLoading(false);
    }
    return () => controller.abort();
  }, [isOpen, saleId]);

  useEffect(() => {
    loadSale();
  }, [loadSale]);

  const isLegacyMissingPaid =
    sale?.paymentStatus === 'partial' && (sale?.paidAmount === undefined || sale?.paidAmount === null);
  const paid = isLegacyMissingPaid
    ? null
    : sale?.paidAmount !== undefined && sale?.paidAmount !== null
    ? Number(sale.paidAmount)
    : sale?.paymentStatus === 'paid'
    ? Number(sale?.totalAmount || 0)
    : 0;
  const outstanding =
    paid === null ? null : Math.max(0, Number(sale?.totalAmount || 0) - paid);
  const canRecordPayment =
    isAdmin && sale?.status === 'completed' && !isLegacyMissingPaid && outstanding > 0;

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      size="lg"
      title={sale?.invoiceNumber || 'Sale Details'}
      description={sale ? formatDateTime(sale.saleDate) : 'Transaction summary'}
      footer={
        sale ? (
          <div className="flex flex-wrap items-center justify-between w-full gap-2">
            <div className="flex items-center gap-2">
              {isAdmin && sale.status === 'completed' && (
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  onClick={() => onCancelSale?.(sale)}
                >
                  <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Cancel Sale</span>
                </Button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="secondary" size="sm" onClick={() => onViewReceipt?.(sale)}>
                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Receipt</span>
              </Button>
              {canRecordPayment && (
                <Button type="button" size="sm" onClick={() => onRecordPayment?.(sale)}>
                  <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Record Payment</span>
                </Button>
              )}
              <Button type="button" variant="secondary" size="sm" onClick={onClose}>
                Close
              </Button>
            </div>
          </div>
        ) : (
          <Button type="button" variant="secondary" size="sm" onClick={onClose}>
            Close
          </Button>
        )
      }
    >
      {loading ? (
        <div className="space-y-4">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-36 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
      ) : error ? (
        <ErrorCard title="Could not load sale" message={error} onRetry={loadSale} />
      ) : sale ? (
        <div className="space-y-6 text-sm">
          {sale.status === 'cancelled' && (
            <InlineAlert variant="error" title="Transaction Cancelled">
              <p>
                {sale.cancellationReason || 'Cancelled by administrator'}
                {sale.cancelledAt ? ` · ${formatDateTime(sale.cancelledAt)}` : ''}
                {sale.cancelledBy?.fullName ? ` by ${sale.cancelledBy.fullName}` : ''}
              </p>
            </InlineAlert>
          )}

          {/* Metadata */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="h-9 w-9 rounded-lg bg-accent text-accent-foreground flex items-center justify-center shrink-0">
                  <Receipt className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="font-semibold text-foreground font-mono">{sale.invoiceNumber}</p>
                  <p className="text-xs text-muted-foreground">
                    Cashier: {sale.soldBy?.fullName || 'Unknown'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <StatusBadge status={sale.paymentStatus} />
                <StatusBadge status={sale.status} />
              </div>
            </div>

            <dl className="grid grid-cols-2 gap-3 text-xs bg-muted/20 p-3.5 rounded-lg border border-border">
              <div>
                <dt className="text-muted-foreground">Customer</dt>
                <dd className="font-medium text-foreground mt-0.5">
                  {sale.customerName || 'Walk-in Customer'}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Phone</dt>
                <dd className="font-medium text-foreground mt-0.5 tabular-nums">
                  {sale.customerPhone || '—'}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Payment Method</dt>
                <dd className="font-medium text-foreground mt-0.5 uppercase">
                  {String(sale.paymentMethod || 'cash').replace(/_/g, ' ')}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Sale Date</dt>
                <dd className="font-medium text-foreground mt-0.5 tabular-nums">
                  {formatDateTime(sale.saleDate)}
                </dd>
              </div>
              {sale.notes && (
                <div className="col-span-2">
                  <dt className="text-muted-foreground">Notes</dt>
                  <dd className="text-foreground mt-0.5">{sale.notes}</dd>
                </div>
              )}
            </dl>
          </section>

          {/* Purchased Items */}
          <section className="space-y-2.5">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Items ({sale.items?.length || 0})
            </h4>
            <div className="divide-y divide-border rounded-lg border border-border bg-surface text-xs">
              {(sale.items || []).map((item, idx) => (
                <div key={idx} className="p-3 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-medium text-foreground truncate">
                      {item.productNameSnapshot || item.product?.productName || 'Catalog Product'}
                    </p>
                    <p className="text-[11px] text-muted-foreground font-mono">
                      {item.skuSnapshot || item.product?.sku || '—'} · {item.quantity}{' '}
                      {item.unitSnapshot || item.product?.unit || 'pcs'} ×{' '}
                      {formatCurrency(item.sellingPrice, true)}
                    </p>
                  </div>
                  <div className="text-right tabular-nums shrink-0">
                    <p className="font-semibold text-foreground">
                      {formatCurrency(item.subtotal, true)}
                    </p>
                    {isAdmin && (
                      <p className="text-[11px] text-muted-foreground">
                        Profit:{' '}
                        {item.grossProfit !== null && item.grossProfit !== undefined
                          ? formatCurrency(item.grossProfit, true)
                          : 'Unavailable'}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Financial & Payment Breakdown */}
          <section className="space-y-2.5">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Financial Summary
            </h4>
            <div className="rounded-lg border border-border bg-muted/20 p-3.5 text-xs space-y-1.5 tabular-nums">
              <div className="flex justify-between text-muted-foreground">
                <span>Gross Sales</span>
                <span>{formatCurrency(sale.grossAmount ?? sale.totalAmount, true)}</span>
              </div>
              {Number(sale.discountAmount || 0) > 0 && (
                <div className="flex justify-between text-muted-foreground">
                  <span>Discount</span>
                  <span>-{formatCurrency(sale.discountAmount, true)}</span>
                </div>
              )}
              {Number(sale.taxAmount || 0) > 0 && (
                <div className="flex justify-between text-muted-foreground">
                  <span>Tax</span>
                  <span>{formatCurrency(sale.taxAmount, true)}</span>
                </div>
              )}
              <div className="flex justify-between text-sm font-bold text-foreground pt-1.5 border-t border-border">
                <span>Total Payable</span>
                <span>{formatCurrency(sale.totalAmount, true)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Paid Amount</span>
                <span className="font-semibold text-[var(--iq-success)]">
                  {paid === null ? 'Unavailable (legacy)' : formatCurrency(paid, true)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Outstanding</span>
                <span className="font-semibold text-[var(--iq-warning)]">
                  {outstanding === null ? 'Unavailable' : formatCurrency(outstanding, true)}
                </span>
              </div>
              {isAdmin && (
                <>
                  <div className="flex justify-between pt-1.5 border-t border-border">
                    <span className="text-muted-foreground">COGS (Historical Snapshot)</span>
                    <span>
                      {sale.totalCogs !== null && sale.totalCogs !== undefined
                        ? formatCurrency(sale.totalCogs, true)
                        : 'Unavailable'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Gross Profit</span>
                    <span className="font-semibold text-[var(--iq-success)]">
                      {sale.totalGrossProfit !== null && sale.totalGrossProfit !== undefined
                        ? formatCurrency(sale.totalGrossProfit, true)
                        : 'Unavailable'}
                    </span>
                  </div>
                </>
              )}
            </div>
          </section>

          {/* Payment History */}
          {Array.isArray(sale.paymentHistory) && sale.paymentHistory.length > 0 && (
            <section className="space-y-2.5">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Payment History
              </h4>
              <div className="divide-y divide-border rounded-lg border border-border bg-surface text-xs">
                {sale.paymentHistory.map((ph, idx) => (
                  <div key={idx} className="p-2.5 flex items-center justify-between gap-2">
                    <div>
                      <p className="font-medium text-foreground uppercase">
                        {String(ph.paymentMethod || 'cash').replace(/_/g, ' ')}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {formatDateTime(ph.paidAt)}
                        {ph.recordedBy?.fullName ? ` · ${ph.recordedBy.fullName}` : ''}
                        {ph.note ? ` · ${ph.note}` : ''}
                      </p>
                    </div>
                    <span className="font-semibold text-[var(--iq-success)] tabular-nums">
                      {formatCurrency(ph.amount, true)}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      ) : null}
    </Drawer>
  );
}

