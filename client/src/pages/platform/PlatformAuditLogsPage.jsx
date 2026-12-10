import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ScrollText, Search, RefreshCw } from 'lucide-react';
import platformService from '@/services/platformService';
import {
  PlatformStatusBadge,
  PlatformPagination,
  formatPlatformActionLabel,
} from '@/components/platform/PlatformComponents';
import { Button } from '@/components/ui/Button';

export function PlatformAuditLogsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [searchInput, setSearchInput] = useState(searchParams.get('search') || '');
  const [targetType, setTargetType] = useState('all');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);

  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await platformService.getAuditLogs({
        page,
        limit: 15,
        search: searchInput.trim() || undefined,
        targetType: targetType !== 'all' ? targetType : undefined,
        status: statusFilter || undefined,
      });
      const payload = res?.data || res;
      setItems(payload?.items || []);
      setPagination(payload?.pagination || { page: 1, totalPages: 1, total: 0 });
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Failed to load audit logs.');
    } finally {
      setLoading(false);
    }
  }, [page, searchInput, targetType, statusFilter]);

  useEffect(() => {
    const timer = setTimeout(loadLogs, 200);
    return () => clearTimeout(timer);
  }, [loadLogs]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Platform Audit Logs
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Append-only administrative audit trail for platform governance actions.
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={loadLogs} disabled={loading}>
          <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      </div>

      <div className="rounded-[8px] border border-border bg-surface p-3 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchInput}
            onChange={(e) => {
              setSearchInput(e.target.value);
              setPage(1);
              setSearchParams((prev) => {
                const next = new URLSearchParams(prev);
                if (e.target.value) next.set('search', e.target.value);
                else next.delete('search');
                return next;
              });
            }}
            placeholder="Search by action or target ID..."
            aria-label="Search audit logs"
            className="w-full h-9 pl-9 pr-3 rounded-[6px] border border-border bg-background text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
          />
        </div>
        <select
          aria-label="Filter by target type"
          value={targetType}
          onChange={(e) => {
            setTargetType(e.target.value);
            setPage(1);
          }}
          className="h-9 px-3 rounded-[6px] border border-border bg-background text-sm text-foreground"
        >
          <option value="all">All Targets</option>
          <option value="company">Company</option>
          <option value="user">User</option>
          <option value="setting">Setting</option>
          <option value="security">Security</option>
          <option value="platform">Platform</option>
        </select>
        <select
          aria-label="Filter by outcome status"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="h-9 px-3 rounded-[6px] border border-border bg-background text-sm text-foreground"
        >
          <option value="">All Outcomes</option>
          <option value="success">Success</option>
          <option value="failure">Failure</option>
          <option value="denied">Denied</option>
        </select>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-[8px] border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 p-4 flex items-center justify-between"
        >
          <span className="text-sm text-red-700 dark:text-red-300">{error}</span>
          <Button type="button" variant="outline" size="sm" onClick={loadLogs}>
            Retry
          </Button>
        </div>
      )}

      <div className="rounded-[8px] border border-border bg-surface overflow-hidden">
        {loading && items.length === 0 ? (
          <div className="p-8 text-center text-sm text-muted-foreground">Loading audit logs...</div>
        ) : items.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <ScrollText className="h-8 w-8 text-muted-foreground mx-auto" />
            <div className="text-sm font-medium text-foreground">No audit logs found</div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/40 text-xs text-muted-foreground">
                <tr>
                  <th className="text-left px-4 py-3 font-medium">Action</th>
                  <th className="text-left px-4 py-3 font-medium">Actor</th>
                  <th className="text-left px-4 py-3 font-medium">Target</th>
                  <th className="text-left px-4 py-3 font-medium">Outcome</th>
                  <th className="text-left px-4 py-3 font-medium">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {items.map((l) => (
                  <tr key={l.id} className="hover:bg-muted/20">
                    <td className="px-4 py-3">
                      <div className="text-xs font-medium text-foreground">
                        {formatPlatformActionLabel(l.action)}
                      </div>
                      <div className="text-[11px] font-mono text-muted-foreground">{l.action}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {l.actor?.fullName || 'Super Admin'}
                    </td>
                    <td className="px-4 py-3 text-xs text-foreground">
                      <span className="capitalize">{l.targetType}</span>
                      {l.company ? ` · ${l.company.companyName}` : ''}
                    </td>
                    <td className="px-4 py-3">
                      <PlatformStatusBadge status={l.status} />
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground whitespace-nowrap">
                      {new Date(l.createdAt).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <PlatformPagination pagination={pagination} onPageChange={setPage} />
      </div>
    </div>
  );
}
