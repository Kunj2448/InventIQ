import React, { useState, useEffect, useCallback } from 'react';
import { History, Search, Filter, User, Clock } from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { PageContainer } from '@/components/common/PageContainer';
import { SkeletonTable } from '@/components/ui/Skeleton';
import { ErrorCard } from '@/components/common/ErrorCard';
import { EmptyState } from '@/components/common/EmptyState';
import { Pagination } from '@/components/common/Pagination';
import { Badge } from '@/components/ui/Badge';

import activityLogService from '@/services/activityLogService';

export function ActivityLogsPage() {
  const [logs, setLogs] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0, limit: 15 });

  const [search, setSearch] = useState('');
  const [moduleFilter, setModuleFilter] = useState('all');
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = {
        page,
        limit: 15,
        search: search.trim(),
        module: moduleFilter,
      };

      const res = await activityLogService.getActivityLogs(params);
      if (res.success && res.data) {
        setLogs(res.data.logs || []);
        setPagination(res.data.pagination || { page: 1, pages: 1, total: 0, limit: 15 });
      } else {
        throw new Error(res.message || 'Failed to load activity logs');
      }
    } catch (err) {
      setError(err.message || 'Error fetching activity logs');
    } finally {
      setLoading(false);
    }
  }, [page, search, moduleFilter]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  return (
    <PageContainer>
      {/* Page Header */}
      <PageHeader
        title="System Activity & Audit Logs"
        description="Comprehensive audit trail logging all user actions, product catalog edits, sales, purchases, and security configuration changes."
      />

      {/* Filter Bar */}
      <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs mb-5 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            placeholder="Search activity description or action code..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="w-full h-9 pl-9 pr-3 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 focus:outline-none transition-all font-medium"
          />
        </div>

        <div className="flex items-center space-x-2">
          <Filter className="h-3.5 w-3.5 text-slate-400 hidden sm:block" />
          <select
            value={moduleFilter}
            onChange={(e) => {
              setModuleFilter(e.target.value);
              setPage(1);
            }}
            className="h-9 px-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-medium focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 focus:outline-none cursor-pointer uppercase text-xs"
          >
            <option value="all">All Modules</option>
            <option value="products">Products</option>
            <option value="purchases">Purchases</option>
            <option value="sales">Sales</option>
            <option value="staff">Staff</option>
            <option value="settings">Settings</option>
            <option value="auth">Authentication</option>
          </select>
        </div>
      </div>

      {/* Audit Log Table */}
      {loading ? (
        <SkeletonTable rows={6} columns={5} />
      ) : error ? (
        <ErrorCard title="Unable to load activity logs" message={error} onRetry={fetchLogs} />
      ) : logs.length === 0 ? (
        <EmptyState
          icon={History}
          title="No Activity Logs Found"
          description="No user actions match your search query or module filter."
        />
      ) : (
        <div className="space-y-4">
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
            <table className="w-full text-left border-collapse text-xs text-slate-600">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 font-bold text-slate-600 uppercase tracking-wider text-[11px]">
                  <th className="py-3 px-4">User / Performer</th>
                  <th className="py-3 px-4 text-center">Module</th>
                  <th className="py-3 px-4 text-center">Action Code</th>
                  <th className="py-3 px-4">Activity Description</th>
                  <th className="py-3 px-4 text-right">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {logs.map((log) => {
                  const userName = log.user?.fullName || 'System User';

                  return (
                    <tr key={log._id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-2.5 px-4">
                        <div className="flex items-center space-x-2.5">
                          <div className="flex h-7 w-7 items-center justify-center rounded-full bg-blue-50 text-blue-600 font-bold border border-blue-100 shrink-0">
                            <User className="h-3.5 w-3.5" />
                          </div>
                          <div>
                            <div className="font-bold text-slate-900 text-xs">{userName}</div>
                            <div className="text-[10px] text-slate-400 font-mono">{log.user?.email || ''}</div>
                          </div>
                        </div>
                      </td>

                      <td className="py-2.5 px-4 text-center uppercase font-bold text-slate-700">
                        <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px]">
                          {log.module}
                        </span>
                      </td>

                      <td className="py-2.5 px-4 text-center">
                        <Badge variant="primary" className="font-mono text-[10px]">
                          {log.action}
                        </Badge>
                      </td>

                      <td className="py-2.5 px-4 text-slate-800 max-w-md text-xs">
                        {log.description}
                      </td>

                      <td className="py-2.5 px-4 text-right text-slate-500 text-xs">
                        <div className="flex items-center justify-end space-x-1">
                          <Clock className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                          <span>{new Date(log.createdAt).toLocaleString()}</span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <Pagination pagination={pagination} onPageChange={(newPage) => setPage(newPage)} />
        </div>
      )}
    </PageContainer>
  );
}
