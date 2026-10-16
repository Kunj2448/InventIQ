import React, { useState, useEffect, useCallback } from 'react';
import { UserCheck, Plus, CheckCircle2, AlertCircle } from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { PageContainer } from '@/components/common/PageContainer';
import { SkeletonTable } from '@/components/ui/Skeleton';
import { ErrorCard } from '@/components/common/ErrorCard';
import { EmptyState } from '@/components/common/EmptyState';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { Pagination } from '@/components/common/Pagination';
import { StaffFilterBar } from '@/components/staff/StaffFilterBar';
import { StaffTable } from '@/components/staff/StaffTable';
import { StaffFormModal } from '@/components/staff/StaffFormModal';
import { ResetPasswordModal } from '@/components/staff/ResetPasswordModal';
import { StaffDetailsModal } from '@/components/staff/StaffDetailsModal';
import { Button } from '@/components/ui/Button';

import staffService from '@/services/staffService';

export function StaffPage() {
  // Data States
  const [staff, setStaff] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0, limit: 10 });

  // Filter & Search States
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState('fullName');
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
  const [editingStaff, setEditingStaff] = useState(null);

  const [isResetPasswordOpen, setIsResetPasswordOpen] = useState(false);
  const [resettingUser, setResettingUser] = useState(null);

  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [viewingStaff, setViewingStaff] = useState(null);

  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [deletingStaff, setDeletingStaff] = useState(null);

  const showToast = (type, message) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4500);
  };

  // Fetch Staff List from Backend API
  const fetchStaff = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = {
        page,
        limit: 10,
        search: search.trim(),
        role: roleFilter,
        status: statusFilter,
        sortBy,
        sortOrder,
      };

      const res = await staffService.getStaffList(params);
      if (res.success && res.data) {
        setStaff(res.data.staff || []);
        setPagination(res.data.pagination || { page: 1, pages: 1, total: 0, limit: 10 });
      } else {
        throw new Error(res.message || 'Failed to load staff list');
      }
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Error fetching staff accounts';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [page, search, roleFilter, statusFilter, sortBy, sortOrder]);

  useEffect(() => {
    fetchStaff();
  }, [fetchStaff]);

  // Open Create Modal
  const handleOpenCreateModal = () => {
    setEditingStaff(null);
    setIsFormOpen(true);
  };

  // Open Edit Modal
  const handleOpenEditModal = (user) => {
    setEditingStaff(user);
    setIsFormOpen(true);
  };

  // Open Reset Password Modal
  const handleOpenResetPasswordModal = (user) => {
    setResettingUser(user);
    setIsResetPasswordOpen(true);
  };

  // Open View Details Modal
  const handleOpenDetailsModal = async (user) => {
    try {
      const res = await staffService.getStaffById(user._id);
      if (res.success && res.data?.user) {
        setViewingStaff(res.data.user);
      } else {
        setViewingStaff(user);
      }
    } catch {
      setViewingStaff(user);
    }
    setIsDetailsOpen(true);
  };

  // Open Delete Confirmation Dialog
  const handleOpenDeleteModal = (user) => {
    setDeletingStaff(user);
    setIsDeleteOpen(true);
  };

  // Create & Update Handler
  const handleFormSubmit = async (formData) => {
    setActionLoading(true);
    try {
      let res;
      if (editingStaff) {
        res = await staffService.updateStaff(editingStaff._id, formData);
        showToast('success', `Staff account '${formData.fullName}' updated successfully!`);
      } else {
        res = await staffService.createStaff(formData);
        showToast('success', `Staff account for '${formData.fullName}' created successfully!`);
      }

      if (res.success) {
        setIsFormOpen(false);
        setEditingStaff(null);
        fetchStaff();
      } else {
        throw new Error(res.message || 'Failed to save staff account');
      }
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Error saving staff account';
      showToast('error', msg);
    } finally {
      setActionLoading(false);
    }
  };

  // Reset Password Handler
  const handleResetPasswordSubmit = async (userId, newPassword) => {
    setActionLoading(true);
    try {
      const res = await staffService.resetStaffPassword(userId, newPassword);
      if (res.success) {
        showToast('success', `Password for '${resettingUser?.fullName}' reset successfully!`);
        setIsResetPasswordOpen(false);
        setResettingUser(null);
      } else {
        throw new Error(res.message || 'Failed to reset password');
      }
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Error resetting password';
      showToast('error', msg);
    } finally {
      setActionLoading(false);
    }
  };

  // Toggle Active Status Handler
  const handleToggleStatus = async (user) => {
    try {
      const res = await staffService.toggleStaffStatus(user._id);
      if (res.success) {
        showToast('success', `Account status for '${user.fullName}' updated.`);
        fetchStaff();
      } else {
        throw new Error(res.message || 'Failed to update status');
      }
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Error updating status';
      showToast('error', msg);
    }
  };

  // Delete Handler
  const handleConfirmDelete = async () => {
    if (!deletingStaff) return;
    setActionLoading(true);
    try {
      const res = await staffService.deleteStaff(deletingStaff._id);
      if (res.success) {
        showToast('success', res.message || `Staff account '${deletingStaff.fullName}' processed.`);
        setIsDeleteOpen(false);
        setDeletingStaff(null);
        fetchStaff();
      } else {
        throw new Error(res.message || 'Failed to delete staff account');
      }
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Error deleting staff account';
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
        title="Staff Management & Access Control"
        description="Register employee accounts, assign roles (Admin vs Staff), override passwords, and inspect sales billing activity."
        action={
          <Button variant="primary" onClick={handleOpenCreateModal}>
            <Plus className="h-4 w-4" />
            <span>Add Staff Account</span>
          </Button>
        }
      />

      {/* Filter Bar */}
      <StaffFilterBar
        search={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(1);
        }}
        role={roleFilter}
        onRoleChange={(val) => {
          setRoleFilter(val);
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
        <ErrorCard title="Unable to load staff directory" message={error} onRetry={fetchStaff} />
      ) : staff.length === 0 ? (
        <EmptyState
          icon={UserCheck}
          title="No Staff Accounts Found"
          description={
            search || roleFilter !== 'all' || statusFilter !== 'all'
              ? 'No staff accounts match your search query or role filter criteria.'
              : 'No staff accounts registered yet. Click "Add Staff Account" to create your first employee login.'
          }
          actionLabel={search || roleFilter !== 'all' || statusFilter !== 'all' ? 'Reset Filters' : 'Add Staff Account'}
          onAction={() => {
            if (search || roleFilter !== 'all' || statusFilter !== 'all') {
              setSearch('');
              setRoleFilter('all');
              setStatusFilter('all');
              setPage(1);
            } else {
              handleOpenCreateModal();
            }
          }}
        />
      ) : (
        <>
          {/* Staff Data Table */}
          <StaffTable
            staff={staff}
            onViewDetails={handleOpenDetailsModal}
            onEdit={handleOpenEditModal}
            onResetPassword={handleOpenResetPasswordModal}
            onToggleStatus={handleToggleStatus}
            onDelete={handleOpenDeleteModal}
          />

          {/* Pagination Controls */}
          <Pagination pagination={pagination} onPageChange={(newPage) => setPage(newPage)} />
        </>
      )}

      {/* Form Modal (Create / Edit) */}
      <StaffFormModal
        isOpen={isFormOpen}
        onClose={() => {
          setIsFormOpen(false);
          setEditingStaff(null);
        }}
        onSubmit={handleFormSubmit}
        initialData={editingStaff}
        isLoading={actionLoading}
      />

      {/* Reset Password Modal */}
      <ResetPasswordModal
        isOpen={isResetPasswordOpen}
        onClose={() => {
          setIsResetPasswordOpen(false);
          setResettingUser(null);
        }}
        onSubmit={handleResetPasswordSubmit}
        user={resettingUser}
        isLoading={actionLoading}
      />

      {/* Read-only Details Modal */}
      <StaffDetailsModal
        isOpen={isDetailsOpen}
        onClose={() => {
          setIsDetailsOpen(false);
          setViewingStaff(null);
        }}
        user={viewingStaff}
        onEdit={handleOpenEditModal}
        onResetPassword={handleOpenResetPasswordModal}
      />

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        isOpen={isDeleteOpen}
        onClose={() => {
          setIsDeleteOpen(false);
          setDeletingStaff(null);
        }}
        onConfirm={handleConfirmDelete}
        title="Delete Staff Account?"
        message={`Are you sure you want to delete '${deletingStaff?.fullName}'? If this staff member has recorded sales, their account will be safely deactivated to preserve sales audit logs.`}
        confirmText="Delete / Deactivate Account"
        cancelText="Cancel"
        variant="danger"
        isLoading={actionLoading}
      />
    </PageContainer>
  );
}
