import React, { useState, useEffect, useCallback } from 'react';
import { CreditCard, Plus, CheckCircle2, AlertCircle } from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { PageContainer } from '@/components/common/PageContainer';
import { SkeletonTable } from '@/components/ui/Skeleton';
import { ErrorCard } from '@/components/common/ErrorCard';
import { EmptyState } from '@/components/common/EmptyState';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { Pagination } from '@/components/common/Pagination';
import { SalesFilterBar } from '@/components/sales/SalesFilterBar';
import { SalesTable } from '@/components/sales/SalesTable';
import { SalesFormModal } from '@/components/sales/SalesFormModal';
import { SalesDetailsModal } from '@/components/sales/SalesDetailsModal';
import { Button } from '@/components/ui/Button';

import saleService from '@/services/saleService';
import productService from '@/services/productService';
import { useAuth } from '@/context/AuthContext';

export function SalesPage() {
  const { isAdmin } = useAuth();
  // Data States
  const [sales, setSales] = useState([]);
  const [products, setProducts] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0, limit: 10 });

  // Filter & Search States
  const [search, setSearch] = useState('');
  const [paymentMethodFilter, setPaymentMethodFilter] = useState('all');
  const [paymentStatusFilter, setPaymentStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState('saleDate');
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
  const [editingSale, setEditingSale] = useState(null);

  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [viewingSale, setViewingSale] = useState(null);

  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [deletingSale, setDeletingSale] = useState(null);

  const showToast = (type, message) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4500);
  };

  // Load Catalog Products for POS Form
  const loadProducts = useCallback(async () => {
    try {
      const res = await productService.getProducts({ limit: 100 });
      if (res.success && res.data?.products) {
        setProducts(res.data.products);
      }
    } catch (err) {
      console.error('Failed to load products for POS billing:', err);
    }
  }, []);

  // Fetch Sales from Backend API
  const fetchSales = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = {
        page,
        limit: 10,
        search: search.trim(),
        paymentMethod: paymentMethodFilter,
        paymentStatus: paymentStatusFilter,
        sortBy,
        sortOrder,
      };

      const res = await saleService.getSales(params);
      if (res.success && res.data) {
        setSales(res.data.sales || []);
        setPagination(res.data.pagination || { page: 1, pages: 1, total: 0, limit: 10 });
      } else {
        throw new Error(res.message || 'Failed to load sales transactions');
      }
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Error fetching sales transactions';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [page, search, paymentMethodFilter, paymentStatusFilter, sortBy, sortOrder]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  useEffect(() => {
    fetchSales();
  }, [fetchSales]);

  // Open Form Modal for Create
  const handleOpenCreateModal = () => {
    setEditingSale(null);
    setIsFormOpen(true);
  };

  // Open Form Modal for Edit
  const handleOpenEditModal = (sale) => {
    setEditingSale(sale);
    setIsFormOpen(true);
  };

  // Open View Details Modal
  const handleOpenDetailsModal = async (sale) => {
    try {
      const res = await saleService.getSaleById(sale._id);
      if (res.success && res.data?.sale) {
        setViewingSale(res.data.sale);
      } else {
        setViewingSale(sale);
      }
    } catch {
      setViewingSale(sale);
    }
    setIsDetailsOpen(true);
  };

  // Open Delete Confirmation Dialog
  const handleOpenDeleteModal = (sale) => {
    setDeletingSale(sale);
    setIsDeleteOpen(true);
  };

  // Submit Handler for Create & Update (Checks stock & reduces product stock)
  const handleFormSubmit = async (formData) => {
    setActionLoading(true);
    try {
      let res;
      if (editingSale) {
        res = await saleService.updateSale(editingSale._id, formData);
        showToast('success', `Sales Invoice '${formData.invoiceNumber}' updated and stock levels adjusted!`);
      } else {
        res = await saleService.createSale(formData);
        showToast('success', `Sale Invoice '${formData.invoiceNumber}' completed! Product stock reduced automatically.`);
      }

      if (res.success) {
        setIsFormOpen(false);
        setEditingSale(null);
        fetchSales();
        loadProducts();
      } else {
        throw new Error(res.message || 'Failed to complete sale transaction');
      }
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'An error occurred while saving sale transaction';
      showToast('error', msg);
    } finally {
      setActionLoading(false);
    }
  };

  // Confirm Delete Handler (Restores Product Stock)
  const handleConfirmDelete = async () => {
    if (!deletingSale) return;
    setActionLoading(true);
    try {
      const res = await saleService.deleteSale(deletingSale._id);
      if (res.success) {
        showToast('success', `Sales Invoice '${deletingSale.invoiceNumber}' deleted. Product stock restored automatically.`);
        setIsDeleteOpen(false);
        setDeletingSale(null);
        fetchSales();
        loadProducts();
      } else {
        throw new Error(res.message || 'Failed to delete sale transaction');
      }
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Error deleting sale transaction';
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
        title="Sales Management & Point-of-Sale (POS)"
        description="Record customer sales transactions. Completing sales will automatically verify stock availability and reduce inventory levels."
        action={
          <Button variant="primary" onClick={handleOpenCreateModal}>
            <Plus className="h-4 w-4" />
            <span>New Customer Sale</span>
          </Button>
        }
      />

      {/* Filter & Search Bar */}
      <SalesFilterBar
        search={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(1);
        }}
        paymentMethod={paymentMethodFilter}
        onPaymentMethodChange={(val) => {
          setPaymentMethodFilter(val);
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
      />

      {/* Main Content Area */}
      {loading ? (
        <SkeletonTable rows={5} columns={8} />
      ) : error ? (
        <ErrorCard title="Unable to load sales transactions" message={error} onRetry={fetchSales} />
      ) : sales.length === 0 ? (
        <EmptyState
          icon={CreditCard}
          title="No Sales Transactions Found"
          description={
            search || paymentMethodFilter !== 'all' || paymentStatusFilter !== 'all'
              ? 'No sales invoices match your search query or filter criteria.'
              : 'No customer sales recorded yet. Click "New Customer Sale" to perform your first POS billing.'
          }
          actionLabel={search || paymentMethodFilter !== 'all' || paymentStatusFilter !== 'all' ? 'Reset Filters' : 'New Customer Sale'}
          onAction={() => {
            if (search || paymentMethodFilter !== 'all' || paymentStatusFilter !== 'all') {
              setSearch('');
              setPaymentMethodFilter('all');
              setPaymentStatusFilter('all');
              setPage(1);
            } else {
              handleOpenCreateModal();
            }
          }}
        />
      ) : (
        <>
          {/* Sales Data Table */}
          <SalesTable
            sales={sales}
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
      <SalesFormModal
        isOpen={isFormOpen}
        onClose={() => {
          setIsFormOpen(false);
          setEditingSale(null);
        }}
        onSubmit={handleFormSubmit}
        initialData={editingSale}
        products={products}
        isLoading={actionLoading}
      />

      {/* Read-only Details Modal */}
      <SalesDetailsModal
        isOpen={isDetailsOpen}
        onClose={() => {
          setIsDetailsOpen(false);
          setViewingSale(null);
        }}
        sale={viewingSale}
        onEdit={handleOpenEditModal}
      />

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        isOpen={isDeleteOpen}
        onClose={() => {
          setIsDeleteOpen(false);
          setDeletingSale(null);
        }}
        onConfirm={handleConfirmDelete}
        title="Delete Sales Invoice & Restore Stock?"
        message={`Are you sure you want to delete Sales Invoice '${deletingSale?.invoiceNumber}'? Warning: Deleting this transaction will automatically RESTORE and ADD the sold product stock quantities back to inventory balance!`}
        confirmText="Delete Invoice & Restore Stock"
        cancelText="Cancel"
        variant="danger"
        isLoading={actionLoading}
      />
    </PageContainer>
  );
}
