import React, { useCallback, useEffect, useState } from 'react';
import { KeyRound, Search, RefreshCw } from 'lucide-react';
import platformService from '@/services/platformService';
import {
  PlatformStatusBadge,
  PlatformPagination,
  AdministrativeConfirmationDialog,
} from '@/components/platform/PlatformComponents';
import { Button } from '@/components/ui/Button';

export function PlatformSessionsPage() {
  const [statusFilter, setStatusFilter] = useState('active');
  const [searchInput, setSearchInput] = useState('');
  const [page, setPage] = useState(1);

  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [revokeTarget, setRevokeTarget] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState('');

  const loadSessions = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await platformService.getSessions({
        page,
        limit: 15,
        status: statusFilter,
        search: searchInput.trim() || undefined,
      });
      const payload = res?.data || res;
      setItems(payload?.items || []);
      setPagination(payload?.pagination || { page: 1, totalPages: 1, total: 0 });
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Failed to load sessions.');
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, searchInput]);

  useEffect(() => {
    const timer = setTimeout(loadSessions, 200);
    return () => clearTimeout(timer);
  }, [loadSessions]);

  const handleRevoke = async (reason) => {
    if (!revokeTarget) return;
    setActionLoading(true);
    setActionError('');
    try {
      await platformService.revokeSession(revokeTarget.id, {
        confirmCurrentSession: Boolean(revokeTarget.isCurrentSession),
        reason,
      });
      setRevokeTarget(null);
      await loadSessions();
    } catch (err) {
      setActionError(err?.response?.data?.message || err?.message || 'Failed to revoke session.');
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Active Sessions</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Monitor and revoke authenticated sessions across the platform.
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={loadSessions} disabled={loading}>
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
            }}
            placeholder="Search sessions by user name or email..."
            aria-label="Search sessions"
            className="w-full h-9 pl-9 pr-3 rounded-[6px] border border-border bg-background text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
          />
        </div>
        <select
          aria-label="Filter by session status"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="h-9 px-3 rounded-[6px] border border-border bg-background text-sm text-foreground"
        >
          <option value="active">Active</option>
          <option value="revoked">Revoked</option>
          <option value="all">All Sessions</option>
        </select>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-[8px] border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 p-4 flex items-center justify-between"
        >
          <span className="text-sm text-red-700 dark:text-red-300">{error}</span>
          <Button type="button" variant="outline" size="sm" onClick={loadSessions}>
            Retry
          </Button>
        </div>
      )}

      <div className="rounded-[8px] border border-border bg-surface overflow-hidden">
        {loading && items.length === 0 ? (
          <div className="p-8 text-center text-sm text-muted-foreground">Loading sessions...</div>
        ) : items.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <KeyRound className="h-8 w-8 text-muted-foreground mx-auto" />
            <div className="text-sm font-medium text-foreground">No sessions found</div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/40 text-xs text-muted-foreground">
                <tr>
                  <th className="text-left px-4 py-3 font-medium">User</th>
                  <th className="text-left px-4 py-3 font-medium">Workspace</th>
                  <th className="text-left px-4 py-3 font-medium">Auth Level</th>
                  <th className="text-left px-4 py-3 font-medium">Status</th>
                  <th className="text-left px-4 py-3 font-medium">Last Activity</th>
                  <th className="text-right px-4 py-3 font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {items.map((s) => (
                  <tr key={s.id} className="hover:bg-muted/20">
                    <td className="px-4 py-3">
                      <div className="font-medium text-foreground flex items-center gap-1.5">
                        {s.user?.fullName || 'Unknown'}
                        {s.isCurrentSession && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-primary/10 text-primary font-semibold">
                            Current
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-muted-foreground">{s.user?.email || ''}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {s.company?.companyName || 'Platform / Unconnected'}
                    </td>
                    <td className="px-4 py-3 text-xs font-mono text-foreground">
                      {s.authenticationLevel || 'password'}
                    </td>
                    <td className="px-4 py-3">
                      <PlatformStatusBadge status={s.status} />
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {new Date(s.lastActivityAt).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {s.status === 'active' && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setActionError('');
                            setRevokeTarget(s);
                          }}
                        >
                          Revoke
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <PlatformPagination pagination={pagination} onPageChange={setPage} />
      </div>

      <AdministrativeConfirmationDialog
        open={Boolean(revokeTarget)}
        title={
          revokeTarget?.isCurrentSession ? 'Revoke Current Active Session' : 'Revoke User Session'
        }
        description={
          revokeTarget?.isCurrentSession
            ? 'Warning: You are about to revoke your own active Super Admin session. You will be signed out immediately.'
            : 'Revoking this session forces the user to sign in again.'
        }
        confirmLabel="Revoke Session"
        variant="danger"
        requireReason={false}
        reasonLabel="Reason (optional)"
        loading={actionLoading}
        error={actionError}
        onConfirm={handleRevoke}
        onClose={() => setRevokeTarget(null)}
      />
    </div>
  );
}
