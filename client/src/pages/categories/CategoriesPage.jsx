import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { Plus, MoreVertical, Eye, Pencil, Trash2, ArrowUpRight } from 'lucide-react';
import { TableToolbar } from '@/components/common/TableToolbar';
import { DataTable } from '@/components/common/DataTable';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { CategoryFormModal } from '@/components/categories/CategoryFormModal';
import { CategoryDetailsDrawer } from '@/components/categories/CategoryDetailsDrawer';
import { Button } from '@/components/ui/Button';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { DropdownMenu } from '@/components/ui/Dialog';
import { Skeleton } from '@/components/ui/Skeleton';
import { useDebounce } from '@/hooks/useDebounce';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import categoryService from '@/services/categoryService';
import { formatCurrency, formatDate } from '@/utils/formatters';

export function CategoriesPage() {
  const { isAdmin } = useAuth();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const status = searchParams.get('status') || 'all';
  const urlSearch = searchParams.get('search') || '';
  const sortBy = searchParams.get('sortBy') || 'categoryName';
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

  const [categories, setCategories] = useState([]);
  const [summary, setSummary] = useState(null);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0, limit: 10 });
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const hasLoadedRef = useRef(false);
  const abortRef = useRef(null);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState(null);
  const [formLoading, setFormLoading] = useState(false);
  const [formError, setFormError] = useState('');

  const [drawerCategoryId, setDrawerCategoryId] = useState(null);
  const [deletingCategory, setDeletingCategory] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  const fetchCategories = useCallback(async () => {
    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    if (hasLoadedRef.current) setIsRefreshing(true);
    else setLoading(true);
    setError(null);

    try {
      const params = { page, limit, status, sortBy, sortOrder };
      if (urlSearch.trim()) params.search = urlSearch.trim();

      const res = await categoryService.getCategories(params, controller.signal);
      if (res?.success && res.data) {
        hasLoadedRef.current = true;
        setCategories(res.data.categories || []);
        setSummary(res.data.summary || null);
        setPagination(res.data.pagination || { page, pages: 1, total: 0, limit });
      } else {
        setError(res?.message || 'Failed to load categories');
      }
    } catch (err) {
      if (err?.name === 'CanceledError' || err?.name === 'AbortError' || err?.code === 'ERR_CANCELED') {
        return;
      }
      setError(err?.response?.data?.message || err?.message || 'Error fetching categories');
    } finally {
      if (abortRef.current === controller) {
        setLoading(false);
        setIsRefreshing(false);
      }
    }
  }, [page, limit, status, sortBy, sortOrder, urlSearch]);

  useEffect(() => {
    fetchCategories();
    return () => abortRef.current?.abort();
  }, [fetchCategories]);

  const handleSortChange = (field) => {
    const nextOrder = sortBy === field && sortOrder === 'asc' ? 'desc' : 'asc';
    updateParams({ sortBy: field, sortOrder: nextOrder }, false);
  };

  const handleFormSubmit = async (payload) => {
    setFormLoading(true);
    setFormError('');
    try {
      if (editingCategory?._id) {
        await categoryService.updateCategory(editingCategory._id, payload);
        showToast('success', 'Category updated successfully.');
      } else {
        await categoryService.createCategory(payload);
        showToast('success', 'Category created successfully.');
      }
      setIsFormOpen(false);
      fetchCategories();
    } catch (err) {
      setFormError(err?.response?.data?.message || err?.message || 'Failed to save category.');
    } finally {
      setFormLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!deletingCategory) return;
    setDeleteLoading(true);
    try {
      await categoryService.deleteCategory(deletingCategory._id);
      showToast('success', `'${deletingCategory.categoryName}' deleted.`);
      setDeletingCategory(null);
      fetchCategories();
    } catch (err) {
      showToast(
        'error',
        err?.response?.data?.message || 'Cannot delete category with assigned products.'
      );
      setDeletingCategory(null);
    } finally {
      setDeleteLoading(false);
    }
  };

  const columns = [
    {
      key: 'categoryName',
      label: 'Category',
      sortable: true,
      hideable: false,
      render: (row) => (
        <div className="min-w-[180px]">
          <p className="font-medium text-foreground">{row.categoryName}</p>
          {row.description && (
            <p className="text-xs text-muted-foreground truncate max-w-xs mt-0.5">
              {row.description}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'activeProductCount',
      label: 'Active SKUs',
      sortable: true,
      numeric: true,
      align: 'right',
      render: (row) => (
        <Link
          to={`/products?category=${row._id}`}
          onClick={(e) => e.stopPropagation()}
          className="inline-flex items-center gap-1 font-semibold text-primary hover:underline tabular-nums"
        >
          <span>{row.activeProductCount ?? row.productCount ?? 0}</span>
          <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
        </Link>
      ),
    },
    {
      key: 'stockAlerts',
      label: 'Low / Out Stock',
      numeric: true,
      align: 'right',
      render: (row) => (
        <span className="text-xs tabular-nums text-muted-foreground">
          <span className="text-[var(--iq-warning)] font-medium">{row.lowStockCount ?? 0}</span>
          {' / '}
          <span className="text-destructive font-medium">{row.outOfStockCount ?? 0}</span>
        </span>
      ),
    },
    ...(isAdmin
      ? [
          {
            key: 'inventoryCostValue',
            label: 'Cost Valuation',
            numeric: true,
            align: 'right',
            render: (row) => formatCurrency(row.inventoryCostValue ?? 0, false),
          },
        ]
      : []),
    {
      key: 'isActive',
      label: 'Status',
      render: (row) => <StatusBadge status={row.isActive ? 'active' : 'inactive'} />,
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
        const menuItems = [
          {
            label: 'View Details',
            icon: Eye,
            onClick: () => setDrawerCategoryId(row._id),
          },
        ];
        if (isAdmin) {
          menuItems.push(
            {
              label: 'Edit Category',
              icon: Pencil,
              onClick: () => {
                setEditingCategory(row);
                setFormError('');
                setIsFormOpen(true);
              },
            },
            {
              label: 'Delete Category',
              icon: Trash2,
              danger: true,
              onClick: () => setDeletingCategory(row),
            }
          );
        }
        return (
          <div className="flex justify-end" onClick={(e) => e.stopPropagation()}>
            <DropdownMenu
              trigger={
                <button
                  type="button"
                  aria-label={`Actions for ${row.categoryName}`}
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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">Categories</h1>
          {loading && !summary ? (
            <Skeleton className="h-4 w-64 mt-1.5" />
          ) : summary ? (
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground tabular-nums">
              <span>
                <strong className="text-foreground font-semibold">
                  {summary.activeCategories} / {summary.totalCategories}
                </strong>{' '}
                Active Categories
              </span>
              <span aria-hidden="true">·</span>
              <span>
                <strong className="text-foreground font-semibold">{summary.totalProducts}</strong> SKUs
              </span>
              <span aria-hidden="true">·</span>
              <span>
                <strong className="text-[var(--iq-warning)] font-semibold">
                  {summary.lowStockProducts}
                </strong>{' '}
                Low /{' '}
                <strong className="text-[var(--iq-destructive)] font-semibold">
                  {summary.outOfStockProducts}
                </strong>{' '}
                Out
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

        {isAdmin && (
          <Button
            type="button"
            size="sm"
            onClick={() => {
              setEditingCategory(null);
              setFormError('');
              setIsFormOpen(true);
            }}
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Add Category</span>
          </Button>
        )}
      </div>

      <section
        aria-label="Categories directory"
        className="rounded-[8px] border border-border bg-surface overflow-hidden"
      >
        <TableToolbar
          searchValue={searchInput}
          onSearchChange={setSearchInput}
          searchPlaceholder="Search categories by name or description..."
          actions={
            <SegmentedControl
              size="sm"
              ariaLabel="Category status filter"
              value={status}
              onChange={(val) => updateParams({ status: val }, true)}
              options={[
                { value: 'all', label: 'All' },
                { value: 'active', label: 'Active' },
                { value: 'inactive', label: 'Inactive' },
              ]}
            />
          }
        />

        <DataTable
          framed={false}
          ariaLabel="Categories table"
          columns={columns}
          data={categories}
          loading={loading}
          isRefreshing={isRefreshing}
          error={error}
          onRetry={fetchCategories}
          sortBy={sortBy}
          sortOrder={sortOrder}
          onSortChange={handleSortChange}
          pagination={pagination}
          onPageChange={(p) => updateParams({ page: p }, false)}
          onPageSizeChange={(nextLimit) => updateParams({ limit: nextLimit, page: 1 }, false)}
          onRowClick={(row) => setDrawerCategoryId(row._id)}
          emptyTitle="No categories found"
          emptyDescription="Create a category or adjust your search filter."
        />
      </section>

      <CategoryDetailsDrawer
        categoryId={drawerCategoryId}
        isOpen={Boolean(drawerCategoryId)}
        onClose={() => setDrawerCategoryId(null)}
        isAdmin={isAdmin}
        onEdit={(cat) => {
          setDrawerCategoryId(null);
          setEditingCategory(cat);
          setFormError('');
          setIsFormOpen(true);
        }}
      />

      {isAdmin && (
        <>
          <CategoryFormModal
            isOpen={isFormOpen}
            onClose={() => setIsFormOpen(false)}
            onSubmit={handleFormSubmit}
            initialData={editingCategory}
            loading={formLoading}
            serverError={formError}
          />

          <ConfirmDialog
            isOpen={Boolean(deletingCategory)}
            onClose={() => setDeletingCategory(null)}
            onConfirm={handleDelete}
            isLoading={deleteLoading}
            variant="danger"
            confirmText="Delete Category"
            title={`Delete "${deletingCategory?.categoryName}"?`}
            message={
              (deletingCategory?.productCount || 0) > 0
                ? `This category currently has ${deletingCategory.productCount} assigned product(s). Deletion is blocked until those products are reassigned to another category.`
                : 'This permanently removes the unused category.'
            }
          />
        </>
      )}
    </div>
  );
}

export default CategoriesPage;
