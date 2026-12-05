import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { History } from 'lucide-react';
import { DataTable } from '@/components/common/DataTable';
import { TableToolbar } from '@/components/common/TableToolbar';
import { Select } from '@/components/ui/FormControls';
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

export function ActivityLogsPage() {
  const [logs, setLogs] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0, limit: 15 });

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [moduleFilter, setModuleFilter] = useState('all');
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
  }, [page, debouncedSearch, moduleFilter]);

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
          <span className="font-mono text-xs text-foreground">{log.action || '—'}</span>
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
          searchPlaceholder="Search activity description or action code..."
          actions={
            <div className="w-44">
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
          emptyDescription="No audit events match your current search or module filter."
        />
      </section>
    </div>
  );
}

export default ActivityLogsPage;
