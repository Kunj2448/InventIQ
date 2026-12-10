import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import {
  Plus,
  Download,
  MoreVertical,
  Eye,
  Pencil,
  Archive,
  RotateCcw,
} from 'lucide-react';
import { DataTable } from '@/components/common/DataTable';
import { TableToolbar } from '@/components/common/TableToolbar';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { SearchableSelect } from '@/components/common/SearchableSelect';
import { ProductDetailsDrawer } from '@/components/products/ProductDetailsDrawer';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/FormControls';
import { NumberInput } from '@/components/ui/NumberInput';
import { FilterPopover } from '@/components/ui/FilterPopover';
import { StatusIndicator } from '@/components/ui/StatusBadge';
import { DropdownMenu } from '@/components/ui/Dialog';
import { Skeleton } from '@/components/ui/Skeleton';
import { useDebounce } from '@/hooks/useDebounce';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import productService from '@/services/productService';
import categoryService from '@/services/categoryService';
import supplierService from '@/services/supplierService';
import { formatCurrency, formatDate } from '@/utils/formatters';

const UNIT_FILTER_OPTIONS = [
  { value: 'all', label: 'All Units' },
  { value: 'pcs', label: 'Pieces (pcs)' },
  { value: 'unit', label: 'Unit (unit)' },
  { value: 'box', label: 'Box (box)' },
  { value: 'pack', label: 'Pack (pack)' },
  { value: 'kg', label: 'Kilograms (kg)' },
  { value: 'ltr', label: 'Liters (ltr)' },
];

const STATUS_TABS = [
  { key: 'active', label: 'All Active', countKey: 'activeCount' },
  { key: 'in_stock', label: 'In Stock', countKey: 'inStockCount' },
  { key: 'low_stock', label: 'Low Stock', countKey: 'lowStockCount' },
  { key: 'out_of_stock', label: 'Out of Stock', countKey: 'outOfStockCount' },
  { key: 'archived', label: 'Archived', countKey: 'archivedCount' },
];

function resolveStockStatus(p) {
  if (p.status === 'archived' || p.isActive === false) return 'archived';
  if (Number(p.stockQuantity || 0) === 0) return 'out_of_stock';
  if (Number(p.stockQuantity || 0) <= Number(p.minimumStock || 0)) return 'low_stock';
  return 'in_stock';
}

export function ProductsPage() {
  const { isAdmin, permissions = [] } = useAuth();
  const canExportProducts = isAdmin || permissions.includes('products:export');
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  // URL-synchronized query parameters
  const status = searchParams.get('status') || 'active';
  const category = searchParams.get('category') || 'all';
  const supplier = isAdmin ? searchParams.get('supplier') || 'all' : 'all';
  const urlSearch = searchParams.get('search') || '';
  const unit = searchParams.get('unit') || 'all';
  const minPrice = searchParams.get('minPrice') || '';
  const maxPrice = searchParams.get('maxPrice') || '';
  const minStock = searchParams.get('minStock') || '';
  const maxStock = searchParams.get('maxStock') || '';
  const sortBy = searchParams.get('sortBy') || 'createdAt';
  const sortOrder = searchParams.get('sortOrder') || 'desc';
  const page = Math.max(1, Number(searchParams.get('page')) || 1);
  const limit = Math.min(100, Math.max(10, Number(searchParams.get('limit')) || 10));

  const [searchInput, setSearchInput] = useState(urlSearch);
  const debouncedSearch = useDebounce(searchInput, 300);

  // Sync input if user navigates back/forward
  useEffect(() => {
    setSearchInput(urlSearch);
  }, [urlSearch]);

  const updateParams = useCallback(
    (updates, resetPage = true) => {
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        Object.entries(updates).forEach(([k, v]) => {
          if (v === undefined || v === null || v === '' || (k !== 'status' && v === 'all')) {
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

  // Push debounced search to URL
  useEffect(() => {
    if (debouncedSearch.trim() !== urlSearch.trim()) {
      updateParams({ search: debouncedSearch.trim() }, true);
    }
  }, [debouncedSearch, urlSearch, updateParams]);

  // Selected filter label preservation when arriving via URL (e.g. /products?category=id)
  const [selectedCategoryObj, setSelectedCategoryObj] = useState(null);
  const [selectedSupplierObj, setSelectedSupplierObj] = useState(null);

  useEffect(() => {
    if (category && category !== 'all' && (!selectedCategoryObj || selectedCategoryObj._id !== category)) {
      categoryService
        .getCategoryById(category)
        .then((res) => {
          if (res?.success && res.data?.category) {
            setSelectedCategoryObj({
              _id: res.data.category._id,
              label: res.data.category.categoryName,
            });
          }
        })
        .catch(() => { });
    } else if (category === 'all') {
      setSelectedCategoryObj(null);
    }
  }, [category, selectedCategoryObj]);

  useEffect(() => {
    if (isAdmin && supplier && supplier !== 'all' && (!selectedSupplierObj || selectedSupplierObj._id !== supplier)) {
      supplierService
        .getSupplierById(supplier)
        .then((res) => {
          if (res?.success && res.data?.supplier) {
            setSelectedSupplierObj({
              _id: res.data.supplier._id,
              label: res.data.supplier.supplierName,
            });
          }
        })
        .catch(() => { });
    } else if (supplier === 'all') {
      setSelectedSupplierObj(null);
    }
  }, [isAdmin, supplier, selectedSupplierObj]);

  // Data state
  const [products, setProducts] = useState([]);
  const [summary, setSummary] = useState(null);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0, limit: 10 });
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const hasLoadedRef = useRef(false);
  const abortRef = useRef(null);

  // Table UI state
  const [selectedIds, setSelectedIds] = useState([]);
  const [hiddenColumns, setHiddenColumns] = useState(['sku', 'barcode', 'updatedAt']);

  // Modals & Drawers
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [formLoading, setFormLoading] = useState(false);
  const [formError, setFormError] = useState('');

  const [drawerProductId, setDrawerProductId] = useState(null);
  const [confirmState, setConfirmState] = useState({
    open: false,
    mode: null, // 'archive' | 'restore' | 'bulk_archive' | 'bulk_restore'
    product: null,
    forceWithStock: false,
  });
  const [actionLoading, setActionLoading] = useState(false);
  const [exportLoading, setExportLoading] = useState(false);

  const fetchProducts = useCallback(async () => {
    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    if (hasLoadedRef.current) {
      setIsRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);

    try {
      const params = {
        page,
        limit,
        status,
        sortBy,
        sortOrder,
      };
      if (urlSearch.trim()) params.search = urlSearch.trim();
      if (category !== 'all') params.category = category;
      if (isAdmin && supplier !== 'all') params.supplier = supplier;
      if (unit !== 'all') params.unit = unit;
      if (minPrice !== '') params.minPrice = minPrice;
      if (maxPrice !== '') params.maxPrice = maxPrice;
      if (minStock !== '') params.minStock = minStock;
      if (maxStock !== '') params.maxStock = maxStock;

      const res = await productService.getProducts(params, controller.signal);
      if (res?.success && res.data) {
        hasLoadedRef.current = true;
        setProducts(res.data.products || []);
        setSummary(res.data.summary || null);
        setPagination(res.data.pagination || { page, pages: 1, total: 0, limit });
        setSelectedIds([]);
      } else {
        setError(res?.message || 'Failed to load products');
      }
    } catch (err) {
      if (err?.name === 'CanceledError' || err?.name === 'AbortError' || err?.code === 'ERR_CANCELED') {
        return;
      }
      setError(err?.response?.data?.message || err?.message || 'Error fetching products');
    } finally {
      if (abortRef.current === controller) {
        setLoading(false);
        setIsRefreshing(false);
      }
    }
  }, [
    page,
    limit,
    status,
    sortBy,
    sortOrder,
    urlSearch,
    category,
    supplier,
    isAdmin,
    unit,
    minPrice,
    maxPrice,
    minStock,
    maxStock,
  ]);

  useEffect(() => {
    fetchProducts();
    return () => abortRef.current?.abort();
  }, [fetchProducts]);

  const handleSortChange = (field) => {
    const nextOrder = sortBy === field && sortOrder === 'asc' ? 'desc' : 'asc';
    updateParams({ sortBy: field, sortOrder: nextOrder }, false);
  };

  const handleResetAll = () => {
    setSearchInput('');
    setSelectedCategoryObj(null);
    setSelectedSupplierObj(null);
    setSearchParams(new URLSearchParams({ status: 'active' }));
  };

  const handleOpenCreate = () => {
    navigate('/products/new');
  };

  const handleOpenEdit = (product) => {
    if (product?._id) {
      navigate(`/products/${product._id}/edit`);
    }
  };

  const fetchCategoryOptions = useCallback(async (search, signal) => {
    const res = await categoryService.getCategoryOptions({ search, limit: 25 }, signal);
    return (res?.data?.categories || []).map((c) => ({ _id: c._id, label: c.categoryName }));
  }, []);

  const fetchSupplierOptions = useCallback(async (search, signal) => {
    const res = await supplierService.getSupplierOptions({ search, limit: 25 }, signal);
    return (res?.data?.suppliers || []).map((s) => ({ _id: s._id, label: s.supplierName }));
  }, []);

  const advancedFilterCount =
    (unit !== 'all' ? 1 : 0) +
    (minPrice !== '' || maxPrice !== '' ? 1 : 0) +
    (minStock !== '' || maxStock !== '' ? 1 : 0);

  const handleConfirmAction = async () => {
    setActionLoading(true);
    try {
      const { mode, product, forceWithStock } = confirmState;
      if (mode === 'archive' && product) {
        await productService.archiveProduct(product._id, forceWithStock);
        showToast('success', `'${product.productName}' archived. Historical records preserved.`);
      } else if (mode === 'restore' && product) {
        await productService.restoreProduct(product._id);
        showToast('success', `'${product.productName}' restored to active catalog.`);
      } else if (mode === 'bulk_archive') {
        const res = await productService.bulkAction({
          action: 'archive',
          productIds: selectedIds,
          forceArchiveWithStock: forceWithStock,
        });
        const d = res?.data || {};
        showToast(
          d.failedCount > 0 ? 'warning' : 'success',
          `Archived ${d.succeededCount || 0} product(s)${d.failedCount ? `; ${d.failedCount} skipped (remaining stock or already archived).` : '.'
          }`
        );
      } else if (mode === 'bulk_restore') {
        const res = await productService.bulkAction({
          action: 'restore',
          productIds: selectedIds,
        });
        const d = res?.data || {};
        showToast('success', `Restored ${d.succeededCount || 0} product(s) to active catalog.`);
      }
      setConfirmState({ open: false, mode: null, product: null, forceWithStock: false });
      setDrawerProductId(null);
      fetchProducts();
    } catch (err) {
      const msg = err?.response?.data?.message || err?.message || 'Operation failed.';
      showToast('error', msg);
    } finally {
      setActionLoading(false);
    }
  };

  const handleExportCsv = async (onlySelected = false) => {
    setExportLoading(true);
    try {
      const params = onlySelected && selectedIds.length > 0
        ? { ids: selectedIds.join(',') }
        : {
          status,
          sortBy,
          sortOrder,
          ...(urlSearch.trim() ? { search: urlSearch.trim() } : {}),
          ...(category !== 'all' ? { category } : {}),
          ...(isAdmin && supplier !== 'all' ? { supplier } : {}),
          ...(unit !== 'all' ? { unit } : {}),
          ...(minPrice !== '' ? { minPrice } : {}),
          ...(maxPrice !== '' ? { maxPrice } : {}),
          ...(minStock !== '' ? { minStock } : {}),
          ...(maxStock !== '' ? { maxStock } : {}),
        };

      const blob = await productService.exportCsv(params);
      const url = window.URL.createObjectURL(new Blob([blob], { type: 'text/csv;charset=utf-8;' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'inventiq-products.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      showToast('success', 'CSV export downloaded.');
    } catch (err) {
      showToast('error', err?.response?.data?.message || 'Failed to export CSV.');
    } finally {
      setExportLoading(false);
    }
  };

  const columns = [
    {
      key: 'productName',
      label: 'Product',
      sortable: true,
      hideable: false,
      render: (row) => (
        <div className="min-w-[180px]">
          <p className="font-medium text-foreground leading-snug">{row.productName}</p>
          <p className="text-[11px] text-muted-foreground font-mono mt-0.5">{row.sku}</p>
        </div>
      ),
    },
    {
      key: 'sku',
      label: 'SKU',
      sortable: true,
      render: (row) => (
        <span className="font-mono text-xs text-muted-foreground whitespace-nowrap">{row.sku}</span>
      ),
    },
    {
      key: 'barcode',
      label: 'Barcode',
      render: (row) => (
        <span className="font-mono text-xs text-muted-foreground">{row.barcode || '—'}</span>
      ),
    },
    {
      key: 'category',
      label: 'Category',
      render: (row) => (
        <span className="text-xs text-foreground">{row.category?.categoryName || 'Uncategorized'}</span>
      ),
    },
    ...(isAdmin
      ? [
        {
          key: 'supplier',
          label: 'Supplier',
          render: (row) => (
            <span className="text-xs text-muted-foreground">
              {row.supplier?.supplierName || '—'}
            </span>
          ),
        },
        {
          key: 'purchasePrice',
          label: 'Cost Price',
          sortable: true,
          numeric: true,
          align: 'right',
          render: (row) => formatCurrency(row.purchasePrice, true),
        },
      ]
      : []),
    {
      key: 'sellingPrice',
      label: 'Selling Price',
      sortable: true,
      numeric: true,
      align: 'right',
      render: (row) => (
        <span className="font-medium">{formatCurrency(row.sellingPrice, true)}</span>
      ),
    },
    {
      key: 'stockQuantity',
      label: 'Stock',
      sortable: true,
      numeric: true,
      align: 'right',
      render: (row) => (
        <span className="font-semibold">
          {row.stockQuantity}{' '}
          <span className="text-xs font-normal text-muted-foreground">{row.unit || 'pcs'}</span>
        </span>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => <StatusIndicator status={resolveStockStatus(row)} />,
    },
    {
      key: 'updatedAt',
      label: 'Updated',
      sortable: true,
      render: (row) => (
        <span className="text-xs text-muted-foreground tabular-nums">
          {formatDate(row.updatedAt)}
        </span>
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      hideable: false,
      render: (row) => {
        const isArchived = row.status === 'archived' || row.isActive === false;
        const menuItems = [
          {
            label: 'View Details',
            icon: Eye,
            onClick: () => setDrawerProductId(row._id),
          },
        ];
        if (isAdmin) {
          menuItems.push({
            label: 'Edit Product',
            icon: Pencil,
            onClick: () => handleOpenEdit(row),
          });
          if (isArchived) {
            menuItems.push({
              label: 'Restore Product',
              icon: RotateCcw,
              onClick: () =>
                setConfirmState({ open: true, mode: 'restore', product: row, forceWithStock: false }),
            });
          } else {
            menuItems.push({
              label: 'Archive Product',
              icon: Archive,
              danger: true,
              onClick: () =>
                setConfirmState({
                  open: true,
                  mode: 'archive',
                  product: row,
                  forceWithStock: Number(row.stockQuantity || 0) > 0,
                }),
            });
          }
        }

        return (
          <div className="flex justify-end" onClick={(e) => e.stopPropagation()}>
            <DropdownMenu
              trigger={
                <button
                  type="button"
                  aria-label={`Actions for ${row.productName}`}
                  className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-surface-hover transition-colors cursor-pointer"
                >
                  <MoreVertical className="h-4 w-4" aria-hidden="true" />
                </button>
              }
              items={menuItems}
            />
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-4 max-w-[1440px] mx-auto">
      {/* Contextual Header + Inline Inventory Overview */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">Products</h1>
          {loading && !summary ? (
            <Skeleton className="h-4 w-72 mt-1.5" />
          ) : summary ? (
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground tabular-nums">
              <span>
                <strong className="text-foreground font-semibold">{summary.activeCount}</strong> Active SKUs
              </span>
              <span aria-hidden="true">·</span>
              <span>
                <strong className="text-[var(--iq-success)] font-semibold">{summary.inStockCount}</strong> In Stock
              </span>
              <span aria-hidden="true">·</span>
              <span>
                <strong className="text-[var(--iq-warning)] font-semibold">{summary.lowStockCount}</strong> Low
              </span>
              <span aria-hidden="true">·</span>
              <span>
                <strong className="text-[var(--iq-destructive)] font-semibold">{summary.outOfStockCount}</strong> Out
              </span>
              {isAdmin && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    Inventory Cost:{' '}
                    <strong className="text-foreground font-semibold">
                      {formatCurrency(summary.inventoryCostValue, false)}
                    </strong>
                  </span>
                </>
              )}
            </div>
          ) : null}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {canExportProducts && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => handleExportCsv(false)}
              isLoading={exportLoading}
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Export CSV</span>
            </Button>
          )}
          {isAdmin && (
            <Button type="button" size="sm" onClick={handleOpenCreate}>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>New Product</span>
            </Button>
          )}
        </div>
      </div>

      {/* Unified Inventory Workspace Container */}
      <section
        aria-label="Products workspace"
        className="rounded-[8px] border border-border bg-surface overflow-hidden"
      >
        {/* Status View Tabs */}
        <div
          role="tablist"
          aria-label="Product status filter"
          className="flex items-center gap-1 overflow-x-auto px-4 border-b border-border bg-muted/20"
        >
          {STATUS_TABS.filter((tab) => isAdmin || tab.key !== 'archived').map((tab) => {
            const active = status === tab.key;
            const count = summary ? summary[tab.countKey] : undefined;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => updateParams({ status: tab.key }, true)}
                className={`relative inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap border-b-2 -mb-px ${
                  active
                    ? 'border-primary text-primary font-semibold'
                    : 'border-transparent text-muted-foreground hover:text-foreground'
                }`}
              >
                <span>{tab.label}</span>
                {count !== undefined && (
                  <span
                    className={`px-1.5 py-0.5 rounded-[4px] text-[10.5px] tabular-nums ${
                      active ? 'bg-accent text-accent-foreground' : 'bg-muted text-muted-foreground'
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Unified Toolbar */}
        <TableToolbar
          searchValue={searchInput}
          onSearchChange={setSearchInput}
          searchPlaceholder="Search name, SKU or barcode"
          filters={
            <>
              <div className="w-44">
                <SearchableSelect
                  value={category}
                  selectedOption={selectedCategoryObj}
                  fetchOptions={fetchCategoryOptions}
                  allowAll
                  allLabel="All Categories"
                  placeholder="Category"
                  onChange={(val, opt) => {
                    setSelectedCategoryObj(opt);
                    updateParams({ category: val }, true);
                  }}
                />
              </div>
              {isAdmin && (
                <div className="w-44">
                  <SearchableSelect
                    value={supplier}
                    selectedOption={selectedSupplierObj}
                    fetchOptions={fetchSupplierOptions}
                    allowAll
                    allLabel="All Suppliers"
                    placeholder="Supplier"
                    onChange={(val, opt) => {
                      setSelectedSupplierObj(opt);
                      updateParams({ supplier: val }, true);
                    }}
                  />
                </div>
              )}
              <FilterPopover
                label="More Filters"
                activeCount={advancedFilterCount}
                onReset={() =>
                  updateParams({ unit: 'all', minPrice: '', maxPrice: '', minStock: '', maxStock: '' }, true)
                }
              >
                <Select
                  label="Unit"
                  value={unit}
                  onChange={(e) => updateParams({ unit: e.target.value }, true)}
                  options={UNIT_FILTER_OPTIONS}
                />
                <div className="grid grid-cols-2 gap-2">
                  <NumberInput
                    label="Min Price"
                    placeholder="0"
                    value={minPrice}
                    onChange={(e) => updateParams({ minPrice: e.target.value }, true)}
                  />
                  <NumberInput
                    label="Max Price"
                    placeholder="Any"
                    value={maxPrice}
                    onChange={(e) => updateParams({ maxPrice: e.target.value }, true)}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <NumberInput
                    label="Min Stock"
                    placeholder="0"
                    value={minStock}
                    onChange={(e) => updateParams({ minStock: e.target.value }, true)}
                  />
                  <NumberInput
                    label="Max Stock"
                    placeholder="Any"
                    value={maxStock}
                    onChange={(e) => updateParams({ maxStock: e.target.value }, true)}
                  />
                </div>
              </FilterPopover>
            </>
          }
        />

        {/* Integrated DataTable */}
        <DataTable
          framed={false}
          enableDensityToggle
          ariaLabel="Products catalog table"
          columns={columns}
          data={products}
          loading={loading}
          isRefreshing={isRefreshing}
          error={error}
          onRetry={fetchProducts}
          sortBy={sortBy}
          sortOrder={sortOrder}
          onSortChange={handleSortChange}
          pagination={pagination}
          onPageChange={(nextPage) => updateParams({ page: nextPage }, false)}
          onPageSizeChange={(nextLimit) => updateParams({ limit: nextLimit, page: 1 }, false)}
          selectable={isAdmin}
          selectedIds={selectedIds}
          onSelectionChange={setSelectedIds}
          enableColumnVisibility
          hiddenColumns={hiddenColumns}
          onHiddenColumnsChange={setHiddenColumns}
          onRowClick={(row) => setDrawerProductId(row._id)}
          mobileRenderRow={(row) => {
            const stockStatus = resolveStockStatus(row);
            return (
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium text-sm text-foreground truncate">{row.productName}</p>
                  <p className="text-xs font-mono text-muted-foreground mt-0.5">
                    {row.sku} · {row.category?.categoryName || 'Uncategorized'}
                  </p>
                  <div className="mt-1.5 flex items-center gap-2">
                    <StatusIndicator status={stockStatus} />
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {row.stockQuantity} {row.unit || 'pcs'}
                    </span>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-sm font-semibold tabular-nums text-foreground">
                    {formatCurrency(row.sellingPrice)}
                  </p>
                </div>
              </div>
            );
          }}
          emptyTitle="No matching products"
          emptyDescription="No products match the active status tab or filters."
          emptyAction={
            <Button type="button" variant="outline" size="sm" onClick={handleResetAll}>
              Reset filters
            </Button>
          }
          bulkToolbar={
            isAdmin && selectedIds.length > 0 ? (
              <div className="flex flex-wrap items-center gap-2 rounded-[5px] border border-primary/30 bg-accent/60 px-2.5 py-1 text-xs">
                <span className="font-semibold text-foreground tabular-nums">
                  {selectedIds.length} selected
                </span>
                {status !== 'archived' ? (
                  <Button
                    type="button"
                    size="xs"
                    variant="danger"
                    onClick={() =>
                      setConfirmState({
                        open: true,
                        mode: 'bulk_archive',
                        product: null,
                        forceWithStock: true,
                      })
                    }
                  >
                    Archive Selected
                  </Button>
                ) : (
                  <Button
                    type="button"
                    size="xs"
                    variant="secondary"
                    onClick={() =>
                      setConfirmState({
                        open: true,
                        mode: 'bulk_restore',
                        product: null,
                        forceWithStock: false,
                      })
                    }
                  >
                    Restore Selected
                  </Button>
                )}
                {canExportProducts && (
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    onClick={() => handleExportCsv(true)}
                  >
                    Export Selected
                  </Button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="text-muted-foreground hover:text-foreground underline cursor-pointer ml-1"
                >
                  Clear
                </button>
              </div>
            ) : null
          }
        />
      </section>

      {/* Details Drawer */}
      <ProductDetailsDrawer
        productId={drawerProductId}
        isOpen={Boolean(drawerProductId)}
        onClose={() => setDrawerProductId(null)}
        isAdmin={isAdmin}
        onEdit={(prod) => {
          setDrawerProductId(null);
          handleOpenEdit(prod);
        }}
        onArchive={(prod) =>
          setConfirmState({
            open: true,
            mode: 'archive',
            product: prod,
            forceWithStock: Number(prod.stockQuantity || 0) > 0,
          })
        }
        onRestore={(prod) =>
          setConfirmState({ open: true, mode: 'restore', product: prod, forceWithStock: false })
        }
      />

      {/* Archive / Restore Confirmation */}
      <ConfirmDialog
        isOpen={confirmState.open}
        onClose={() =>
          setConfirmState({ open: false, mode: null, product: null, forceWithStock: false })
        }
        onConfirm={handleConfirmAction}
        isLoading={actionLoading}
        variant={confirmState.mode?.includes('archive') ? 'danger' : 'info'}
        confirmText={confirmState.mode?.includes('archive') ? 'Archive' : 'Restore'}
        title={
          confirmState.mode === 'archive'
            ? `Archive "${confirmState.product?.productName}"?`
            : confirmState.mode === 'restore'
              ? `Restore "${confirmState.product?.productName}"?`
              : confirmState.mode === 'bulk_archive'
                ? `Archive ${selectedIds.length} selected products?`
                : `Restore ${selectedIds.length} selected products?`
        }
        message={
          confirmState.mode?.includes('archive')
            ? 'Archived products are hidden from new POS sales and purchases. Historical sales, purchases, and inventory ledger records remain preserved, and remaining stock is not deleted.'
            : 'Restoring makes the product active and available for transactions again if no SKU or barcode conflicts exist.'
        }
      />
    </div>
  );
}

export default ProductsPage;
