import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, MoreVertical, Eye, Pencil, Archive, RotateCcw, Trash2 } from 'lucide-react';
import { TableToolbar } from '@/components/common/TableToolbar';
import { DataTable } from '@/components/common/DataTable';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { SupplierFormModal } from '@/components/suppliers/SupplierFormModal';
import { SupplierDetailsDrawer } from '@/components/suppliers/SupplierDetailsDrawer';
import { Button } from '@/components/ui/Button';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { DropdownMenu } from '@/components/ui/Dialog';
import { Skeleton } from '@/components/ui/Skeleton';
import { useDebounce } from '@/hooks/useDebounce';
import { useToast } from '@/context/ToastContext';
import supplierService from '@/services/supplierService';
import { formatCurrency, formatDate } from '@/utils/formatters';

export function SuppliersPage() {
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const status = searchParams.get('status') || 'all';
  const urlSearch = searchParams.get('search') || '';
  const sortBy = searchParams.get('sortBy') || 'supplierName';
  const sortOrder = searchParams.get('sortOrder') || 'asc';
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

  const [suppliers, setSuppliers] = useState([]);
  const [summary, setSummary] = useState(null);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0, limit: 10 });
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const hasLoadedRef = useRef(false);
  const abortRef = useRef(null);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState(null);
  const [formLoading, setFormLoading] = useState(false);
  const [formError, setFormError] = useState('');

  const [drawerSupplierId, setDrawerSupplierId] = useState(null);
  const [confirmState, setConfirmState] = useState({ open: false, mode: null, supplier: null });
  const [actionLoading, setActionLoading] = useState(false);

  const fetchSuppliers = useCallback(async () => {
    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    if (hasLoadedRef.current) setIsRefreshing(true);
    else setLoading(true);
    setError(null);

    try {
      const params = { page, limit, status, sortBy, sortOrder };
      if (urlSearch.trim()) params.search = urlSearch.trim();

      const res = await supplierService.getSuppliers(params, controller.signal);
      if (res?.success && res.data) {
        hasLoadedRef.current = true;
        setSuppliers(res.data.suppliers || []);
        setSummary(res.data.summary || null);
        setPagination(res.data.pagination || { page, pages: 1, total: 0, limit });
      } else {
        setError(res?.message || 'Failed to load suppliers');
      }
    } catch (err) {
      if (err?.name === 'CanceledError' || err?.name === 'AbortError' || err?.code === 'ERR_CANCELED') {
        return;
      }
      setError(err?.response?.data?.message || err?.message || 'Error fetching suppliers');
    } finally {
      if (abortRef.current === controller) {
        setLoading(false);
        setIsRefreshing(false);
      }
    }
  }, [page, limit, status, sortBy, sortOrder, urlSearch]);

  useEffect(() => {
    fetchSuppliers();
    return () => abortRef.current?.abort();
  }, [fetchSuppliers]);

  const handleSortChange = (field) => {
    const nextOrder = sortBy === field && sortOrder === 'asc' ? 'desc' : 'asc';
    updateParams({ sortBy: field, sortOrder: nextOrder }, false);
  };

  const handleFormSubmit = async (payload) => {
    setFormLoading(true);
    setFormError('');
    try {
      if (editingSupplier?._id) {
        await supplierService.updateSupplier(editingSupplier._id, payload);
        showToast('success', 'Supplier updated successfully.');
      } else {
        await supplierService.createSupplier(payload);
        showToast('success', 'Supplier created successfully.');
      }
      setIsFormOpen(false);
      fetchSuppliers();
    } catch (err) {
      setFormError(err?.response?.data?.message || err?.message || 'Failed to save supplier.');
    } finally {
      setFormLoading(false);
    }
  };

  const handleConfirmAction = async () => {
    const { mode, supplier } = confirmState;
    if (!supplier) return;
    setActionLoading(true);
    try {
      if (mode === 'delete') {
        await supplierService.deleteSupplier(supplier._id);
        showToast('success', `'${supplier.supplierName}' deleted.`);
      } else if (mode === 'archive') {
        await supplierService.updateSupplier(supplier._id, { isActive: false });
        showToast('success', `'${supplier.supplierName}' archived. Purchase history preserved.`);
      } else if (mode === 'restore') {
        await supplierService.updateSupplier(supplier._id, { isActive: true });
        showToast('success', `'${supplier.supplierName}' restored to active vendors.`);
      }
      setConfirmState({ open: false, mode: null, supplier: null });
      setDrawerSupplierId(null);
      fetchSuppliers();
    } catch (err) {
      showToast('error', err?.response?.data?.message || 'Operation failed.');
      setConfirmState({ open: false, mode: null, supplier: null });
    } finally {
      setActionLoading(false);
    }
  };

  const columns = [
    {
      key: 'supplierName',
      label: 'Supplier',
      sortable: true,
      hideable: false,
      render: (row) => (
        <div className="min-w-[180px]">
          <p className="font-medium text-foreground">{row.supplierName}</p>
          <p className="text-xs text-muted-foreground mt-0.5">
            {row.contactPerson || '—'}
            {row.city ? ` · ${row.city}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'phone',
      label: 'Phone',
      render: (row) => <span className="text-xs tabular-nums text-foreground">{row.phone}</span>,
    },
    {
      key: 'email',
      label: 'Email',
      render: (row) => <span className="text-xs text-muted-foreground">{row.email}</span>,
    },
    {
      key: 'productsSuppliedCount',
      label: 'Products',
      sortable: true,
      numeric: true,
      align: 'right',
      render: (row) => row.productsSuppliedCount ?? 0,
    },
    {
      key: 'totalPurchasesCount',
      label: 'Orders',
      sortable: true,
      numeric: true,
      align: 'right',
      render: (row) => row.totalPurchasesCount ?? 0,
    },
    {
      key: 'totalPurchasesAmount',
      label: 'Total Spend',
      sortable: true,
      numeric: true,
      align: 'right',
      render: (row) => (
        <span className="font-medium">{formatCurrency(row.totalPurchasesAmount ?? 0, false)}</span>
      ),
    },
    {
      key: 'lastPurchaseDate',
      label: 'Last Purchase',
      render: (row) => (
        <span className="text-xs text-muted-foreground tabular-nums">
          {row.lastPurchaseDate ? formatDate(row.lastPurchaseDate) : 'None'}
        </span>
      ),
    },
    {
      key: 'isActive',
      label: 'Status',
      render: (row) => <StatusBadge status={row.isActive ? 'active' : 'archived'} />,
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      hideable: false,
      render: (row) => (
        <div className="flex justify-end" onClick={(e) => e.stopPropagation()}>
          <DropdownMenu
            trigger={
              <button
                type="button"
                aria-label={`Actions for ${row.supplierName}`}
                className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-surface-hover transition-colors cursor-pointer"
              >
                <MoreVertical className="h-4 w-4" aria-hidden="true" />
              </button>
            }
            items={[
              {
                label: 'View Details',
                icon: Eye,
                onClick: () => setDrawerSupplierId(row._id),
              },
              {
                label: 'Edit Supplier',
                icon: Pencil,
                onClick: () => {
                  setEditingSupplier(row);
                  setFormError('');
                  setIsFormOpen(true);
                },
              },
              row.isActive
                ? {
                    label: 'Archive Supplier',
                    icon: Archive,
                    onClick: () =>
                      setConfirmState({ open: true, mode: 'archive', supplier: row }),
                  }
                : {
                    label: 'Restore Supplier',
                    icon: RotateCcw,
                    onClick: () =>
                      setConfirmState({ open: true, mode: 'restore', supplier: row }),
                  },
              {
                label: 'Delete Supplier',
                icon: Trash2,
                danger: true,
                onClick: () => setConfirmState({ open: true, mode: 'delete', supplier: row }),
              },
            ]}
          />
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4 max-w-[1440px] mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">Suppliers</h1>
          {loading && !summary ? (
            <Skeleton className="h-4 w-72 mt-1.5" />
          ) : summary ? (
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground tabular-nums">
              <span>
                <strong className="text-foreground font-semibold">
                  {summary.activeSuppliers} / {summary.totalSuppliers}
                </strong>{' '}
                Active Suppliers
              </span>
              <span aria-hidden="true">·</span>
              <span>
                <strong className="text-foreground font-semibold">
                  {summary.suppliersWithRecentPurchases}
                </strong>{' '}
                Active (30d)
              </span>
              <span aria-hidden="true">·</span>
              <span>
                30d Spend:{' '}
                <strong className="text-foreground font-semibold">
                  {formatCurrency(summary.periodExpenditure30d, false)}
                </strong>
              </span>
            </div>
          ) : null}
        </div>

        <Button
          type="button"
          size="sm"
          onClick={() => {
            setEditingSupplier(null);
            setFormError('');
            setIsFormOpen(true);
          }}
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Add Supplier</span>
        </Button>
      </div>

      <section
        aria-label="Suppliers directory"
        className="rounded-[8px] border border-border bg-surface overflow-hidden"
      >
        <TableToolbar
          searchValue={searchInput}
          onSearchChange={setSearchInput}
          searchPlaceholder="Search by company, contact, phone, email, city, or GSTIN..."
          actions={
            <SegmentedControl
              size="sm"
              ariaLabel="Supplier status filter"
              value={status}
              onChange={(val) => updateParams({ status: val }, true)}
              options={[
                { value: 'all', label: 'All' },
                { value: 'active', label: 'Active' },
                { value: 'inactive', label: 'Archived' },
              ]}
            />
          }
        />

        <DataTable
          framed={false}
          ariaLabel="Suppliers table"
          columns={columns}
          data={suppliers}
          loading={loading}
          isRefreshing={isRefreshing}
          error={error}
          onRetry={fetchSuppliers}
          sortBy={sortBy}
          sortOrder={sortOrder}
          onSortChange={handleSortChange}
          pagination={pagination}
          onPageChange={(p) => updateParams({ page: p }, false)}
          onPageSizeChange={(nextLimit) => updateParams({ limit: nextLimit, page: 1 }, false)}
          onRowClick={(row) => setDrawerSupplierId(row._id)}
          emptyTitle="No suppliers found"
          emptyDescription="Add a supplier or adjust your search criteria."
        />
      </section>

      <SupplierDetailsDrawer
        supplierId={drawerSupplierId}
        isOpen={Boolean(drawerSupplierId)}
        onClose={() => setDrawerSupplierId(null)}
        onEdit={(sup) => {
          setDrawerSupplierId(null);
          setEditingSupplier(sup);
          setFormError('');
          setIsFormOpen(true);
        }}
        onToggleArchive={(sup) =>
          setConfirmState({
            open: true,
            mode: sup.isActive ? 'archive' : 'restore',
            supplier: sup,
          })
        }
      />

      <SupplierFormModal
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        onSubmit={handleFormSubmit}
        initialData={editingSupplier}
        loading={formLoading}
        serverError={formError}
      />

      <ConfirmDialog
        isOpen={confirmState.open}
        onClose={() => setConfirmState({ open: false, mode: null, supplier: null })}
        onConfirm={handleConfirmAction}
        isLoading={actionLoading}
        variant={confirmState.mode === 'delete' || confirmState.mode === 'archive' ? 'danger' : 'info'}
        confirmText={
          confirmState.mode === 'delete'
            ? 'Delete'
            : confirmState.mode === 'archive'
            ? 'Archive'
            : 'Restore'
        }
        title={
          confirmState.mode === 'delete'
            ? `Delete "${confirmState.supplier?.supplierName}"?`
            : confirmState.mode === 'archive'
            ? `Archive "${confirmState.supplier?.supplierName}"?`
            : `Restore "${confirmState.supplier?.supplierName}"?`
        }
        message={
          confirmState.mode === 'delete'
            ? 'Suppliers referenced by existing products or purchase orders cannot be permanently deleted. Archive the supplier instead to preserve historical records.'
            : confirmState.mode === 'archive'
            ? 'Archiving prevents new purchase orders from selecting this supplier while preserving all historical purchase records and product links.'
            : 'Restoring makes this supplier active again.'
        }
      />
    </div>
  );
}

export default SuppliersPage;
