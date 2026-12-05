import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Layers, ArrowUpRight, Pencil } from 'lucide-react';
import { Drawer } from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Skeleton } from '@/components/ui/Skeleton';
import { ErrorCard } from '@/components/common/ErrorCard';
import { Pagination } from '@/components/common/Pagination';
import categoryService from '@/services/categoryService';
import { formatCurrency } from '@/utils/formatters';

export function CategoryDetailsDrawer({
  categoryId,
  isOpen,
  onClose,
  isAdmin = false,
  onEdit,
}) {
  const [category, setCategory] = useState(null);
  const [products, setProducts] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setPage(1);
  }, [categoryId]);

  const loadDetail = useCallback(async () => {
    if (!isOpen || !categoryId) return undefined;
    const controller = new AbortController();
    setLoading(true);
    setError('');
    try {
      const res = await categoryService.getCategoryById(
        categoryId,
        { page, limit: 8 },
        controller.signal
      );
      if (res?.success && res.data?.category) {
        setCategory(res.data.category);
        setProducts(res.data.products || []);
        setPagination(res.data.productsPagination || null);
      } else {
        setError(res?.message || 'Failed to load category details');
      }
    } catch (err) {
      if (err?.name !== 'CanceledError' && err?.name !== 'AbortError') {
        setError(err?.response?.data?.message || err?.message || 'Error fetching category details');
      }
    } finally {
      setLoading(false);
    }
    return () => controller.abort();
  }, [isOpen, categoryId, page]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const health = category?.health || {};

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      size="md"
      title={category?.categoryName || 'Category Details'}
      description="Inventory health and associated catalog products"
      footer={
        <div className="flex flex-wrap items-center justify-between w-full gap-2">
          {category ? (
            <Link
              to={`/products?category=${category._id}`}
              onClick={onClose}
              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
            >
              <span>Filter in Products</span>
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={onClose}>
              Close
            </Button>
            {isAdmin && category && (
              <Button type="button" size="sm" onClick={() => onEdit?.(category)}>
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Edit Category</span>
              </Button>
            )}
          </div>
        </div>
      }
    >
      {loading && !category ? (
        <div className="space-y-4">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-44 w-full" />
        </div>
      ) : error ? (
        <ErrorCard title="Could not load category" message={error} onRetry={loadDetail} />
      ) : category ? (
        <div className="space-y-5 text-sm">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="h-9 w-9 rounded-lg bg-accent text-accent-foreground flex items-center justify-center shrink-0">
                <Layers className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <p className="font-semibold text-foreground">{category.categoryName}</p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {category.description || 'No description provided'}
                </p>
              </div>
            </div>
            <StatusBadge status={category.isActive ? 'active' : 'inactive'} />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            <div className="p-3 rounded-lg border border-border bg-surface">
              <p className="text-muted-foreground">Total SKUs</p>
              <p className="text-base font-bold text-foreground tabular-nums mt-0.5">
                {health.totalProducts ?? category.productCount ?? 0}
              </p>
            </div>
            <div className="p-3 rounded-lg border border-border bg-surface">
              <p className="text-muted-foreground">In Stock</p>
              <p className="text-base font-bold text-[var(--iq-success)] tabular-nums mt-0.5">
                {health.inStockCount ?? 0}
              </p>
            </div>
            <div className="p-3 rounded-lg border border-border bg-surface">
              <p className="text-muted-foreground">Low Stock</p>
              <p className="text-base font-bold text-[var(--iq-warning)] tabular-nums mt-0.5">
                {health.lowStockCount ?? 0}
              </p>
            </div>
            <div className="p-3 rounded-lg border border-border bg-surface">
              <p className="text-muted-foreground">Out of Stock</p>
              <p className="text-base font-bold text-destructive tabular-nums mt-0.5">
                {health.outOfStockCount ?? 0}
              </p>
            </div>
          </div>

          {isAdmin && health.inventoryCostValue !== undefined && (
            <div className="p-3 rounded-lg border border-border bg-muted/20 flex items-center justify-between text-xs">
              <span className="text-muted-foreground">Current Inventory Cost Valuation</span>
              <span className="font-bold text-foreground tabular-nums">
                {formatCurrency(health.inventoryCostValue, true)}
              </span>
            </div>
          )}

          <div className="space-y-2.5">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Associated Products
            </h4>

            {products.length === 0 ? (
              <p className="text-xs text-muted-foreground p-4 rounded-lg border border-border bg-muted/20 text-center">
                No products are currently assigned to this category.
              </p>
            ) : (
              <div className="rounded-lg border border-border bg-surface overflow-hidden">
                <div className="divide-y divide-border text-xs">
                  {products.map((prod) => {
                    const st =
                      prod.status === 'archived' || prod.isActive === false
                        ? 'archived'
                        : prod.stockQuantity === 0
                        ? 'out_of_stock'
                        : prod.stockQuantity <= prod.minimumStock
                        ? 'low_stock'
                        : 'in_stock';
                    return (
                      <div key={prod._id} className="p-3 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-medium text-foreground truncate">{prod.productName}</p>
                          <p className="text-[11px] text-muted-foreground font-mono">
                            {prod.sku} · {formatCurrency(prod.sellingPrice, true)}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="tabular-nums font-medium text-foreground">
                            {prod.stockQuantity} {prod.unit || 'pcs'}
                          </span>
                          <StatusBadge status={st} />
                        </div>
                      </div>
                    );
                  })}
                </div>
                {pagination && (
                  <Pagination pagination={pagination} onPageChange={(p) => setPage(p)} />
                )}
              </div>
            )}
          </div>

          <p className="text-[11px] text-muted-foreground">
            Category totals reflect products currently assigned to this category.
          </p>
        </div>
      ) : null}
    </Drawer>
  );
}
