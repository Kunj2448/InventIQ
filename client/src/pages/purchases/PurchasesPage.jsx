import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import {
  Plus,
  Download,
  RefreshCw,
  MoreVertical,
  Eye,
  Wallet,
  XCircle,
} from 'lucide-react';
import { TableToolbar } from '@/components/common/TableToolbar';
import { DataTable } from '@/components/common/DataTable';
import { SearchableSelect } from '@/components/common/SearchableSelect';
import { RecordPaymentModal } from '@/components/common/RecordPaymentModal';
import { PurchaseDetailsDrawer } from '@/components/purchases/PurchaseDetailsDrawer';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/FormControls';
import { DateRangePicker } from '@/components/ui/DateRangePicker';
import { FilterPopover } from '@/components/ui/FilterPopover';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Dialog, DropdownMenu } from '@/components/ui/Dialog';
import { Input } from '@/components/ui/Input';
import { InlineAlert } from '@/components/ui/InlineAlert';
import { Skeleton } from '@/components/ui/Skeleton';
import { useDebounce } from '@/hooks/useDebounce';
import { useToast } from '@/context/ToastContext';
import purchaseService from '@/services/purchaseService';
import supplierService from '@/services/supplierService';
import { formatCurrency, formatDate } from '@/utils/formatters';

export function PurchasesPage() {
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const urlSearch = searchParams.get('search') || '';
  const supplier = searchParams.get('supplier') || 'all';
  const paymentStatus = searchParams.get('paymentStatus') || 'all';
  const status = searchParams.get('status') || 'all';
  const startDate = searchParams.get('startDate') || '';
  const endDate = searchParams.get('endDate') || '';
  const sortBy = searchParams.get('sortBy') || 'purchaseDate';
  const sortOrder = searchParams.get('sortOrder') || 'desc';
  const page = Math.max(1, Number(searchParams.get('page')) || 1);
  const limit = Math.min(100, Math.max(10, Number(searchParams.get('limit')) || 10));

  const [searchInput, setSearchInput] = useState(urlSearch);
  const debouncedSearch = useDebounce(searchInput, 300);
  const [selectedSupplierObj, setSelectedSupplierObj] = useState(null);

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

  const [purchases, setPurchases] = useState([]);
  const [summary, setSummary] = useState(null);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0, limit: 10 });
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const hasLoadedRef = useRef(false);
  const abortRef = useRef(null);

  const [entryOpen, setEntryOpen] = useState(false);
  const [entryLoading, setEntryLoading] = useState(false);
  const [entryError, setEntryError] = useState('');

  const [drawerPurchaseId, setDrawerPurchaseId] = useState(null);
  const [paymentPurchase, setPaymentPurchase] = useState(null);
  const [paymentLoading, setPaymentLoading] = useState(false);
  const [paymentError, setPaymentError] = useState('');

  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelLoading, setCancelLoading] = useState(false);
  const [exportLoading, setExportLoading] = useState(false);

  const fetchSuppliers = useCallback(async (q, signal) => {
    const res = await supplierService.getSupplierOptions({ search: q, limit: 25 }, signal);
    return (res?.data?.suppliers || []).map((s) => ({ _id: s._id, label: s.supplierName }));
  }, []);

  const fetchPurchases = useCallback(async () => {
    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    if (hasLoadedRef.current) setIsRefreshing(true);
    else setLoading(true);
    setError(null);

    try {
      const params = { page, limit, sortBy, sortOrder };
      if (urlSearch.trim()) params.search = urlSearch.trim();
      if (supplier !== 'all') params.supplier = supplier;
      if (paymentStatus !== 'all') params.paymentStatus = paymentStatus;
      if (status !== 'all') params.status = status;
      if (startDate) params.startDate = startDate;
      if (endDate) params.endDate = endDate;

      const res = await purchaseService.getPurchases(params, controller.signal);
      if (res?.success && res.data) {
        hasLoadedRef.current = true;
        setPurchases(res.data.purchases || []);
        setSummary(res.data.summary || null);
        setPagination(res.data.pagination || { page, pages: 1, total: 0, limit });
      } else {
        setError(res?.message || 'Failed to load purchases');
      }
    } catch (err) {
      if (err?.name === 'CanceledError' || err?.name === 'AbortError' || err?.code === 'ERR_CANCELED') {
        return;
      }
      setError(err?.response?.data?.message || err?.message || 'Error fetching purchases');
    } finally {
      if (abortRef.current === controller) {
        setLoading(false);
        setIsRefreshing(false);
      }
    }
  }, [page, limit, sortBy, sortOrder, urlSearch, supplier, paymentStatus, status, startDate, endDate]);

  useEffect(() => {
    fetchPurchases();
    return () => abortRef.current?.abort();
  }, [fetchPurchases]);

  const handleSortChange = (field) => {
    const nextOrder = sortBy === field && sortOrder === 'asc' ? 'desc' : 'asc';
    updateParams({ sortBy: field, sortOrder: nextOrder }, false);
  };

  const handleCreatePurchase = async (payload) => {
    setEntryLoading(true);
    setEntryError('');
    try {
      const res = await purchaseService.createPurchase(payload);
      showToast(
        'success',
        `Purchase ${res?.data?.purchase?.invoiceNumber || ''} recorded and stock increased.`
      );
      setEntryOpen(false);
      fetchPurchases();
    } catch (err) {
      setEntryError(err?.response?.data?.message || err?.message || 'Failed to record purchase.');
    } finally {
      setEntryLoading(false);
    }
  };

  const handleRecordPayment = async (payload) => {
    if (!paymentPurchase) return;
    setPaymentLoading(true);
    setPaymentError('');
    try {
      await purchaseService.recordPayment(paymentPurchase._id, payload);
      showToast('success', 'Supplier payment recorded.');
      setPaymentPurchase(null);
      setDrawerPurchaseId(null);
      fetchPurchases();
    } catch (err) {
      setPaymentError(err?.response?.data?.message || err?.message || 'Failed to record payment.');
    } finally {
      setPaymentLoading(false);
    }
  };

  const handleCancelPurchase = async (e) => {
    e.preventDefault();
    if (!cancelTarget || cancelLoading) return;
    setCancelLoading(true);
    try {
      await purchaseService.cancelPurchase(
        cancelTarget._id,
        cancelReason.trim() || 'Purchase cancelled by administrator'
      );
      showToast('success', `Purchase ${cancelTarget.invoiceNumber} cancelled and stock reversed.`);
      setCancelTarget(null);
      setCancelReason('');
      setDrawerPurchaseId(null);
      fetchPurchases();
    } catch (err) {
      showToast('error', err?.response?.data?.message || 'Cannot cancel purchase.');
    } finally {
      setCancelLoading(false);
    }
  };

  const handleExportCsv = async () => {
    setExportLoading(true);
    try {
      const params = {
        sortBy,
        sortOrder,
        ...(urlSearch.trim() ? { search: urlSearch.trim() } : {}),
        ...(supplier !== 'all' ? { supplier } : {}),
        ...(paymentStatus !== 'all' ? { paymentStatus } : {}),
        ...(status !== 'all' ? { status } : {}),
        ...(startDate ? { startDate } : {}),
        ...(endDate ? { endDate } : {}),
      };
      const blob = await purchaseService.exportCsv(params);
      const url = window.URL.createObjectURL(new Blob([blob], { type: 'text/csv;charset=utf-8;' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'inventiq-purchases.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      showToast('success', 'Purchases CSV exported.');
    } catch (err) {
      showToast('error', err?.response?.data?.message || 'Failed to export purchases CSV.');
    } finally {
      setExportLoading(false);
    }
  };

  const columns = [
    {
      key: 'invoiceNumber',
      label: 'Purchase Ref',
      sortable: true,
      hideable: false,
      render: (row) => (
        <div>
          <p className="font-mono text-xs font-semibold text-foreground whitespace-nowrap">
            {row.invoiceNumber}
          </p>
          {row.supplierInvoiceNumber && (
            <p className="text-[11px] text-muted-foreground font-mono">
              Ref: {row.supplierInvoiceNumber}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'supplier',
      label: 'Supplier',
      render: (row) => (
        <span className="text-xs font-medium text-foreground">
          {row.supplier?.supplierName || 'Unknown'}
        </span>
      ),
    },
    {
      key: 'purchaseDate',
      label: 'Date',
      sortable: true,
      render: (row) => (
        <span className="text-xs text-muted-foreground tabular-nums whitespace-nowrap">
          {formatDate(row.purchaseDate)}
        </span>
      ),
    },
    {
      key: 'items',
      label: 'Items',
      numeric: true,
      align: 'right',
      render: (row) => Array.isArray(row.items) ? row.items.length : 0,
    },
    {
      key: 'totalAmount',
      label: 'Order Value',
      sortable: true,
      numeric: true,
      align: 'right',
      render: (row) => (
        <span className="font-semibold">{formatCurrency(row.totalAmount, true)}</span>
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
            onClick: () => setDrawerPurchaseId(row._id),
          },
        ];
        if (row.status === 'completed') {
          const isUnverifiedLegacyPartial =
            row.paymentStatus === 'partial' &&
            (row.paidAmount === null || row.paidAmount === undefined);
          if (row.paymentStatus !== 'paid' && !isUnverifiedLegacyPartial) {
            items.push({
              label: 'Record Payment',
              icon: Wallet,
              onClick: () => {
                setPaymentError('');
                setPaymentPurchase(row);
              },
            });
          }
          items.push({
            label: 'Cancel Purchase',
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
    (paymentStatus !== 'all' ? 1 : 0) + (status !== 'all' ? 1 : 0);

  return (
    <div className="space-y-4 max-w-[1440px] mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">Purchases</h1>
          {loading && !summary ? (
            <Skeleton className="h-4 w-80 mt-1.5" />
          ) : summary ? (
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground tabular-nums">
              <span>
                Today:{' '}
                <strong className="text-foreground font-semibold">
                  {formatCurrency(summary.todayPurchasesAmount, false)}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Period Value:{' '}
                <strong className="text-foreground font-semibold">
                  {formatCurrency(summary.periodPurchasesAmount, false)}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Verified Paid:{' '}
                <strong className="text-[var(--iq-success)] font-semibold">
                  {formatCurrency(summary.verifiedPaidAmount, false)}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Verified Outstanding:{' '}
                <strong className="text-[var(--iq-warning)] font-semibold">
                  {formatCurrency(summary.verifiedOutstandingAmount, false)}
                </strong>
              </span>
              {summary.unverifiedPaymentCount > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[var(--iq-warning)] font-medium">
                    Purchase Value with Unverified Payments:{' '}
                    <strong className="font-semibold">
                      {formatCurrency(summary.unverifiedPartialAmount || 0, false)}
                    </strong>{' '}
                    ({summary.unverifiedPaymentCount}{' '}
                    {summary.unverifiedPaymentCount === 1 ? 'order' : 'orders'})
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
            onClick={fetchPurchases}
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
          <Button
            type="button"
            size="sm"
            onClick={() => navigate('/purchases/new')}
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Record Stock Receipt</span>
          </Button>
        </div>
      </div>

      {summary?.unverifiedPaymentCount > 0 && (
        <InlineAlert
          variant="warning"
          title={`${summary.unverifiedPaymentCount} legacy partial ${
            summary.unverifiedPaymentCount === 1 ? 'purchase lacks' : 'purchases lack'
          } a recorded paid amount (${formatCurrency(summary.unverifiedPartialAmount || 0, false)})`}
        >
          <p>
            Verified Paid and Verified Outstanding include only purchases with known payment amounts. Historical partial records without a stored paid amount are reported separately rather than fabricated.
          </p>
        </InlineAlert>
      )}

      <section
        aria-label="Purchases ledger"
        className="rounded-[8px] border border-border bg-surface overflow-hidden"
      >
        <TableToolbar
          searchValue={searchInput}
          onSearchChange={setSearchInput}
          searchPlaceholder="Search purchase or supplier"
          filters={
            <>
              <div className="w-44">
                <SearchableSelect
                  value={supplier}
                  selectedOption={selectedSupplierObj}
                  onChange={(val, opt) => {
                    setSelectedSupplierObj(opt);
                    updateParams({ supplier: val }, true);
                  }}
                  fetchOptions={fetchSuppliers}
                  allowAll
                  allLabel="All Suppliers"
                  placeholder="All Suppliers"
                  searchPlaceholder="Filter suppliers..."
                />
              </div>
              <DateRangePicker
                startDate={startDate}
                endDate={endDate}
                onStartDateChange={(val) => updateParams({ startDate: val }, true)}
                onEndDateChange={(val) => updateParams({ endDate: val }, true)}
              />
              <FilterPopover
                label="Filters"
                activeCount={activeFilterCount}
                onReset={() => updateParams({ paymentStatus: 'all', status: 'all' }, true)}
              >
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
                  label="Receipt Status"
                  value={status}
                  onChange={(e) => updateParams({ status: e.target.value }, true)}
                  options={[
                    { value: 'all', label: 'All Statuses' },
                    { value: 'completed', label: 'Completed' },
                    { value: 'cancelled', label: 'Cancelled' },
                  ]}
                />
              </FilterPopover>
              {(urlSearch || supplier !== 'all' || activeFilterCount > 0 || startDate || endDate) && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput('');
                    setSelectedSupplierObj(null);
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
          ariaLabel="Purchases table"
          columns={columns}
          data={purchases}
          loading={loading}
          isRefreshing={isRefreshing}
          error={error}
          onRetry={fetchPurchases}
          sortBy={sortBy}
          sortOrder={sortOrder}
          onSortChange={handleSortChange}
          pagination={pagination}
          onPageChange={(p) => updateParams({ page: p }, false)}
          onPageSizeChange={(nextLimit) => updateParams({ limit: nextLimit, page: 1 }, false)}
          onRowClick={(row) => setDrawerPurchaseId(row._id)}
          emptyTitle="No stock receipts found"
          emptyDescription="Record a new stock receipt or adjust your filters."
          emptyAction={
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setSearchInput('');
                setSelectedSupplierObj(null);
                setSearchParams(new URLSearchParams());
              }}
            >
              Clear filters
            </Button>
          }
        />
      </section>

      <PurchaseDetailsDrawer
        purchaseId={drawerPurchaseId}
        isOpen={Boolean(drawerPurchaseId)}
        onClose={() => setDrawerPurchaseId(null)}
        onRecordPayment={(p) => {
          setPaymentError('');
          setPaymentPurchase(p);
        }}
        onCancelPurchase={(p) => {
          setCancelReason('');
          setCancelTarget(p);
        }}
      />

      <RecordPaymentModal
        isOpen={Boolean(paymentPurchase)}
        onClose={() => setPaymentPurchase(null)}
        onSubmit={handleRecordPayment}
        title="Record Supplier Payment"
        invoiceNumber={paymentPurchase?.invoiceNumber}
        totalAmount={paymentPurchase?.totalAmount || 0}
        paidAmount={
          paymentPurchase?.paidAmount ??
          (paymentPurchase?.paymentStatus === 'paid' ? paymentPurchase?.totalAmount : 0)
        }
        defaultMethod={paymentPurchase?.paymentMethod || 'bank_transfer'}
        loading={paymentLoading}
        serverError={paymentError}
      />

      <Dialog
        isOpen={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        size="sm"
        title={`Cancel Purchase ${cancelTarget?.invoiceNumber}?`}
        description="Cancelling reverses incoming stock atomically. It is blocked if received stock has already been sold."
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setCancelTarget(null)}
              disabled={cancelLoading}
            >
              Keep Purchase
            </Button>
            <Button
              type="submit"
              form="cancel-purchase-form"
              variant="danger"
              isLoading={cancelLoading}
              disabled={cancelLoading}
            >
              Confirm Cancellation
            </Button>
          </>
        }
      >
        <form id="cancel-purchase-form" onSubmit={handleCancelPurchase} className="space-y-3">
          <Input
            label="Cancellation Reason"
            required
            placeholder="e.g., Duplicate supplier entry"
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
          />
        </form>
      </Dialog>
    </div>
  );
}

export default PurchasesPage;
