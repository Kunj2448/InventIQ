import React, { useState, useEffect, useCallback } from 'react';
import { Truck, Plus, CheckCircle2, AlertCircle } from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { PageContainer } from '@/components/common/PageContainer';
import { SkeletonTable } from '@/components/ui/Skeleton';
import { ErrorCard } from '@/components/common/ErrorCard';
import { EmptyState } from '@/components/common/EmptyState';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { Pagination } from '@/components/common/Pagination';
import { SupplierFilterBar } from '@/components/suppliers/SupplierFilterBar';
import { SupplierTable } from '@/components/suppliers/SupplierTable';
import { SupplierFormModal } from '@/components/suppliers/SupplierFormModal';
import { SupplierDetailsModal } from '@/components/suppliers/SupplierDetailsModal';
import { Button } from '@/components/ui/Button';

import supplierService from '@/services/supplierService';

export function SuppliersPage() {
  // Data States
  const [suppliers, setSuppliers] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0, limit: 10 });

  // Filter & Search States
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState('supplierName');
  const [sortOrder, setSortOrder] = useState('asc');
  const [page, setPage] = useState(1);

  // Status & Loading States
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState(null);

  // Toast Notification State
  const [toast, setToast] = useState(null);

  // Modal States
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState(null);

  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [viewingSupplier, setViewingSupplier] = useState(null);

  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [deletingSupplier, setDeletingSupplier] = useState(null);

  const showToast = (type, message) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4000);
  };

  // Fetch Suppliers from Backend API
  const fetchSuppliers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = {
        page,
        limit: 10,
        search: search.trim(),
        status: statusFilter,
        sortBy,
        sortOrder,
      };

      const res = await supplierService.getSuppliers(params);
      if (res.success && res.data) {
        setSuppliers(res.data.suppliers || []);
        setPagination(res.data.pagination || { page: 1, pages: 1, total: 0, limit: 10 });
      } else {
        throw new Error(res.message || 'Failed to load suppliers');
      }
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Error fetching suppliers';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter, sortBy, sortOrder]);

  useEffect(() => {
    fetchSuppliers();
  }, [fetchSuppliers]);

  // Open Form Modal for Create
  const handleOpenCreateModal = () => {
    setEditingSupplier(null);
    setIsFormOpen(true);
  };

  // Open Form Modal for Edit
  const handleOpenEditModal = (supplier) => {
    setEditingSupplier(supplier);
    setIsFormOpen(true);
  };

  // Open View Details Modal
  const handleOpenDetailsModal = async (supplier) => {
    try {
      const res = await supplierService.getSupplierById(supplier._id);
      if (res.success && res.data?.supplier) {
        setViewingSupplier(res.data.supplier);
      } else {
        setViewingSupplier(supplier);
      }
    } catch {
      setViewingSupplier(supplier);
    }
    setIsDetailsOpen(true);
  };

  // Open Delete Confirmation Dialog
  const handleOpenDeleteModal = (supplier) => {
    setDeletingSupplier(supplier);
    setIsDeleteOpen(true);
  };

  // Submit Handler for Create & Update
  const handleFormSubmit = async (formData) => {
    setActionLoading(true);
    try {
      let res;
      if (editingSupplier) {
        res = await supplierService.updateSupplier(editingSupplier._id, formData);
        showToast('success', `Supplier '${formData.supplierName}' updated successfully!`);
      } else {
        res = await supplierService.createSupplier(formData);
        showToast('success', `Supplier '${formData.supplierName}' created successfully!`);
      }

      if (res.success) {
        setIsFormOpen(false);
        setEditingSupplier(null);
        fetchSuppliers();
      } else {
        throw new Error(res.message || 'Failed to save supplier');
      }
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'An error occurred while saving supplier';
      showToast('error', msg);
    } finally {
      setActionLoading(false);
    }
  };

  // Confirm Delete Handler with Business Rule Protection Check
  const handleConfirmDelete = async () => {
    if (!deletingSupplier) return;
    setActionLoading(true);
    try {
      const res = await supplierService.deleteSupplier(deletingSupplier._id);
      if (res.success) {
        showToast('success', `Supplier '${deletingSupplier.supplierName}' deleted successfully.`);
        setIsDeleteOpen(false);
        setDeletingSupplier(null);
        fetchSuppliers();
      } else {
        throw new Error(res.message || 'Failed to delete supplier');
      }
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Error deleting supplier';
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
        title="Supplier Directory"
        description="Maintain vendor contact info, address details, GST numbers, products supplied, and purchase history."
        action={
          <Button variant="primary" onClick={handleOpenCreateModal}>
            <Plus className="h-4 w-4" />
            <span>Add Supplier</span>
          </Button>
        }
      />

      {/* Filter & Search Bar */}
      <SupplierFilterBar
        search={search}
        onSearchChange={(val) => {
          setSearch(val);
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
      />

      {/* Main Content Area */}
      {loading ? (
        <SkeletonTable rows={5} columns={7} />
      ) : error ? (
        <ErrorCard title="Unable to load suppliers" message={error} onRetry={fetchSuppliers} />
      ) : suppliers.length === 0 ? (
        <EmptyState
          icon={Truck}
          title="No Suppliers Found"
          description={
            search || statusFilter !== 'all'
              ? 'No suppliers match your search query or status filter criteria.'
              : 'Your vendor directory is empty. Click "Add Supplier" to register your first supplier.'
          }
          actionLabel={search || statusFilter !== 'all' ? 'Reset Filters' : 'Add Supplier'}
          onAction={() => {
            if (search || statusFilter !== 'all') {
              setSearch('');
              setStatusFilter('all');
              setPage(1);
            } else {
              handleOpenCreateModal();
            }
          }}
        />
      ) : (
        <>
          {/* Supplier Data Table */}
          <SupplierTable
            suppliers={suppliers}
            onViewDetails={handleOpenDetailsModal}
            onEdit={handleOpenEditModal}
            onDelete={handleOpenDeleteModal}
          />

          {/* Pagination Controls */}
          <Pagination pagination={pagination} onPageChange={(newPage) => setPage(newPage)} />
        </>
      )}

      {/* Form Modal (Create / Edit) */}
      <SupplierFormModal
        isOpen={isFormOpen}
        onClose={() => {
          setIsFormOpen(false);
          setEditingSupplier(null);
        }}
        onSubmit={handleFormSubmit}
        initialData={editingSupplier}
        isLoading={actionLoading}
      />

      {/* Read-only Details Modal */}
      <SupplierDetailsModal
        isOpen={isDetailsOpen}
        onClose={() => {
          setIsDetailsOpen(false);
          setViewingSupplier(null);
        }}
        supplier={viewingSupplier}
        onEdit={handleOpenEditModal}
      />

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        isOpen={isDeleteOpen}
        onClose={() => {
          setIsDeleteOpen(false);
          setDeletingSupplier(null);
        }}
        onConfirm={handleConfirmDelete}
        title="Delete Supplier?"
        message={`Are you sure you want to delete '${deletingSupplier?.supplierName}'? Deletion will be blocked if products or purchase records are associated with this vendor.`}
        confirmText="Delete Supplier"
        cancelText="Cancel"
        variant="danger"
        isLoading={actionLoading}
      />
    </PageContainer>
  );
}
