import React, { useState, useEffect, useCallback } from 'react';
import { ShoppingCart, Plus, CheckCircle2, AlertCircle } from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { PageContainer } from '@/components/common/PageContainer';
import { SkeletonTable } from '@/components/ui/Skeleton';
import { ErrorCard } from '@/components/common/ErrorCard';
import { EmptyState } from '@/components/common/EmptyState';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { Pagination } from '@/components/common/Pagination';
import { PurchaseFilterBar } from '@/components/purchases/PurchaseFilterBar';
import { PurchaseTable } from '@/components/purchases/PurchaseTable';
import { PurchaseFormModal } from '@/components/purchases/PurchaseFormModal';
import { PurchaseDetailsModal } from '@/components/purchases/PurchaseDetailsModal';
import { Button } from '@/components/ui/Button';

import purchaseService from '@/services/purchaseService';
import supplierService from '@/services/supplierService';
import productService from '@/services/productService';

export function PurchasesPage() {
  // Data States
  const [purchases, setPurchases] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [products, setProducts] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0, limit: 10 });

  // Filter & Search States
  const [search, setSearch] = useState('');
  const [supplierFilter, setSupplierFilter] = useState('all');
  const [paymentStatusFilter, setPaymentStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState('purchaseDate');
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
  const [editingPurchase, setEditingPurchase] = useState(null);

  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [viewingPurchase, setViewingPurchase] = useState(null);

  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [deletingPurchase, setDeletingPurchase] = useState(null);

  const showToast = (type, message) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4500);
  };

  // Load Dependencies (Suppliers & Products) for Purchase Form
  const loadDependencies = useCallback(async () => {
    try {
      const [supRes, prodRes] = await Promise.all([
        supplierService.getSuppliers({ limit: 100 }),
        productService.getProducts({ limit: 100 }),
      ]);

      if (supRes.success && supRes.data?.suppliers) {
        setSuppliers(supRes.data.suppliers);
      }
      if (prodRes.success && prodRes.data?.products) {
        setProducts(prodRes.data.products);
      }
    } catch (err) {
      console.error('Failed to load purchase form dependencies:', err);
    }
  }, []);

  // Fetch Purchases from Backend API
  const fetchPurchases = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = {
        page,
        limit: 10,
        search: search.trim(),
        supplier: supplierFilter,
        paymentStatus: paymentStatusFilter,
        sortBy,
        sortOrder,
      };

      const res = await purchaseService.getPurchases(params);
      if (res.success && res.data) {
        setPurchases(res.data.purchases || []);
        setPagination(res.data.pagination || { page: 1, pages: 1, total: 0, limit: 10 });
      } else {
        throw new Error(res.message || 'Failed to load purchase orders');
      }
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Error fetching purchase orders';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [page, search, supplierFilter, paymentStatusFilter, sortBy, sortOrder]);

  useEffect(() => {
    loadDependencies();
  }, [loadDependencies]);

  useEffect(() => {
    fetchPurchases();
  }, [fetchPurchases]);

  // Open Form Modal for Create
  const handleOpenCreateModal = () => {
    setEditingPurchase(null);
    setIsFormOpen(true);
  };

  // Open Form Modal for Edit
  const handleOpenEditModal = (purchase) => {
    setEditingPurchase(purchase);
    setIsFormOpen(true);
  };

  // Open View Details Modal
  const handleOpenDetailsModal = async (purchase) => {
    try {
      const res = await purchaseService.getPurchaseById(purchase._id);
      if (res.success && res.data?.purchase) {
        setViewingPurchase(res.data.purchase);
      } else {
        setViewingPurchase(purchase);
      }
    } catch {
      setViewingPurchase(purchase);
    }
    setIsDetailsOpen(true);
  };

  // Open Delete Confirmation Dialog
  const handleOpenDeleteModal = (purchase) => {
    setDeletingPurchase(purchase);
    setIsDeleteOpen(true);
  };

  // Submit Handler for Create & Update (Automatically updates product stock)
  const handleFormSubmit = async (formData) => {
    setActionLoading(true);
    try {
      let res;
      if (editingPurchase) {
        res = await purchaseService.updatePurchase(editingPurchase._id, formData);
        showToast('success', `Purchase Order '${formData.invoiceNumber}' updated and stock levels adjusted!`);
      } else {
        res = await purchaseService.createPurchase(formData);
        showToast('success', `Purchase Order '${formData.invoiceNumber}' saved! Product stock increased automatically.`);
      }

      if (res.success) {
        setIsFormOpen(false);
        setEditingPurchase(null);
        fetchPurchases();
      } else {
        throw new Error(res.message || 'Failed to save purchase order');
      }
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'An error occurred while saving purchase order';
      showToast('error', msg);
    } finally {
      setActionLoading(false);
    }
  };

  // Confirm Delete Handler (Reverses Product Stock Additions)
  const handleConfirmDelete = async () => {
    if (!deletingPurchase) return;
    setActionLoading(true);
    try {
      const res = await purchaseService.deletePurchase(deletingPurchase._id);
      if (res.success) {
        showToast('success', `Purchase Order '${deletingPurchase.invoiceNumber}' deleted. Stock levels reverted automatically.`);
        setIsDeleteOpen(false);
        setDeletingPurchase(null);
        fetchPurchases();
      } else {
        throw new Error(res.message || 'Failed to delete purchase order');
      }
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Error deleting purchase order';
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
        title="Purchase Orders & Inventory Procurement"
        description="Record incoming stock orders from suppliers. Saving orders will automatically increase inventory stock levels."
        action={
          <Button variant="primary" onClick={handleOpenCreateModal}>
            <Plus className="h-4 w-4" />
            <span>New Purchase Order</span>
          </Button>
        }
      />

      {/* Filter & Search Bar */}
      <PurchaseFilterBar
        search={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(1);
        }}
        supplier={supplierFilter}
        onSupplierChange={(val) => {
          setSupplierFilter(val);
          setPage(1);
        }}
        paymentStatus={paymentStatusFilter}
        onPaymentStatusChange={(val) => {
          setPaymentStatusFilter(val);
          setPage(1);
        }}
        sortBy={sortBy}
        onSortByChange={(val) => setSortBy(val)}
        sortOrder={sortOrder}
        onSortOrderChange={(val) => setSortOrder(val)}
        suppliers={suppliers}
      />

      {/* Main Content Area */}
      {loading ? (
        <SkeletonTable rows={5} columns={8} />
      ) : error ? (
        <ErrorCard title="Unable to load purchase orders" message={error} onRetry={fetchPurchases} />
      ) : purchases.length === 0 ? (
        <EmptyState
          icon={ShoppingCart}
          title="No Purchase Orders Found"
          description={
            search || supplierFilter !== 'all' || paymentStatusFilter !== 'all'
              ? 'No purchase orders match your search query or filter criteria.'
              : 'No purchase orders recorded yet. Click "New Purchase Order" to record stock procurement.'
          }
          actionLabel={search || supplierFilter !== 'all' || paymentStatusFilter !== 'all' ? 'Reset Filters' : 'New Purchase Order'}
          onAction={() => {
            if (search || supplierFilter !== 'all' || paymentStatusFilter !== 'all') {
              setSearch('');
              setSupplierFilter('all');
              setPaymentStatusFilter('all');
              setPage(1);
            } else {
              handleOpenCreateModal();
            }
          }}
        />
      ) : (
        <>
          {/* Purchase Data Table */}
          <PurchaseTable
            purchases={purchases}
            onViewDetails={handleOpenDetailsModal}
            onEdit={handleOpenEditModal}
            onDelete={handleOpenDeleteModal}
          />

          {/* Pagination Controls */}
          <Pagination pagination={pagination} onPageChange={(newPage) => setPage(newPage)} />
        </>
      )}

      {/* Form Modal (Create / Edit) */}
      <PurchaseFormModal
        isOpen={isFormOpen}
        onClose={() => {
          setIsFormOpen(false);
          setEditingPurchase(null);
        }}
        onSubmit={handleFormSubmit}
        initialData={editingPurchase}
        suppliers={suppliers}
        products={products}
        isLoading={actionLoading}
      />

      {/* Read-only Details Modal */}
      <PurchaseDetailsModal
        isOpen={isDetailsOpen}
        onClose={() => {
          setIsDetailsOpen(false);
          setViewingPurchase(null);
        }}
        purchase={viewingPurchase}
        onEdit={handleOpenEditModal}
      />

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        isOpen={isDeleteOpen}
        onClose={() => {
          setIsDeleteOpen(false);
          setDeletingPurchase(null);
        }}
        onConfirm={handleConfirmDelete}
        title="Delete Purchase Order & Revert Stock?"
        message={`Are you sure you want to delete Purchase Order '${deletingPurchase?.invoiceNumber}'? Warning: Deleting this order will automatically REVERSE and SUBTRACT the added product stock quantities from inventory!`}
        confirmText="Delete Order & Revert Stock"
        cancelText="Cancel"
        variant="danger"
        isLoading={actionLoading}
      />
    </PageContainer>
  );
}
