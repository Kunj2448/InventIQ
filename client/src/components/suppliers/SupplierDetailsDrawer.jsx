import React, { useState, useEffect, useCallback } from 'react';
import { Truck, Pencil, Archive, RotateCcw } from 'lucide-react';
import { Drawer } from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Skeleton } from '@/components/ui/Skeleton';
import { ErrorCard } from '@/components/common/ErrorCard';
import { Pagination } from '@/components/common/Pagination';
import supplierService from '@/services/supplierService';
import { formatCurrency, formatDate } from '@/utils/formatters';

export function SupplierDetailsDrawer({
  supplierId,
  isOpen,
  onClose,
  onEdit,
  onToggleArchive,
}) {
  const [supplier, setSupplier] = useState(null);
  const [purchasePage, setPurchasePage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setPurchasePage(1);
  }, [supplierId]);

  const loadDetail = useCallback(async () => {
    if (!isOpen || !supplierId) return undefined;
    const controller = new AbortController();
    setLoading(true);
    setError('');
    try {
      const res = await supplierService.getSupplierById(
        supplierId,
        { purchasePage, purchaseLimit: 8 },
        controller.signal
      );
      if (res?.success && res.data?.supplier) {
        setSupplier(res.data.supplier);
      } else {
        setError(res?.message || 'Failed to load supplier details');
      }
    } catch (err) {
      if (err?.name !== 'CanceledError' && err?.name !== 'AbortError') {
        setError(err?.response?.data?.message || err?.message || 'Error loading supplier details');
      }
    } finally {
      setLoading(false);
    }
    return () => controller.abort();
  }, [isOpen, supplierId, purchasePage]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      size="lg"
      title={supplier?.supplierName || 'Supplier Details'}
      description="Vendor profile, lifetime procurement totals, and paginated purchase history"
      footer={
        supplier ? (
          <div className="flex flex-wrap items-center justify-between w-full gap-2">
            <Button
              type="button"
              variant={supplier.isActive ? 'danger' : 'secondary'}
              size="sm"
              onClick={() => onToggleArchive?.(supplier)}
            >
              {supplier.isActive ? (
                <>
                  <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Archive Supplier</span>
                </>
              ) : (
                <>
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Restore Supplier</span>
                </>
              )}
            </Button>
            <div className="flex items-center gap-2">
              <Button type="button" variant="secondary" size="sm" onClick={onClose}>
                Close
              </Button>
              <Button type="button" size="sm" onClick={() => onEdit?.(supplier)}>
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Edit Supplier</span>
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
      {loading && !supplier ? (
        <div className="space-y-4">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-44 w-full" />
        </div>
      ) : error ? (
        <ErrorCard title="Could not load supplier" message={error} onRetry={loadDetail} />
      ) : supplier ? (
        <div className="space-y-6 text-sm">
          {/* Header & Contact */}
          <section className="space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="h-9 w-9 rounded-lg bg-accent text-accent-foreground flex items-center justify-center shrink-0">
                  <Truck className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="font-semibold text-foreground">{supplier.supplierName}</p>
                  <p className="text-xs text-muted-foreground">
                    {supplier.contactPerson ? `Contact: ${supplier.contactPerson}` : 'Primary vendor'}
                    {supplier.gstNumber ? ` · GSTIN: ${supplier.gstNumber}` : ''}
                  </p>
                </div>
              </div>
              <StatusBadge status={supplier.isActive ? 'active' : 'archived'} />
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-muted/20 p-3.5 rounded-lg border border-border">
              <div>
                <dt className="text-muted-foreground">Phone</dt>
                <dd className="font-medium text-foreground mt-0.5 tabular-nums">{supplier.phone}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Email</dt>
                <dd className="font-medium text-foreground mt-0.5">{supplier.email}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-muted-foreground">Address</dt>
                <dd className="font-medium text-foreground mt-0.5">
                  {[supplier.address, supplier.city, supplier.state, supplier.pincode]
                    .filter(Boolean)
                    .join(', ')}
                </dd>
              </div>
              {supplier.notes && (
                <div className="sm:col-span-2">
                  <dt className="text-muted-foreground">Notes</dt>
                  <dd className="text-foreground mt-0.5">{supplier.notes}</dd>
                </div>
              )}
            </dl>
          </section>

          {/* Lifetime Business Relationship */}
          <section className="space-y-2.5">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Lifetime Procurement Summary
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
              <div className="p-3 rounded-lg border border-border bg-surface">
                <p className="text-muted-foreground">Products</p>
                <p className="text-base font-bold text-foreground tabular-nums mt-0.5">
                  {supplier.productsSuppliedCount ?? 0}
                </p>
              </div>
              <div className="p-3 rounded-lg border border-border bg-surface">
                <p className="text-muted-foreground">Total Orders</p>
                <p className="text-base font-bold text-foreground tabular-nums mt-0.5">
                  {supplier.totalPurchasesCount ?? 0}
                </p>
              </div>
              <div className="p-3 rounded-lg border border-border bg-surface">
                <p className="text-muted-foreground">Total Spend</p>
                <p className="text-base font-bold text-foreground tabular-nums mt-0.5">
                  {formatCurrency(supplier.totalPurchasesAmount ?? 0, false)}
                </p>
              </div>
              <div className="p-3 rounded-lg border border-border bg-surface">
                <p className="text-muted-foreground">Last Purchase</p>
                <p className="text-sm font-semibold text-foreground tabular-nums mt-1">
                  {supplier.lastPurchaseDate ? formatDate(supplier.lastPurchaseDate) : 'None'}
                </p>
              </div>
            </div>
          </section>

          {/* Paginated Purchase History */}
          <section className="space-y-2.5">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Purchase History
            </h4>
            {!supplier.purchasesHistory || supplier.purchasesHistory.length === 0 ? (
              <p className="text-xs text-muted-foreground p-4 rounded-lg border border-border bg-muted/20 text-center">
                No purchase orders recorded for this supplier.
              </p>
            ) : (
              <div className="rounded-lg border border-border bg-surface overflow-hidden">
                <div className="divide-y divide-border text-xs">
                  {supplier.purchasesHistory.map((pur) => (
                    <div key={pur._id} className="p-3 flex items-center justify-between gap-2">
                      <div>
                        <p className="font-semibold text-foreground font-mono">
                          {pur.invoiceNumber}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {formatDate(pur.purchaseDate)} · {pur.items?.length || 0} item(s)
                        </p>
                      </div>
                      <div className="text-right space-y-1">
                        <p className="font-semibold text-foreground tabular-nums">
                          {formatCurrency(pur.totalAmount, true)}
                        </p>
                        <StatusBadge status={pur.paymentStatus} />
                      </div>
                    </div>
                  ))}
                </div>
                {supplier.purchasesPagination && (
                  <Pagination
                    pagination={supplier.purchasesPagination}
                    onPageChange={(p) => setPurchasePage(p)}
                  />
                )}
              </div>
            )}
          </section>

          {/* Associated Products */}
          <section className="space-y-2.5">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Associated Products ({supplier.productsSupplied?.length || 0})
            </h4>
            {!supplier.productsSupplied || supplier.productsSupplied.length === 0 ? (
              <p className="text-xs text-muted-foreground p-3 rounded-lg border border-border bg-muted/20">
                No catalog products are currently linked to this supplier.
              </p>
            ) : (
              <div className="divide-y divide-border rounded-lg border border-border bg-surface text-xs max-h-56 overflow-y-auto">
                {supplier.productsSupplied.map((p) => (
                  <div key={p._id} className="p-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium text-foreground truncate">{p.productName}</p>
                      <p className="text-[11px] text-muted-foreground font-mono">
                        {p.sku} · {p.category?.categoryName || 'Uncategorized'}
                      </p>
                    </div>
                    <div className="text-right tabular-nums shrink-0">
                      <p className="font-medium text-foreground">
                        {formatCurrency(p.purchasePrice, true)}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        Stock: {p.stockQuantity} {p.unit || 'pcs'}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      ) : null}
    </Drawer>
  );
}
