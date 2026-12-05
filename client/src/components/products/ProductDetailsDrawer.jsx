import React, { useState, useEffect, useCallback } from 'react';
import { Package, Archive, RotateCcw, Pencil, History } from 'lucide-react';
import { Drawer } from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Skeleton } from '@/components/ui/Skeleton';
import { ErrorCard } from '@/components/common/ErrorCard';
import productService from '@/services/productService';
import { formatCurrency, formatDateTime } from '@/utils/formatters';

function getStockStatusKey(product) {
  if (!product) return 'active';
  if (product.status === 'archived' || product.isActive === false) return 'archived';
  if (Number(product.stockQuantity || 0) === 0) return 'out_of_stock';
  if (Number(product.stockQuantity || 0) <= Number(product.minimumStock || 0)) return 'low_stock';
  return 'in_stock';
}

export function ProductDetailsDrawer({
  productId,
  isOpen,
  onClose,
  isAdmin = false,
  onEdit,
  onArchive,
  onRestore,
}) {
  const [detail, setDetail] = useState(null);
  const [movements, setMovements] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const loadDetail = useCallback(async () => {
    if (!isOpen || !productId) return undefined;
    const controller = new AbortController();
    setLoading(true);
    setError('');
    try {
      const res = await productService.getProductById(productId, controller.signal);
      if (res?.success && res.data?.product) {
        setDetail(res.data.product);
        setMovements(res.data.recentMovements || []);
      } else {
        setError(res?.message || 'Failed to load product details');
      }
    } catch (err) {
      if (err?.name !== 'CanceledError' && err?.name !== 'AbortError') {
        setError(err?.response?.data?.message || err?.message || 'Error loading product details');
      }
    } finally {
      setLoading(false);
    }
    return () => controller.abort();
  }, [isOpen, productId]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const stockStatus = getStockStatusKey(detail);
  const isArchived = detail?.status === 'archived' || detail?.isActive === false;
  const estMargin =
    isAdmin && detail && detail.purchasePrice !== undefined && detail.sellingPrice !== undefined
      ? Number(detail.sellingPrice) - Number(detail.purchasePrice)
      : null;
  const estCostValuation =
    isAdmin && detail && detail.purchasePrice !== undefined
      ? Number(detail.stockQuantity || 0) * Number(detail.purchasePrice)
      : null;

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      size="md"
      title={detail?.productName || 'Product Details'}
      description={detail?.sku ? `SKU: ${detail.sku}` : 'Catalog item specification'}
      footer={
        isAdmin && detail ? (
          <div className="flex flex-wrap items-center justify-between w-full gap-2">
            <div>
              {isArchived ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => onRestore?.(detail)}
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Restore Product</span>
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  onClick={() => onArchive?.(detail)}
                >
                  <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Archive</span>
                </Button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Button type="button" variant="secondary" size="sm" onClick={onClose}>
                Close
              </Button>
              <Button type="button" size="sm" onClick={() => onEdit?.(detail)}>
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Edit Product</span>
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
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
      ) : error ? (
        <ErrorCard title="Could not load product" message={error} onRetry={loadDetail} />
      ) : detail ? (
        <div className="space-y-6 text-sm">
          {/* Overview */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="h-9 w-9 rounded-lg bg-accent text-accent-foreground flex items-center justify-center shrink-0">
                  <Package className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="font-semibold text-foreground">{detail.productName}</p>
                  <p className="text-xs text-muted-foreground font-mono">
                    {detail.sku}
                    {detail.barcode ? ` · Barcode: ${detail.barcode}` : ''}
                  </p>
                </div>
              </div>
              <StatusBadge status={stockStatus} />
            </div>

            {detail.description && (
              <p className="text-xs text-muted-foreground bg-muted/30 p-3 rounded-lg border border-border">
                {detail.description}
              </p>
            )}

            <dl className="grid grid-cols-2 gap-3 text-xs bg-muted/20 p-3.5 rounded-lg border border-border">
              <div>
                <dt className="text-muted-foreground">Category</dt>
                <dd className="font-medium text-foreground mt-0.5">
                  {detail.category?.categoryName || 'Uncategorized'}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Unit</dt>
                <dd className="font-medium text-foreground mt-0.5 uppercase">{detail.unit || 'pcs'}</dd>
              </div>
              {isAdmin && (
                <div className="col-span-2">
                  <dt className="text-muted-foreground">Supplier</dt>
                  <dd className="font-medium text-foreground mt-0.5">
                    {detail.supplier?.supplierName || 'Unknown'}
                    {detail.supplier?.phone ? ` · ${detail.supplier.phone}` : ''}
                  </dd>
                </div>
              )}
            </dl>
          </section>

          {/* Inventory */}
          <section className="space-y-2.5">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Inventory
            </h4>
            <div className="grid grid-cols-3 gap-2.5 text-xs">
              <div className="p-3 rounded-lg border border-border bg-surface">
                <p className="text-muted-foreground">Available Stock</p>
                <p className="text-base font-bold text-foreground tabular-nums mt-0.5">
                  {detail.stockQuantity} {detail.unit || 'pcs'}
                </p>
              </div>
              <div className="p-3 rounded-lg border border-border bg-surface">
                <p className="text-muted-foreground">Minimum Stock</p>
                <p className="text-base font-bold text-foreground tabular-nums mt-0.5">
                  {detail.minimumStock} {detail.unit || 'pcs'}
                </p>
              </div>
              <div className="p-3 rounded-lg border border-border bg-surface">
                <p className="text-muted-foreground">Catalog State</p>
                <p className="text-sm font-semibold text-foreground mt-1 capitalize">
                  {isArchived ? 'Archived' : 'Active'}
                </p>
              </div>
            </div>
          </section>

          {/* Pricing */}
          <section className="space-y-2.5">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Pricing &amp; Valuation
            </h4>
            <div className={`grid gap-2.5 text-xs ${isAdmin ? 'grid-cols-2' : 'grid-cols-1'}`}>
              <div className="p-3 rounded-lg border border-border bg-surface">
                <p className="text-muted-foreground">Selling Price</p>
                <p className="text-base font-bold text-foreground tabular-nums mt-0.5">
                  {formatCurrency(detail.sellingPrice, true)}
                </p>
              </div>
              {isAdmin && (
                <>
                  <div className="p-3 rounded-lg border border-border bg-surface">
                    <p className="text-muted-foreground">Purchase Price</p>
                    <p className="text-base font-bold text-foreground tabular-nums mt-0.5">
                      {formatCurrency(detail.purchasePrice, true)}
                    </p>
                  </div>
                  <div className="p-3 rounded-lg border border-border bg-surface">
                    <p className="text-muted-foreground">Est. Unit Margin (Current)</p>
                    <p
                      className={`text-sm font-bold tabular-nums mt-0.5 ${
                        estMargin >= 0 ? 'text-[var(--iq-success)]' : 'text-destructive'
                      }`}
                    >
                      {formatCurrency(estMargin, true)}
                    </p>
                  </div>
                  <div className="p-3 rounded-lg border border-border bg-surface">
                    <p className="text-muted-foreground">Current Cost Valuation</p>
                    <p className="text-sm font-bold text-foreground tabular-nums mt-0.5">
                      {formatCurrency(estCostValuation, true)}
                    </p>
                  </div>
                </>
              )}
            </div>
          </section>

          {/* Admin-only Recent Inventory Movements */}
          {isAdmin && (
            <section className="space-y-2.5">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <History className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Recent Inventory Movements</span>
              </h4>
              {movements.length === 0 ? (
                <p className="text-xs text-muted-foreground p-3 rounded-lg border border-border bg-muted/20">
                  No inventory ledger entries recorded yet for this product.
                </p>
              ) : (
                <div className="divide-y divide-border rounded-lg border border-border bg-surface text-xs">
                  {movements.map((mv) => (
                    <div key={mv._id} className="p-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-medium text-foreground capitalize">
                          {String(mv.type || '').replace(/_/g, ' ')}
                          {mv.referenceId ? ` · ${mv.referenceId}` : ''}
                        </p>
                        <p className="text-[11px] text-muted-foreground truncate">
                          {mv.reason || mv.referenceType} · {formatDateTime(mv.createdAt)}
                        </p>
                      </div>
                      <div className="text-right tabular-nums shrink-0">
                        <span
                          className={`font-semibold ${
                            mv.quantityChange >= 0 ? 'text-[var(--iq-success)]' : 'text-destructive'
                          }`}
                        >
                          {mv.quantityChange > 0 ? `+${mv.quantityChange}` : mv.quantityChange}
                        </span>
                        <p className="text-[11px] text-muted-foreground">
                          Bal: {mv.newStock}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Timestamps */}
          <section className="pt-2 border-t border-border text-[11px] text-muted-foreground flex flex-wrap justify-between gap-2">
            <span>Created: {formatDateTime(detail.createdAt)}</span>
            <span>Updated: {formatDateTime(detail.updatedAt)}</span>
          </section>
        </div>
      ) : null}
    </Drawer>
  );
}
