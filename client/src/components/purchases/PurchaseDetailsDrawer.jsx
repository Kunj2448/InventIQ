import React, { useState, useEffect, useCallback } from 'react';
import { ClipboardList, Wallet, XCircle } from 'lucide-react';
import { Drawer } from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Skeleton } from '@/components/ui/Skeleton';
import { ErrorCard } from '@/components/common/ErrorCard';
import { InlineAlert } from '@/components/ui/InlineAlert';
import purchaseService from '@/services/purchaseService';
import { formatCurrency, formatDateTime, formatDate } from '@/utils/formatters';

export function PurchaseDetailsDrawer({
  purchaseId,
  isOpen,
  onClose,
  onRecordPayment,
  onCancelPurchase,
}) {
  const [purchase, setPurchase] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const loadPurchase = useCallback(async () => {
    if (!isOpen || !purchaseId) return undefined;
    const controller = new AbortController();
    setLoading(true);
    setError('');
    try {
      const res = await purchaseService.getPurchaseById(purchaseId, controller.signal);
      if (res?.success && res.data?.purchase) {
        setPurchase(res.data.purchase);
      } else {
        setError(res?.message || 'Failed to load purchase details');
      }
    } catch (err) {
      if (err?.name !== 'CanceledError' && err?.name !== 'AbortError') {
        setError(err?.response?.data?.message || err?.message || 'Error loading purchase details');
      }
    } finally {
      setLoading(false);
    }
    return () => controller.abort();
  }, [isOpen, purchaseId]);

  useEffect(() => {
    loadPurchase();
  }, [loadPurchase]);

  const isLegacyMissingPaid =
    purchase?.paymentStatus === 'partial' &&
    (purchase?.paidAmount === undefined || purchase?.paidAmount === null);
  const paid = isLegacyMissingPaid
    ? null
    : purchase?.paidAmount !== undefined && purchase?.paidAmount !== null
    ? Number(purchase.paidAmount)
    : purchase?.paymentStatus === 'paid'
    ? Number(purchase?.totalAmount || 0)
    : 0;
  const outstanding =
    paid === null ? null : Math.max(0, Number(purchase?.totalAmount || 0) - paid);
  const canRecordPayment =
    purchase?.status === 'completed' && !isLegacyMissingPaid && outstanding > 0;

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      size="lg"
      title={purchase?.invoiceNumber || 'Purchase Order Details'}
      description={purchase ? formatDate(purchase.purchaseDate) : 'Procurement order summary'}
      footer={
        purchase ? (
          <div className="flex flex-wrap items-center justify-between w-full gap-2">
            <div>
              {purchase.status === 'completed' && (
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  onClick={() => onCancelPurchase?.(purchase)}
                >
                  <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Cancel Purchase</span>
                </Button>
              )}
            </div>

            <div className="flex items-center gap-2">
              {canRecordPayment && (
                <Button type="button" size="sm" onClick={() => onRecordPayment?.(purchase)}>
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
        <ErrorCard title="Could not load purchase" message={error} onRetry={loadPurchase} />
      ) : purchase ? (
        <div className="space-y-6 text-sm">
          {purchase.status === 'cancelled' && (
            <InlineAlert variant="error" title="Purchase Cancelled">
              <p>
                {purchase.cancellationReason || 'Cancelled by administrator'}
                {purchase.cancelledAt ? ` · ${formatDateTime(purchase.cancelledAt)}` : ''}
              </p>
            </InlineAlert>
          )}

          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="h-9 w-9 rounded-lg bg-accent text-accent-foreground flex items-center justify-center shrink-0">
                  <ClipboardList className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="font-semibold text-foreground font-mono">{purchase.invoiceNumber}</p>
                  <p className="text-xs text-muted-foreground">
                    Supplier: {purchase.supplier?.supplierName || 'Unknown'}
                    {purchase.supplierInvoiceNumber ? ` · Ref: ${purchase.supplierInvoiceNumber}` : ''}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <StatusBadge status={purchase.paymentStatus} />
                <StatusBadge status={purchase.status} />
              </div>
            </div>

            <dl className="grid grid-cols-2 gap-3 text-xs bg-muted/20 p-3.5 rounded-lg border border-border">
              <div>
                <dt className="text-muted-foreground">Recorded By</dt>
                <dd className="font-medium text-foreground mt-0.5">
                  {purchase.purchasedBy?.fullName || 'Admin'}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Payment Method</dt>
                <dd className="font-medium text-foreground mt-0.5 uppercase">
                  {String(purchase.paymentMethod || 'bank_transfer').replace(/_/g, ' ')}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Purchase Date</dt>
                <dd className="font-medium text-foreground mt-0.5 tabular-nums">
                  {formatDateTime(purchase.purchaseDate)}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Supplier Contact</dt>
                <dd className="font-medium text-foreground mt-0.5 tabular-nums">
                  {purchase.supplier?.phone || '—'}
                </dd>
              </div>
              {purchase.notes && (
                <div className="col-span-2">
                  <dt className="text-muted-foreground">Notes</dt>
                  <dd className="text-foreground mt-0.5">{purchase.notes}</dd>
                </div>
              )}
            </dl>
          </section>

          <section className="space-y-2.5">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Purchased Items ({purchase.items?.length || 0})
            </h4>
            <div className="divide-y divide-border rounded-lg border border-border bg-surface text-xs">
              {(purchase.items || []).map((item, idx) => (
                <div key={idx} className="p-3 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-medium text-foreground truncate">
                      {item.productNameSnapshot || item.product?.productName || 'Catalog Product'}
                    </p>
                    <p className="text-[11px] text-muted-foreground font-mono">
                      {item.skuSnapshot || item.product?.sku || '—'} · {item.quantity}{' '}
                      {item.unitSnapshot || item.product?.unit || 'pcs'} ×{' '}
                      {formatCurrency(item.purchasePrice, true)}
                    </p>
                  </div>
                  <span className="font-semibold text-foreground tabular-nums shrink-0">
                    {formatCurrency(item.subtotal, true)}
                  </span>
                </div>
              ))}
            </div>
          </section>

          <section className="space-y-2.5">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Order Value &amp; Supplier Payments
            </h4>
            <div className="rounded-lg border border-border bg-muted/20 p-3.5 text-xs space-y-1.5 tabular-nums">
              {Number(purchase.discountAmount || 0) > 0 && (
                <div className="flex justify-between text-muted-foreground">
                  <span>Discount</span>
                  <span>-{formatCurrency(purchase.discountAmount, true)}</span>
                </div>
              )}
              {Number(purchase.taxAmount || 0) > 0 && (
                <div className="flex justify-between text-muted-foreground">
                  <span>Tax</span>
                  <span>{formatCurrency(purchase.taxAmount, true)}</span>
                </div>
              )}
              <div className="flex justify-between text-sm font-bold text-foreground">
                <span>Total Order Value</span>
                <span>{formatCurrency(purchase.totalAmount, true)}</span>
              </div>
              <div className="flex justify-between pt-1 border-t border-border">
                <span className="text-muted-foreground">Amount Paid</span>
                <span className="font-semibold text-[var(--iq-success)]">
                  {paid === null ? 'Unavailable (legacy partial)' : formatCurrency(paid, true)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Outstanding Payable</span>
                <span className="font-semibold text-[var(--iq-warning)]">
                  {outstanding === null ? 'Unavailable' : formatCurrency(outstanding, true)}
                </span>
              </div>
            </div>
          </section>

          {Array.isArray(purchase.paymentHistory) && purchase.paymentHistory.length > 0 && (
            <section className="space-y-2.5">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Payment History
              </h4>
              <div className="divide-y divide-border rounded-lg border border-border bg-surface text-xs">
                {purchase.paymentHistory.map((ph, idx) => (
                  <div key={idx} className="p-2.5 flex items-center justify-between gap-2">
                    <div>
                      <p className="font-medium text-foreground uppercase">
                        {String(ph.paymentMethod || 'bank_transfer').replace(/_/g, ' ')}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {formatDateTime(ph.paidAt)}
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

