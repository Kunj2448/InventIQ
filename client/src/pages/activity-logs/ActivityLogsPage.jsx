import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { DataTable } from '@/components/common/DataTable';
import { TableToolbar } from '@/components/common/TableToolbar';
import { Select } from '@/components/ui/FormControls';
import { DateRangePicker } from '@/components/ui/DateRangePicker';
import { Badge } from '@/components/ui/Badge';
import { useDebounce } from '@/hooks/useDebounce';
import activityLogService from '@/services/activityLogService';
import { formatDateTime } from '@/utils/formatters';

const MODULE_OPTIONS = [
  { value: 'all', label: 'All Modules' },
  { value: 'products', label: 'Products' },
  { value: 'categories', label: 'Categories' },
  { value: 'suppliers', label: 'Suppliers' },
  { value: 'purchases', label: 'Purchases' },
  { value: 'sales', label: 'Sales' },
  { value: 'staff', label: 'Staff' },
  { value: 'settings', label: 'Settings' },
  { value: 'auth', label: 'Authentication' },
];

const ACTION_LABELS = {
  sale_created: 'Sale Recorded',
  sale_updated: 'Sale Updated',
  sale_payment_recorded: 'Sale Payment Recorded',
  sale_cancelled: 'Sale Cancelled',
  purchase_created: 'Stock Receipt Recorded',
  purchase_updated: 'Stock Receipt Updated',
  purchase_payment_recorded: 'Supplier Payment Recorded',
  purchase_cancelled: 'Stock Receipt Cancelled',
  product_created: 'Product Created',
  product_updated: 'Product Updated',
  product_archived: 'Product Archived',
  product_restored: 'Product Restored',
  product_deleted: 'Product Deleted',
  category_created: 'Category Created',
  category_updated: 'Category Updated',
  supplier_created: 'Supplier Created',
  supplier_updated: 'Supplier Updated',
  staff_created: 'Staff Account Created',
  staff_updated: 'Staff Account Updated',
  staff_password_reset: 'Staff Password Reset',
  staff_status_toggled: 'Account Status Changed',
  settings_updated: 'Settings Updated',
  login_success: 'Signed In',
  login_failed: 'Failed Sign-In Attempt',
  password_changed: 'Password Changed',
};

function formatHumanAction(action = '') {
  const key = String(action).toLowerCase();
  if (ACTION_LABELS[key]) return ACTION_LABELS[key];
  return String(action || 'Activity')
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function ActivityLogsPage() {
  const [logs, setLogs] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0, limit: 15 });

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [moduleFilter, setModuleFilter] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await activityLogService.getActivityLogs({
        page,
        limit: 15,
        search: debouncedSearch.trim(),
        module: moduleFilter,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
      });
      if (res?.success && res.data) {
        setLogs(res.data.logs || []);
        setPagination(res.data.pagination || { page: 1, pages: 1, total: 0, limit: 15 });
      } else {
        throw new Error(res?.message || 'Failed to load activity logs');
      }
    } catch (err) {
      setError(err?.message || 'Error fetching activity logs');
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch, moduleFilter, startDate, endDate]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const columns = useMemo(
    () => [
      {
        key: 'createdAt',
        label: 'Timestamp',
        render: (log) => (
          <span className="text-xs text-muted-foreground tabular-nums whitespace-nowrap">
            {formatDateTime(log.createdAt)}
          </span>
        ),
      },
      {
        key: 'user',
        label: 'Actor',
        render: (log) => (
          <span className="text-[13px] font-medium text-foreground">
            {log.user?.fullName || 'System'}
          </span>
        ),
      },
      {
        key: 'module',
        label: 'Module',
        render: (log) => (
          <Badge variant="outline" size="xs" className="uppercase">
            {log.module || 'system'}
          </Badge>
        ),
      },
      {
        key: 'action',
        label: 'Action',
        render: (log) => (
          <span className="text-[13px] font-medium text-foreground" title={log.action || undefined}>
            {formatHumanAction(log.action)}
          </span>
        ),
      },
      {
        key: 'description',
        label: 'Details',
        render: (log) => (
          <span className="text-xs text-muted-foreground">{log.description || '—'}</span>
        ),
      },
    ],
    []
  );

  return (
    <div className="space-y-4 max-w-[1440px] mx-auto">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-foreground">Activity Logs</h1>
        <p className="text-xs text-muted-foreground mt-0.5">
          Chronological audit trail of catalog edits, sales, stock receipts, staff changes, and security events.
        </p>
      </div>

      <section
        aria-label="Activity audit ledger"
        className="rounded-[8px] border border-border bg-surface overflow-hidden"
      >
        <TableToolbar
          searchValue={search}
          onSearchChange={(val) => {
            setSearch(val);
            setPage(1);
          }}
          searchPlaceholder="Search activities"
          filters={
            <DateRangePicker
              startDate={startDate}
              endDate={endDate}
              onStartDateChange={(val) => {
                setStartDate(val);
                setPage(1);
              }}
              onEndDateChange={(val) => {
                setEndDate(val);
                setPage(1);
              }}
            />
          }
          actions={
            <div className="w-40">
              <Select
                aria-label="Filter by module"
                value={moduleFilter}
                onChange={(e) => {
                  setModuleFilter(e.target.value);
                  setPage(1);
                }}
                options={MODULE_OPTIONS}
              />
            </div>
          }
        />

        <DataTable
          framed={false}
          ariaLabel="Activity logs table"
          columns={columns}
          data={logs}
          loading={loading}
          error={error}
          onRetry={fetchLogs}
          pagination={pagination}
          onPageChange={setPage}
          emptyTitle="No activity logs found"
          emptyDescription="No audit events match your current search, date range, or module filter."
        />
      </section>
    </div>
  );
}

export default ActivityLogsPage;
