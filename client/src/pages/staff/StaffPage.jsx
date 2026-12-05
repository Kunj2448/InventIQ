import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Plus, MoreVertical, Eye, Pencil, KeyRound, Power, Trash2 } from 'lucide-react';
import { DataTable } from '@/components/common/DataTable';
import { TableToolbar } from '@/components/common/TableToolbar';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { StaffFormModal } from '@/components/staff/StaffFormModal';
import { ResetPasswordModal } from '@/components/staff/ResetPasswordModal';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/FormControls';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Badge } from '@/components/ui/Badge';
import { StatusIndicator } from '@/components/ui/StatusBadge';
import { Drawer, DropdownMenu } from '@/components/ui/Dialog';
import { KeyValueList, Avatar } from '@/components/ui/DataDisplay';
import { useDebounce } from '@/hooks/useDebounce';
import { useToast } from '@/context/ToastContext';
import staffService from '@/services/staffService';
import { formatDate, formatDateTime } from '@/utils/formatters';

export function StaffPage() {
  const { showToast } = useToast();

  const [staff, setStaff] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0, limit: 10 });

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState('fullName');
  const [sortOrder, setSortOrder] = useState('asc');
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState(null);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState(null);
  const [formError, setFormError] = useState('');

  const [isResetPasswordOpen, setIsResetPasswordOpen] = useState(false);
  const [resettingUser, setResettingUser] = useState(null);
  const [resetError, setResetError] = useState('');

  const [viewingStaff, setViewingStaff] = useState(null);
  const [deletingStaff, setDeletingStaff] = useState(null);

  const fetchStaff = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await staffService.getStaffList({
        page,
        limit: 10,
        search: debouncedSearch.trim(),
        role: roleFilter,
        status: statusFilter,
        sortBy,
        sortOrder,
      });
      if (res?.success && res.data) {
        setStaff(res.data.staff || []);
        setPagination(res.data.pagination || { page: 1, pages: 1, total: 0, limit: 10 });
      } else {
        throw new Error(res?.message || 'Failed to load staff list');
      }
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Error fetching staff accounts');
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch, roleFilter, statusFilter, sortBy, sortOrder]);

  useEffect(() => {
    fetchStaff();
  }, [fetchStaff]);

  const handleSortChange = (field) => {
    if (sortBy === field) {
      setSortOrder((o) => (o === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      setSortOrder('asc');
    }
  };

  const handleOpenDetails = async (user) => {
    try {
      const res = await staffService.getStaffById(user._id);
      setViewingStaff(res?.success && res.data?.user ? res.data.user : user);
    } catch {
      setViewingStaff(user);
    }
  };

  const handleFormSubmit = async (formData) => {
    setActionLoading(true);
    setFormError('');
    try {
      if (editingStaff) {
        await staffService.updateStaff(editingStaff._id, formData);
        showToast({ title: 'Account updated', message: `${formData.fullName} updated.`, variant: 'success' });
      } else {
        await staffService.createStaff(formData);
        showToast({ title: 'Account created', message: `${formData.fullName} added.`, variant: 'success' });
      }
      setIsFormOpen(false);
      setEditingStaff(null);
      fetchStaff();
    } catch (err) {
      setFormError(err?.response?.data?.message || err?.message || 'Error saving staff account');
    } finally {
      setActionLoading(false);
    }
  };

  const handleResetPasswordSubmit = async (userId, newPassword) => {
    setActionLoading(true);
    setResetError('');
    try {
      await staffService.resetStaffPassword(userId, newPassword);
      showToast({
        title: 'Password reset',
        message: `Password updated for ${resettingUser?.fullName}.`,
        variant: 'success',
      });
      setIsResetPasswordOpen(false);
      setResettingUser(null);
    } catch (err) {
      setResetError(err?.response?.data?.message || err?.message || 'Error resetting password');
    } finally {
      setActionLoading(false);
    }
  };

  const handleToggleStatus = async (user) => {
    try {
      await staffService.toggleStaffStatus(user._id);
      showToast({
        title: 'Status updated',
        message: `Account status for ${user.fullName} updated.`,
        variant: 'success',
      });
      fetchStaff();
    } catch (err) {
      showToast({
        title: 'Error',
        message: err?.response?.data?.message || err?.message || 'Error updating status',
        variant: 'error',
      });
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingStaff) return;
    setActionLoading(true);
    try {
      const res = await staffService.deleteStaff(deletingStaff._id);
      showToast({
        title: 'Account updated',
        message: res?.message || 'Staff account removed or deactivated.',
        variant: 'success',
      });
      setDeletingStaff(null);
      fetchStaff();
    } catch (err) {
      showToast({
        title: 'Error',
        message: err?.response?.data?.message || err?.message || 'Failed to delete staff account.',
        variant: 'error',
      });
    } finally {
      setActionLoading(false);
    }
  };

  const columns = useMemo(
    () => [
      {
        key: 'fullName',
        label: 'Team Member',
        sortable: true,
        render: (row) => (
          <div className="flex items-center gap-2.5 min-w-0">
            <Avatar name={row.fullName} size="sm" />
            <div className="min-w-0">
              <p className="font-medium text-foreground truncate">{row.fullName}</p>
              <p className="text-xs text-muted-foreground truncate">{row.email}</p>
            </div>
          </div>
        ),
      },
      {
        key: 'employeeId',
        label: 'Employee ID',
        render: (row) => (
          <span className="font-mono text-xs text-muted-foreground">{row.employeeId || '—'}</span>
        ),
      },
      {
        key: 'role',
        label: 'Role',
        sortable: true,
        render: (row) => (
          <Badge variant={row.role === 'admin' ? 'primary' : 'default'} size="xs" className="capitalize">
            {row.role}
          </Badge>
        ),
      },
      {
        key: 'phone',
        label: 'Phone',
        render: (row) => <span className="text-xs text-muted-foreground tabular-nums">{row.phone || '—'}</span>,
      },
      {
        key: 'isActive',
        label: 'Status',
        render: (row) => <StatusIndicator status={row.isActive ? 'active' : 'inactive'} />,
      },
      {
        key: 'createdAt',
        label: 'Joined',
        sortable: true,
        render: (row) => (
          <span className="text-xs text-muted-foreground tabular-nums">{formatDate(row.createdAt)}</span>
        ),
      },
      {
        key: 'actions',
        label: '',
        align: 'right',
        hideable: false,
        render: (row) => (
          <div className="flex justify-end" onClick={(e) => e.stopPropagation()}>
            <DropdownMenu
              trigger={
                <button
                  type="button"
                  aria-label={`Actions for ${row.fullName}`}
                  className="p-1.5 rounded-[5px] text-muted-foreground hover:text-foreground hover:bg-surface-hover cursor-pointer"
                >
                  <MoreVertical className="h-4 w-4" aria-hidden="true" />
                </button>
              }
              items={[
                { label: 'View Details', icon: Eye, onClick: () => handleOpenDetails(row) },
                {
                  label: 'Edit Account',
                  icon: Pencil,
                  onClick: () => {
                    setEditingStaff(row);
                    setFormError('');
                    setIsFormOpen(true);
                  },
                },
                {
                  label: 'Reset Password',
                  icon: KeyRound,
                  onClick: () => {
                    setResettingUser(row);
                    setResetError('');
                    setIsResetPasswordOpen(true);
                  },
                },
                {
                  label: row.isActive ? 'Deactivate' : 'Activate',
                  icon: Power,
                  onClick: () => handleToggleStatus(row),
                },
                { divider: true },
                {
                  label: 'Delete Account',
                  icon: Trash2,
                  destructive: true,
                  onClick: () => setDeletingStaff(row),
                },
              ]}
            />
          </div>
        ),
      },
    ],
    []
  );

  return (
    <div className="space-y-4 max-w-[1440px] mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">Staff Management</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Manage team member accounts, POS access roles, and account security.
          </p>
        </div>

        <Button
          type="button"
          size="sm"
          onClick={() => {
            setEditingStaff(null);
            setFormError('');
            setIsFormOpen(true);
          }}
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Add Staff Account</span>
        </Button>
      </div>

      <section
        aria-label="Team directory"
        className="rounded-[8px] border border-border bg-surface overflow-hidden"
      >
        <TableToolbar
          searchValue={search}
          onSearchChange={(val) => {
            setSearch(val);
            setPage(1);
          }}
          searchPlaceholder="Search by name, email, or employee ID..."
          actions={
            <>
              <div className="w-36">
                <Select
                  aria-label="Filter by role"
                  value={roleFilter}
                  onChange={(e) => {
                    setRoleFilter(e.target.value);
                    setPage(1);
                  }}
                  options={[
                    { value: 'all', label: 'All Roles' },
                    { value: 'admin', label: 'Admin' },
                    { value: 'staff', label: 'Staff' },
                  ]}
                />
              </div>
              <SegmentedControl
                size="sm"
                ariaLabel="Account status filter"
                value={statusFilter}
                onChange={(val) => {
                  setStatusFilter(val);
                  setPage(1);
                }}
                options={[
                  { value: 'all', label: 'All' },
                  { value: 'active', label: 'Active' },
                  { value: 'inactive', label: 'Inactive' },
                ]}
              />
            </>
          }
        />

        <DataTable
          framed={false}
          ariaLabel="Staff accounts table"
          columns={columns}
          data={staff}
          loading={loading}
          error={error}
          onRetry={fetchStaff}
          sortBy={sortBy}
          sortOrder={sortOrder}
          onSortChange={handleSortChange}
          pagination={pagination}
          onPageChange={setPage}
          onRowClick={handleOpenDetails}
          emptyTitle="No team members found"
          emptyDescription="Adjust your search or add a new staff account."
        />
      </section>

      <Drawer
        isOpen={Boolean(viewingStaff)}
        onClose={() => setViewingStaff(null)}
        title={viewingStaff?.fullName || 'Team Member'}
        description={viewingStaff?.email}
        footer={
          viewingStaff && (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                const target = viewingStaff;
                setViewingStaff(null);
                setEditingStaff(target);
                setFormError('');
                setIsFormOpen(true);
              }}
            >
              Edit Account
            </Button>
          )
        }
      >
        {viewingStaff && (
          <div className="space-y-4">
            <KeyValueList
              items={[
                { label: 'Employee ID', value: viewingStaff.employeeId || '—' },
                { label: 'Role', value: String(viewingStaff.role || 'staff').toUpperCase() },
                { label: 'Status', value: viewingStaff.isActive ? 'Active' : 'Inactive' },
                { label: 'Phone', value: viewingStaff.phone || '—' },
                { label: 'Created', value: formatDateTime(viewingStaff.createdAt) },
              ]}
            />
          </div>
        )}
      </Drawer>

      <StaffFormModal
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        onSubmit={handleFormSubmit}
        initialData={editingStaff}
        isLoading={actionLoading}
        serverError={formError}
      />

      <ResetPasswordModal
        isOpen={isResetPasswordOpen}
        onClose={() => setIsResetPasswordOpen(false)}
        onSubmit={handleResetPasswordSubmit}
        user={resettingUser}
        isLoading={actionLoading}
        serverError={resetError}
      />

      <ConfirmDialog
        isOpen={Boolean(deletingStaff)}
        onClose={() => setDeletingStaff(null)}
        onConfirm={handleConfirmDelete}
        isLoading={actionLoading}
        variant="danger"
        title={`Remove ${deletingStaff?.fullName}?`}
        message="Accounts linked to historical sales or purchases will be deactivated instead of permanently deleted to preserve audit integrity."
        confirmText="Confirm"
      />
    </div>
  );
}

export default StaffPage;
