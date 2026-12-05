import React, { useState, useEffect, useCallback, useRef, Suspense, lazy } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Plus,
  Download,
  RefreshCw,
  MoreVertical,
  Eye,
  Printer,
  Wallet,
  XCircle,
} from 'lucide-react';
import { TableToolbar } from '@/components/common/TableToolbar';
import { DataTable } from '@/components/common/DataTable';
import { RecordPaymentModal } from '@/components/common/RecordPaymentModal';
import { SaleDetailsDrawer } from '@/components/sales/SaleDetailsDrawer';
const ReceiptModal = lazy(() =>
  import('@/components/sales/ReceiptModal').then((m) => ({ default: m.ReceiptModal }))
);
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/FormControls';
import { DateRangePicker } from '@/components/ui/DateRangePicker';
import { FilterPopover } from '@/components/ui/FilterPopover';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Dialog, DropdownMenu } from '@/components/ui/Dialog';
import { Input } from '@/components/ui/Input';
import { Skeleton } from '@/components/ui/Skeleton';
import { useDebounce } from '@/hooks/useDebounce';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import saleService from '@/services/saleService';
import { formatCurrency, formatDate, formatCount } from '@/utils/formatters';

export function SalesPage() {
  const { isAdmin } = useAuth();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const urlSearch = searchParams.get('search') || '';
  const paymentMethod = searchParams.get('paymentMethod') || 'all';
  const paymentStatus = searchParams.get('paymentStatus') || 'all';
  const status = searchParams.get('status') || 'all';
  const startDate = searchParams.get('startDate') || '';
  const endDate = searchParams.get('endDate') || '';
  const sortBy = searchParams.get('sortBy') || 'saleDate';
  const sortOrder = searchParams.get('sortOrder') || 'desc';
  const page = Math.max(1, Number(searchParams.get('page')) || 1);
  const limit = Math.min(100, Math.max(10, Number(searchParams.get('limit')) || 10));

  const [searchInput, setSearchInput] = useState(urlSearch);
  const debouncedSearch = useDebounce(searchInput, 300);

  useEffect(() => {
    setSearchInput(urlSearch);
  }, [urlSearch]);

  const updateParams = useCallback(
    (updates, resetPage = true) => {
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        Object.entries(updates).forEach(([k, v]) => {
          if (v === undefined || v === null || v === '' || v === 'all') {
            next.delete(k);
          } else {
            next.set(k, String(v));
          }
        });
        if (resetPage && !('page' in updates)) {
          next.set('page', '1');
        }
        return next;
      });
    },
    [setSearchParams]
  );

  useEffect(() => {
    if (debouncedSearch.trim() !== urlSearch.trim()) {
      updateParams({ search: debouncedSearch.trim() }, true);
    }
  }, [debouncedSearch, urlSearch, updateParams]);

  const [sales, setSales] = useState([]);
  const [summary, setSummary] = useState(null);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0, limit: 10 });
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const hasLoadedRef = useRef(false);
  const abortRef = useRef(null);

  const [drawerSaleId, setDrawerSaleId] = useState(null);
  const [receiptSale, setReceiptSale] = useState(null);
  const [paymentSale, setPaymentSale] = useState(null);
  const [paymentLoading, setPaymentLoading] = useState(false);
  const [paymentError, setPaymentError] = useState('');

  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelLoading, setCancelLoading] = useState(false);
  const [exportLoading, setExportLoading] = useState(false);

  const fetchSales = useCallback(async () => {
    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    if (hasLoadedRef.current) setIsRefreshing(true);
    else setLoading(true);
    setError(null);

    try {
      const params = { page, limit, sortBy, sortOrder };
      if (urlSearch.trim()) params.search = urlSearch.trim();
      if (paymentMethod !== 'all') params.paymentMethod = paymentMethod;
      if (paymentStatus !== 'all') params.paymentStatus = paymentStatus;
      if (status !== 'all') params.status = status;
      if (startDate) params.startDate = startDate;
      if (endDate) params.endDate = endDate;

      const res = await saleService.getSales(params, controller.signal);
      if (res?.success && res.data) {
        hasLoadedRef.current = true;
        setSales(res.data.sales || []);
        setSummary(res.data.summary || null);
        setPagination(res.data.pagination || { page, pages: 1, total: 0, limit });
      } else {
        setError(res?.message || 'Failed to load sales');
      }
    } catch (err) {
      if (err?.name === 'CanceledError' || err?.name === 'AbortError' || err?.code === 'ERR_CANCELED') {
        return;
      }
      setError(err?.response?.data?.message || err?.message || 'Error fetching sales');
    } finally {
      if (abortRef.current === controller) {
        setLoading(false);
        setIsRefreshing(false);
      }
    }
  }, [page, limit, sortBy, sortOrder, urlSearch, paymentMethod, paymentStatus, status, startDate, endDate]);

  useEffect(() => {
    fetchSales();
    return () => abortRef.current?.abort();
  }, [fetchSales]);

  const handleSortChange = (field) => {
    const nextOrder = sortBy === field && sortOrder === 'asc' ? 'desc' : 'asc';
    updateParams({ sortBy: field, sortOrder: nextOrder }, false);
  };

  const handleExportCsv = async () => {
    setExportLoading(true);
    try {
      const params = {
        sortBy,
        sortOrder,
        ...(urlSearch.trim() ? { search: urlSearch.trim() } : {}),
        ...(paymentMethod !== 'all' ? { paymentMethod } : {}),
        ...(paymentStatus !== 'all' ? { paymentStatus } : {}),
        ...(status !== 'all' ? { status } : {}),
        ...(startDate ? { startDate } : {}),
        ...(endDate ? { endDate } : {}),
      };
      const blob = await saleService.exportCsv(params);
      const url = window.URL.createObjectURL(new Blob([blob], { type: 'text/csv;charset=utf-8;' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'inventiq-sales.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      showToast('success', 'Sales CSV exported.');
    } catch (err) {
      showToast('error', err?.response?.data?.message || 'Failed to export sales CSV.');
    } finally {
      setExportLoading(false);
    }
  };

  const handleRecordPayment = async (payload) => {
    if (!paymentSale) return;
    setPaymentLoading(true);
    setPaymentError('');
    try {
      await saleService.recordPayment(paymentSale._id, payload);
      showToast('success', 'Customer payment recorded.');
      setPaymentSale(null);
      setDrawerSaleId(null);
      fetchSales();
    } catch (err) {
      setPaymentError(err?.response?.data?.message || err?.message || 'Failed to record payment.');
    } finally {
      setPaymentLoading(false);
    }
  };

  const handleCancelSale = async (e) => {
    e.preventDefault();
    if (!cancelTarget || cancelLoading) return;
    setCancelLoading(true);
    try {
      await saleService.cancelSale(
        cancelTarget._id,
        cancelReason.trim() || 'Sale cancelled by administrator'
      );
      showToast('success', `Sale ${cancelTarget.invoiceNumber} cancelled and stock restored.`);
      setCancelTarget(null);
      setCancelReason('');
      setDrawerSaleId(null);
      fetchSales();
    } catch (err) {
      showToast('error', err?.response?.data?.message || 'Failed to cancel sale.');
    } finally {
      setCancelLoading(false);
    }
  };

  const columns = [
    {
      key: 'invoiceNumber',
      label: 'Invoice',
      sortable: true,
      hideable: false,
      render: (row) => (
        <span className="font-mono text-xs font-semibold text-foreground whitespace-nowrap">
          {row.invoiceNumber}
        </span>
      ),
    },
    {
      key: 'customer',
      label: 'Customer',
      render: (row) => (
        <div>
          <p className="text-xs font-medium text-foreground">
            {row.customerName || 'Walk-in'}
          </p>
          {row.customerPhone && (
            <p className="text-[11px] text-muted-foreground tabular-nums">{row.customerPhone}</p>
          )}
        </div>
      ),
    },
    {
      key: 'saleDate',
      label: 'Date',
      sortable: true,
      render: (row) => (
        <span className="text-xs text-muted-foreground tabular-nums whitespace-nowrap">
          {formatDate(row.saleDate)}
        </span>
      ),
    },
    ...(isAdmin
      ? [
          {
            key: 'soldBy',
            label: 'Staff',
            render: (row) => (
              <span className="text-xs text-muted-foreground">
                {row.soldBy?.fullName || '—'}
              </span>
            ),
          },
        ]
      : []),
    {
      key: 'items',
      label: 'Items',
      numeric: true,
      align: 'right',
      render: (row) => Array.isArray(row.items) ? row.items.length : 0,
    },
    {
      key: 'totalAmount',
      label: 'Total Payable',
      sortable: true,
      numeric: true,
      align: 'right',
      render: (row) => (
        <span className="font-semibold">{formatCurrency(row.totalAmount, true)}</span>
      ),
    },
    {
      key: 'paymentMethod',
      label: 'Method',
      render: (row) => (
        <span className="text-xs uppercase text-muted-foreground whitespace-nowrap">
          {String(row.paymentMethod || 'cash').replace(/_/g, ' ')}
        </span>
      ),
    },
    {
      key: 'paymentStatus',
      label: 'Payment',
      render: (row) => <StatusBadge status={row.paymentStatus} />,
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => <StatusBadge status={row.status} />,
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      hideable: false,
      render: (row) => {
        const items = [
          {
            label: 'View Details',
            icon: Eye,
            onClick: () => setDrawerSaleId(row._id),
          },
          {
            label: 'View Receipt',
            icon: Printer,
            onClick: () => setReceiptSale(row),
          },
        ];
        if (isAdmin && row.status === 'completed') {
          const isUnverifiedLegacyPartial =
            row.paymentStatus === 'partial' &&
            (row.paidAmount === null || row.paidAmount === undefined);
          if (row.paymentStatus !== 'paid' && !isUnverifiedLegacyPartial) {
            items.push({
              label: 'Record Payment',
              icon: Wallet,
              onClick: () => {
                setPaymentError('');
                setPaymentSale(row);
              },
            });
          }
          items.push({
            label: 'Cancel Sale',
            icon: XCircle,
            danger: true,
            onClick: () => {
              setCancelReason('');
              setCancelTarget(row);
            },
          });
        }
        return (
          <div className="flex justify-end" onClick={(e) => e.stopPropagation()}>
            <DropdownMenu
              trigger={
                <button
                  type="button"
                  aria-label={`Actions for ${row.invoiceNumber}`}
                  className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-surface-hover transition-colors cursor-pointer"
                >
                  <MoreVertical className="h-4 w-4" aria-hidden="true" />
                </button>
              }
              items={items}
            />
          </div>
        );
      },
    },
  ];

  const activeFilterCount =
    (paymentMethod !== 'all' ? 1 : 0) +
    (paymentStatus !== 'all' ? 1 : 0) +
    (status !== 'all' ? 1 : 0);

  return (
    <div className="space-y-4 max-w-[1440px] mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            {isAdmin ? 'Sales Ledger' : 'My Sales'}
          </h1>
          {loading && !summary ? (
            <Skeleton className="h-4 w-80 mt-1.5" />
          ) : summary ? (
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground tabular-nums">
              <span>
                Today:{' '}
                <strong className="text-foreground font-semibold">
                  {formatCurrency(summary.todaySalesAmount, false)}
                </strong>{' '}
                ({formatCount(summary.todaySalesCount, 'order')})
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Period Net:{' '}
                <strong className="text-foreground font-semibold">
                  {formatCurrency(summary.periodNetSales, false)}
                </strong>
              </span>
              {isAdmin && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    Collected:{' '}
                    <strong className="text-[var(--iq-success)] font-semibold">
                      {formatCurrency(summary.collectedAmount, false)}
                    </strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Receivables:{' '}
                    <strong className="text-[var(--iq-warning)] font-semibold">
                      {formatCurrency(summary.outstandingAmount, false)}
                    </strong>
                  </span>
                </>
              )}
            </div>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={fetchSales}
            disabled={loading || isRefreshing}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleExportCsv}
            isLoading={exportLoading}
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Export CSV</span>
          </Button>
          <Link to="/pos">
            <Button type="button" size="sm">
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>New Sale (POS)</span>
            </Button>
          </Link>
        </div>
      </div>

      <section
        aria-label="Sales ledger"
        className="rounded-[8px] border border-border bg-surface overflow-hidden"
      >
        <TableToolbar
          searchValue={searchInput}
          onSearchChange={setSearchInput}
          searchPlaceholder="Search invoice or customer"
          filters={
            <>
              <DateRangePicker
                startDate={startDate}
                endDate={endDate}
                onStartDateChange={(val) => updateParams({ startDate: val }, true)}
                onEndDateChange={(val) => updateParams({ endDate: val }, true)}
              />
              <FilterPopover
                label="Filters"
                activeCount={activeFilterCount}
                onReset={() =>
                  updateParams({ paymentMethod: 'all', paymentStatus: 'all', status: 'all' }, true)
                }
              >
                <Select
                  label="Payment Method"
                  value={paymentMethod}
                  onChange={(e) => updateParams({ paymentMethod: e.target.value }, true)}
                  options={[
                    { value: 'all', label: 'All Methods' },
                    { value: 'cash', label: 'Cash' },
                    { value: 'upi', label: 'UPI' },
                    { value: 'card', label: 'Card' },
                    { value: 'bank_transfer', label: 'Bank Transfer' },
                    { value: 'other', label: 'Other' },
                  ]}
                />
                <Select
                  label="Payment Status"
                  value={paymentStatus}
                  onChange={(e) => updateParams({ paymentStatus: e.target.value }, true)}
                  options={[
                    { value: 'all', label: 'All Payments' },
                    { value: 'paid', label: 'Paid' },
                    { value: 'partial', label: 'Partial' },
                    { value: 'pending', label: 'Pending' },
                  ]}
                />
                <Select
                  label="Transaction Status"
                  value={status}
                  onChange={(e) => updateParams({ status: e.target.value }, true)}
                  options={[
                    { value: 'all', label: 'All Statuses' },
                    { value: 'completed', label: 'Completed' },
                    { value: 'cancelled', label: 'Cancelled' },
                  ]}
                />
              </FilterPopover>
              {(urlSearch || activeFilterCount > 0 || startDate || endDate) && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput('');
                    setSearchParams(new URLSearchParams());
                  }}
                  className="text-xs font-medium text-primary hover:underline cursor-pointer px-1"
                >
                  Clear all
                </button>
              )}
            </>
          }
        />

        <DataTable
          framed={false}
          ariaLabel="Sales transactions table"
          columns={columns}
          data={sales}
          loading={loading}
          isRefreshing={isRefreshing}
          error={error}
          onRetry={fetchSales}
          sortBy={sortBy}
          sortOrder={sortOrder}
          onSortChange={handleSortChange}
          pagination={pagination}
          onPageChange={(p) => updateParams({ page: p }, false)}
          onPageSizeChange={(nextLimit) => updateParams({ limit: nextLimit, page: 1 }, false)}
          onRowClick={(row) => setDrawerSaleId(row._id)}
          emptyTitle="No sales transactions found"
          emptyDescription="Create a sale in the POS workspace or adjust your filters."
          emptyAction={
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setSearchInput('');
                setSearchParams(new URLSearchParams());
              }}
            >
              Clear filters
            </Button>
          }
        />
      </section>

      <SaleDetailsDrawer
        saleId={drawerSaleId}
        isOpen={Boolean(drawerSaleId)}
        onClose={() => setDrawerSaleId(null)}
        isAdmin={isAdmin}
        onViewReceipt={(s) => setReceiptSale(s)}
        onRecordPayment={(s) => {
          setPaymentError('');
          setPaymentSale(s);
        }}
        onCancelSale={(s) => {
          setCancelReason('');
          setCancelTarget(s);
        }}
      />

      {receiptSale && (
        <Suspense fallback={null}>
          <ReceiptModal
            isOpen={Boolean(receiptSale)}
            onClose={() => setReceiptSale(null)}
            sale={receiptSale}
          />
        </Suspense>
      )}

      <RecordPaymentModal
        isOpen={Boolean(paymentSale)}
        onClose={() => setPaymentSale(null)}
        onSubmit={handleRecordPayment}
        title="Record Customer Payment"
        invoiceNumber={paymentSale?.invoiceNumber}
        totalAmount={paymentSale?.totalAmount || 0}
        paidAmount={paymentSale?.paidAmount ?? (paymentSale?.paymentStatus === 'paid' ? paymentSale?.totalAmount : 0)}
        defaultMethod={paymentSale?.paymentMethod || 'cash'}
        loading={paymentLoading}
        serverError={paymentError}
      />

      <Dialog
        isOpen={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        size="sm"
        title={`Cancel Sale ${cancelTarget?.invoiceNumber}?`}
        description="Cancelling preserves the transaction record and restores item stock atomically."
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setCancelTarget(null)}
              disabled={cancelLoading}
            >
              Keep Sale
            </Button>
            <Button
              type="submit"
              form="cancel-sale-form"
              variant="danger"
              isLoading={cancelLoading}
              disabled={cancelLoading}
            >
              Confirm Cancellation
            </Button>
          </>
        }
      >
        <form id="cancel-sale-form" onSubmit={handleCancelSale} className="space-y-3">
          <Input
            label="Cancellation Reason"
            required
            placeholder="e.g., Customer changed mind before dispatch"
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
          />
        </form>
      </Dialog>
    </div>
  );
}

export default SalesPage;
