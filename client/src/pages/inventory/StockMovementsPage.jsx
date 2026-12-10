import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeftRight, RefreshCw, Search } from 'lucide-react';
import api from '@/services/api';
import { Button } from '@/components/ui/Button';
import { ErrorCard } from '@/components/common/ErrorCard';
import { formatDateTime } from '@/utils/formatters';

const MOVEMENT_LABELS = {
  opening_stock: 'Opening Stock',
  purchase_in: 'Purchase In',
  sale_out: 'Sale Out',
  manual_adjustment: 'Manual Adjustment',
  purchase_cancel: 'Purchase Cancelled',
  sale_cancel: 'Sale Cancelled',
};

export function StockMovementsPage() {
  const [logs, setLogs] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [changeType, setChangeType] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadLedger = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/inventory/ledger', {
        params: {
          page,
          limit: 15,
          search: search.trim() || undefined,
          changeType: changeType || undefined,
        },
      });
      const payload = res?.data?.data || res?.data || {};
      setLogs(payload.logs || payload.items || []);
      setPagination(payload.pagination || { page: 1, totalPages: 1, total: 0 });
    } catch (err) {
      setError(
        err?.response?.data?.message || err?.message || 'Unable to load stock movements.'
      );
    } finally {
      setLoading(false);
    }
  }, [page, search, changeType]);

  useEffect(() => {
    const t = setTimeout(loadLedger, 200);
    return () => clearTimeout(t);
  }, [loadLedger]);

  return (
    <div className="space-y-5 max-w-[1440px] mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Stock Movements
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Append-only company inventory ledger across opening stock, purchases, sales, and
            adjustments.
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={loadLedger} disabled={loading}>
          <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      </div>

      <div className="rounded-[8px] border border-border bg-surface p-3 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by product name, SKU, or note..."
            aria-label="Search stock movements"
            className="w-full h-9 pl-9 pr-3 rounded-[6px] border border-border bg-background text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
          />
        </div>
        <select
          aria-label="Filter by movement type"
          value={changeType}
          onChange={(e) => {
            setChangeType(e.target.value);
            setPage(1);
          }}
          className="h-9 px-3 rounded-[6px] border border-border bg-background text-sm text-foreground"
        >
          <option value="">All Movement Types</option>
          <option value="opening_stock">Opening Stock</option>
          <option value="purchase_in">Purchase In</option>
          <option value="sale_out">Sale Out</option>
          <option value="manual_adjustment">Manual Adjustment</option>
          <option value="purchase_cancel">Purchase Cancelled</option>
          <option value="sale_cancel">Sale Cancelled</option>
        </select>
      </div>

      {error && (
        <ErrorCard title="Unable to load stock movements" message={error} onRetry={loadLedger} />
      )}

      <div className="rounded-[8px] border border-border bg-surface overflow-hidden">
        {loading && logs.length === 0 ? (
          <div className="p-8 text-center text-sm text-muted-foreground">
            Loading stock movements...
          </div>
        ) : logs.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <ArrowLeftRight className="h-8 w-8 text-muted-foreground mx-auto" />
            <div className="text-sm font-medium text-foreground">No stock movements recorded</div>
            <p className="text-xs text-muted-foreground">
              Inventory movements appear here as products are stocked, purchased, sold, or adjusted.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/40 text-xs text-muted-foreground">
                <tr>
                  <th className="text-left px-4 py-3 font-medium">Product</th>
                  <th className="text-left px-4 py-3 font-medium">Type</th>
                  <th className="text-right px-4 py-3 font-medium">Delta</th>
                  <th className="text-right px-4 py-3 font-medium">Before → After</th>
                  <th className="text-left px-4 py-3 font-medium">Performed By</th>
                  <th className="text-left px-4 py-3 font-medium">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {logs.map((row) => {
                  const delta = Number(row.quantityDelta ?? row.quantityChange ?? 0);
                  return (
                    <tr key={row._id || row.id} className="hover:bg-muted/20">
                      <td className="px-4 py-3">
                        <div className="font-medium text-foreground">
                          {row.product?.productName || row.productName || 'Product'}
                        </div>
                        <div className="text-[11px] font-mono text-muted-foreground">
                          {row.product?.sku || row.sku || ''}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-foreground">
                        {MOVEMENT_LABELS[row.changeType] || row.changeType}
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-mono text-xs font-semibold ${
                          delta >= 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {delta >= 0 ? `+${delta}` : delta}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-muted-foreground">
                        {row.previousStock ?? '—'} → {row.newStock ?? '—'}
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {row.performedBy?.fullName || 'System'}
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground whitespace-nowrap">
                        {formatDateTime(row.createdAt)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {pagination.totalPages > 1 && (
          <div className="px-4 py-3 border-t border-border flex items-center justify-between text-xs text-muted-foreground">
            <span>
              Page {pagination.page} of {pagination.totalPages} ({pagination.total} entries)
            </span>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page >= pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
