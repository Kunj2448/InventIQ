import React, { useState, useEffect, useCallback } from 'react';
import { Layers, Plus, CheckCircle2, AlertCircle } from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { PageContainer } from '@/components/common/PageContainer';
import { SkeletonTable } from '@/components/ui/Skeleton';
import { ErrorCard } from '@/components/common/ErrorCard';
import { EmptyState } from '@/components/common/EmptyState';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { Pagination } from '@/components/common/Pagination';
import { CategoryFilterBar } from '@/components/categories/CategoryFilterBar';
import { CategoryTable } from '@/components/categories/CategoryTable';
import { CategoryFormModal } from '@/components/categories/CategoryFormModal';
import { Button } from '@/components/ui/Button';

import categoryService from '@/services/categoryService';

export function CategoriesPage() {
  // Data States
  const [categories, setCategories] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0, limit: 10 });

  // Filter & Search States
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState('categoryName');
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
  const [editingCategory, setEditingCategory] = useState(null);

  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [deletingCategory, setDeletingCategory] = useState(null);

  const showToast = (type, message) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4000);
  };

  // Fetch Categories from Backend API
  const fetchCategories = useCallback(async () => {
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

      const res = await categoryService.getCategories(params);
      if (res.success && res.data) {
        setCategories(res.data.categories || []);
        setPagination(res.data.pagination || { page: 1, pages: 1, total: 0, limit: 10 });
      } else {
        throw new Error(res.message || 'Failed to load categories');
      }
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Error fetching categories';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter, sortBy, sortOrder]);

  useEffect(() => {
    fetchCategories();
  }, [fetchCategories]);

  // Open Form Modal for Create
  const handleOpenCreateModal = () => {
    setEditingCategory(null);
    setIsFormOpen(true);
  };

  // Open Form Modal for Edit
  const handleOpenEditModal = (category) => {
    setEditingCategory(category);
    setIsFormOpen(true);
  };

  // Open Delete Confirmation Dialog
  const handleOpenDeleteModal = (category) => {
    setDeletingCategory(category);
    setIsDeleteOpen(true);
  };

  // Submit Handler for Create & Update
  const handleFormSubmit = async (formData) => {
    setActionLoading(true);
    try {
      let res;
      if (editingCategory) {
        res = await categoryService.updateCategory(editingCategory._id, formData);
        showToast('success', `Category '${formData.categoryName}' updated successfully!`);
      } else {
        res = await categoryService.createCategory(formData);
        showToast('success', `Category '${formData.categoryName}' created successfully!`);
      }

      if (res.success) {
        setIsFormOpen(false);
        setEditingCategory(null);
        fetchCategories();
      } else {
        throw new Error(res.message || 'Failed to save category');
      }
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'An error occurred while saving category';
      showToast('error', msg);
    } finally {
      setActionLoading(false);
    }
  };

  // Confirm Delete Handler with Business Rule Protection Check
  const handleConfirmDelete = async () => {
    if (!deletingCategory) return;
    setActionLoading(true);
    try {
      const res = await categoryService.deleteCategory(deletingCategory._id);
      if (res.success) {
        showToast('success', `Category '${deletingCategory.categoryName}' deleted successfully.`);
        setIsDeleteOpen(false);
        setDeletingCategory(null);
        fetchCategories();
      } else {
        throw new Error(res.message || 'Failed to delete category');
      }
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Error deleting category';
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
        title="Category Management"
        description="Organize items into logical classifications to simplify catalog search, point-of-sale, and reports."
        action={
          <Button variant="primary" onClick={handleOpenCreateModal}>
            <Plus className="h-4 w-4" />
            <span>Create Category</span>
          </Button>
        }
      />

      {/* Filter & Search Bar */}
      <CategoryFilterBar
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
        <SkeletonTable rows={5} columns={6} />
      ) : error ? (
        <ErrorCard title="Unable to load categories" message={error} onRetry={fetchCategories} />
      ) : categories.length === 0 ? (
        <EmptyState
          icon={Layers}
          title="No Categories Found"
          description={
            search || statusFilter !== 'all'
              ? 'No categories match your search query or status filter.'
              : 'No product categories exist yet. Click "Create Category" to define your first classification.'
          }
          actionLabel={search || statusFilter !== 'all' ? 'Reset Filters' : 'Create Category'}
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
          {/* Category Data Table */}
          <CategoryTable
            categories={categories}
            onEdit={handleOpenEditModal}
            onDelete={handleOpenDeleteModal}
          />

          {/* Pagination Controls */}
          <Pagination pagination={pagination} onPageChange={(newPage) => setPage(newPage)} />
        </>
      )}

      {/* Form Modal (Create / Edit) */}
      <CategoryFormModal
        isOpen={isFormOpen}
        onClose={() => {
          setIsFormOpen(false);
          setEditingCategory(null);
        }}
        onSubmit={handleFormSubmit}
        initialData={editingCategory}
        isLoading={actionLoading}
      />

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        isOpen={isDeleteOpen}
        onClose={() => {
          setIsDeleteOpen(false);
          setDeletingCategory(null);
        }}
        onConfirm={handleConfirmDelete}
        title="Delete Category?"
        message={`Are you sure you want to delete '${deletingCategory?.categoryName}'? Deletion will be prevented if products are currently assigned to this category.`}
        confirmText="Delete Category"
        cancelText="Cancel"
        variant="danger"
        isLoading={actionLoading}
      />
    </PageContainer>
  );
}
