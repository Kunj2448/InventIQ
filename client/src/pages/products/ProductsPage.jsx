import React, { useState, useEffect, useCallback } from 'react';
import { Package, Plus, CheckCircle2, AlertCircle } from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { PageContainer } from '@/components/common/PageContainer';
import { SkeletonTable } from '@/components/ui/Skeleton';
import { ErrorCard } from '@/components/common/ErrorCard';
import { EmptyState } from '@/components/common/EmptyState';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { Pagination } from '@/components/common/Pagination';
import { ProductFilterBar } from '@/components/products/ProductFilterBar';
import { ProductTable } from '@/components/products/ProductTable';
import { ProductFormModal } from '@/components/products/ProductFormModal';
import { ProductDetailsModal } from '@/components/products/ProductDetailsModal';
import { Button } from '@/components/ui/Button';

import productService from '@/services/productService';
import categoryService from '@/services/categoryService';
import supplierService from '@/services/supplierService';
import { useAuth } from '@/context/AuthContext';

export function ProductsPage() {
  const { isAdmin } = useAuth();
  // Data States
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0, limit: 10 });

  // Filter & Search States
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortOrder, setSortOrder] = useState('desc');
  const [page, setPage] = useState(1);

  // Status & Loading States
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState(null);

  // Toast Notification State
  const [toast, setToast] = useState(null);

  // Modal States
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);

  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [viewingProduct, setViewingProduct] = useState(null);

  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [deletingProduct, setDeletingProduct] = useState(null);

  const showToast = (type, message) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4000);
  };

  const loadDependencies = useCallback(async () => {
    try {
      const catPromise = categoryService.getCategories({ limit: 100 });
      const supPromise = isAdmin
        ? supplierService.getSuppliers({ limit: 100 })
        : Promise.resolve({ success: true, data: { suppliers: [] } });

      const [catRes, supRes] = await Promise.all([catPromise, supPromise]);
      if (catRes.success && catRes.data?.categories) {
        setCategories(catRes.data.categories);
      }
      if (supRes.success && supRes.data?.suppliers) {
        setSuppliers(supRes.data.suppliers);
      }
    } catch (err) {
      console.error('Failed to load category/supplier dependencies:', err);
    }
  }, [isAdmin]);

  const fetchProducts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = {
        page,
        limit: 10,
        search: search.trim(),
        category: categoryFilter,
        status: statusFilter,
        sortBy,
        sortOrder,
      };

      const res = await productService.getProducts(params);
      if (res.success && res.data) {
        setProducts(res.data.products || []);
        setPagination(res.data.pagination || { page: 1, pages: 1, total: 0, limit: 10 });
      } else {
        throw new Error(res.message || 'Failed to load products');
      }
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Error fetching products';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [page, search, categoryFilter, statusFilter, sortBy, sortOrder]);

  useEffect(() => {
    loadDependencies();
  }, [loadDependencies]);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  const handleOpenCreateModal = () => {
    setEditingProduct(null);
    setIsFormOpen(true);
  };

  const handleOpenEditModal = (product) => {
    setEditingProduct(product);
    setIsFormOpen(true);
  };

  const handleOpenDetailsModal = (product) => {
    setViewingProduct(product);
    setIsDetailsOpen(true);
  };

  const handleOpenDeleteModal = (product) => {
    setDeletingProduct(product);
    setIsDeleteOpen(true);
  };

  const handleFormSubmit = async (formData) => {
    setActionLoading(true);
    try {
      let res;
      if (editingProduct) {
        res = await productService.updateProduct(editingProduct._id, formData);
        showToast('success', `Product '${formData.productName}' updated successfully!`);
      } else {
        res = await productService.createProduct(formData);
        showToast('success', `Product '${formData.productName}' created successfully!`);
      }

      if (res.success) {
        setIsFormOpen(false);
        setEditingProduct(null);
        fetchProducts();
      } else {
        throw new Error(res.message || 'Failed to save product');
      }
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'An error occurred while saving product';
      showToast('error', msg);
    } finally {
      setActionLoading(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingProduct) return;
    setActionLoading(true);
    try {
      const res = await productService.deleteProduct(deletingProduct._id);
      if (res.success) {
        showToast('success', `Product '${deletingProduct.productName}' deleted successfully.`);
        setIsDeleteOpen(false);
        setDeletingProduct(null);
        fetchProducts();
      } else {
        throw new Error(res.message || 'Failed to delete product');
      }
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Error deleting product';
      showToast('error', msg);
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <PageContainer>
      {/* Toast Notification Banner */}
      {toast && (
        <div
          className={`p-3.5 rounded-lg border flex items-center justify-between transition-all text-xs font-semibold shadow-xs ${
            toast.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-rose-50 text-rose-800 border-rose-200'
          }`}
        >
          <div className="flex items-center space-x-2">
            {toast.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />
            )}
            <span>{toast.message}</span>
          </div>
          <button onClick={() => setToast(null)} className="text-slate-400 hover:text-slate-600 ml-4 cursor-pointer">
            ✕
          </button>
        </div>
      )}

      {/* Page Header */}
      <PageHeader
        title="Product Catalog Management"
        description="View, search, filter, and manage your inventory products and stock thresholds."
        action={
          isAdmin ? (
            <Button variant="primary" onClick={handleOpenCreateModal}>
              <Plus className="h-4 w-4" />
              <span>Add Product</span>
            </Button>
          ) : null
        }
      />

      {/* Filter & Search Bar */}
      <ProductFilterBar
        search={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(1);
        }}
        category={categoryFilter}
        onCategoryChange={(val) => {
          setCategoryFilter(val);
          setPage(1);
        }}
        status={statusFilter}
        onStatusChange={(val) => {
          setStatusFilter(val);
          setPage(1);
        }}
        sortBy={sortBy}
        onSortByChange={(val) => setSortBy(val)}
        sortOrder={sortOrder}
        onSortOrderChange={(val) => setSortOrder(val)}
        categories={categories}
      />

      {/* Main Content Area */}
      {loading ? (
        <SkeletonTable rows={6} columns={8} />
      ) : error ? (
        <ErrorCard title="Unable to load products" message={error} onRetry={fetchProducts} />
      ) : products.length === 0 ? (
        <EmptyState
          icon={Package}
          title="No Products Found"
          description={
            search || categoryFilter !== 'all' || statusFilter !== 'all'
              ? 'No products match your current search query or filter criteria. Try resetting filters.'
              : 'Your stock catalog is empty. Click "Add Product" to create your first inventory item.'
          }
          actionLabel={search || categoryFilter !== 'all' || statusFilter !== 'all' ? 'Reset Filters' : 'Add Product'}
          onAction={() => {
            if (search || categoryFilter !== 'all' || statusFilter !== 'all') {
              setSearch('');
              setCategoryFilter('all');
              setStatusFilter('all');
              setPage(1);
            } else {
              handleOpenCreateModal();
            }
          }}
        />
      ) : (
        <>
          {/* Product Data Table */}
          <ProductTable
            products={products}
            isAdmin={isAdmin}
            onViewDetails={handleOpenDetailsModal}
            onEdit={handleOpenEditModal}
            onDelete={handleOpenDeleteModal}
          />

          {/* Pagination Controls */}
          <Pagination pagination={pagination} onPageChange={(newPage) => setPage(newPage)} />
        </>
      )}

      {/* Form Modal (Create / Edit) */}
      <ProductFormModal
        isOpen={isFormOpen}
        onClose={() => {
          setIsFormOpen(false);
          setEditingProduct(null);
        }}
        onSubmit={handleFormSubmit}
        initialData={editingProduct}
        categories={categories}
        suppliers={suppliers}
        isLoading={actionLoading}
      />

      {/* Read-only Details Modal */}
      <ProductDetailsModal
        isOpen={isDetailsOpen}
        onClose={() => {
          setIsDetailsOpen(false);
          setViewingProduct(null);
        }}
        product={viewingProduct}
        onEdit={handleOpenEditModal}
      />

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        isOpen={isDeleteOpen}
        onClose={() => {
          setIsDeleteOpen(false);
          setDeletingProduct(null);
        }}
        onConfirm={handleConfirmDelete}
        title="Delete Product?"
        message={`Are you sure you want to delete '${deletingProduct?.productName}' (SKU: ${deletingProduct?.sku})? This action cannot be undone.`}
        confirmText="Delete Product"
        cancelText="Cancel"
        variant="danger"
        isLoading={actionLoading}
      />
    </PageContainer>
  );
}
