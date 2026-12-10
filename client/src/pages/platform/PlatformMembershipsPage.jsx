import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, UserCheck, RefreshCw } from 'lucide-react';
import platformService from '@/services/platformService';
import { PlatformStatusBadge, PlatformPagination } from '@/components/platform/PlatformComponents';
import { Button } from '@/components/ui/Button';

export function PlatformMembershipsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [searchInput, setSearchInput] = useState(searchParams.get('search') || '');
  const [statusFilter, setStatusFilter] = useState(searchParams.get('status') || '');
  const [roleFilter, setRoleFilter] = useState(searchParams.get('companyRole') || '');
  const [page, setPage] = useState(1);

  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadMemberships = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await platformService.getMemberships({
        page,
        limit: 12,
        search: searchInput.trim() || undefined,
        status: statusFilter || undefined,
        companyRole: roleFilter || undefined,
      });
      const payload = res?.data || res;
      setItems(payload?.items || []);
      setPagination(payload?.pagination || { page: 1, totalPages: 1, total: 0 });
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Failed to load memberships.');
    } finally {
      setLoading(false);
    }
  }, [page, searchInput, statusFilter, roleFilter]);

  useEffect(() => {
    const timer = setTimeout(loadMemberships, 200);
    return () => clearTimeout(timer);
  }, [loadMemberships]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Memberships</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Platform-wide company membership directory across active, suspended, and revoked states.
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={loadMemberships} disabled={loading}>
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
            placeholder="Search by employee ID, user, or company..."
            aria-label="Search memberships"
            className="w-full h-9 pl-9 pr-3 rounded-[6px] border border-border bg-background text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
          />
        </div>
        <select
          aria-label="Filter by role"
          value={roleFilter}
          onChange={(e) => {
            setRoleFilter(e.target.value);
            setPage(1);
          }}
          className="h-9 px-3 rounded-[6px] border border-border bg-background text-sm text-foreground"
        >
          <option value="">All Roles</option>
          <option value="company_admin">Company Admin</option>
          <option value="staff">Staff</option>
        </select>
        <select
          aria-label="Filter by membership status"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="h-9 px-3 rounded-[6px] border border-border bg-background text-sm text-foreground"
        >
          <option value="">All Statuses</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
          <option value="revoked">Revoked</option>
        </select>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-[8px] border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 p-4 flex items-center justify-between"
        >
          <span className="text-sm text-red-700 dark:text-red-300">{error}</span>
          <Button type="button" variant="outline" size="sm" onClick={loadMemberships}>
            Retry
          </Button>
        </div>
      )}

      <div className="rounded-[8px] border border-border bg-surface overflow-hidden">
        {loading && items.length === 0 ? (
          <div className="p-8 text-center text-sm text-muted-foreground">Loading memberships...</div>
        ) : items.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <UserCheck className="h-8 w-8 text-muted-foreground mx-auto" />
            <div className="text-sm font-medium text-foreground">No memberships found</div>
            <p className="text-xs text-muted-foreground">
              No memberships match your current filter criteria.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/40 text-xs text-muted-foreground">
                <tr>
                  <th className="text-left px-4 py-3 font-medium">User</th>
                  <th className="text-left px-4 py-3 font-medium">Company</th>
                  <th className="text-left px-4 py-3 font-medium">Employee ID</th>
                  <th className="text-left px-4 py-3 font-medium">Role</th>
                  <th className="text-left px-4 py-3 font-medium">Status</th>
                  <th className="text-left px-4 py-3 font-medium">Joined</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {items.map((m) => (
                  <tr key={m.id} className="hover:bg-muted/20">
                    <td className="px-4 py-3">
                      {m.user ? (
                        <Link
                          to={`/platform/users/${m.user.id}`}
                          className="font-medium text-foreground hover:text-primary"
                        >
                          {m.user.fullName}
                        </Link>
                      ) : (
                        '—'
                      )}
                      <div className="text-xs text-muted-foreground">{m.user?.email || ''}</div>
                    </td>
                    <td className="px-4 py-3">
                      {m.company ? (
                        <Link
                          to={`/platform/companies/${m.company.id}`}
                          className="text-xs font-medium text-foreground hover:text-primary"
                        >
                          {m.company.companyName}
                        </Link>
                      ) : (
                        '—'
                      )}
                      <div className="text-[11px] font-mono text-muted-foreground">
                        {m.company?.publicCompanyId || ''}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs font-mono text-foreground">{m.employeeId}</td>
                    <td className="px-4 py-3 text-xs text-foreground">
                      {m.companyRole === 'company_admin' ? 'Company Admin' : 'Staff'}
                    </td>
                    <td className="px-4 py-3">
                      <PlatformStatusBadge status={m.status} />
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {m.joinedAt ? new Date(m.joinedAt).toLocaleDateString() : '—'}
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
