import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, Users, RefreshCw, Eye } from 'lucide-react';
import platformService from '@/services/platformService';
import {
  PlatformStatusBadge,
  PlatformPagination,
  AdministrativeConfirmationDialog,
} from '@/components/platform/PlatformComponents';
import { Button } from '@/components/ui/Button';

export function PlatformUsersPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [searchInput, setSearchInput] = useState(searchParams.get('search') || '');
  const [accountType, setAccountType] = useState(searchParams.get('accountType') || '');
  const [accountStatus, setAccountStatus] = useState(searchParams.get('accountStatus') || '');
  const [page, setPage] = useState(1);

  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [actionTarget, setActionTarget] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState('');

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await platformService.getUsers({
        page,
        limit: 12,
        search: searchInput.trim() || undefined,
        accountType: accountType || undefined,
        accountStatus: accountStatus || undefined,
      });
      const payload = res?.data || res;
      setItems(payload?.items || []);
      setPagination(payload?.pagination || { page: 1, totalPages: 1, total: 0 });
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Failed to load users.');
    } finally {
      setLoading(false);
    }
  }, [page, searchInput, accountType, accountStatus]);

  useEffect(() => {
    const timer = setTimeout(loadUsers, 200);
    return () => clearTimeout(timer);
  }, [loadUsers]);

  const handleConfirm = async (reason) => {
    if (!actionTarget) return;
    setActionLoading(true);
    setActionError('');
    try {
      if (actionTarget.type === 'suspend') {
        await platformService.suspendUser(actionTarget.user.id, reason);
      } else {
        await platformService.reactivateUser(actionTarget.user.id, reason);
      }
      setActionTarget(null);
      await loadUsers();
    } catch (err) {
      setActionError(err?.response?.data?.message || err?.message || 'Action failed.');
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Users</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Manage global Company Admin and Staff accounts across the platform.
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={loadUsers} disabled={loading}>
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
            placeholder="Search by full name or email..."
            aria-label="Search users"
            className="w-full h-9 pl-9 pr-3 rounded-[6px] border border-border bg-background text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
          />
        </div>
        <select
          aria-label="Filter by account type"
          value={accountType}
          onChange={(e) => {
            setAccountType(e.target.value);
            setPage(1);
          }}
          className="h-9 px-3 rounded-[6px] border border-border bg-background text-sm text-foreground"
        >
          <option value="">All Account Types</option>
          <option value="company_admin">Company Admin</option>
          <option value="staff">Staff</option>
        </select>
        <select
          aria-label="Filter by account status"
          value={accountStatus}
          onChange={(e) => {
            setAccountStatus(e.target.value);
            setPage(1);
          }}
          className="h-9 px-3 rounded-[6px] border border-border bg-background text-sm text-foreground"
        >
          <option value="">All Statuses</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
        </select>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-[8px] border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 p-4 flex items-center justify-between"
        >
          <span className="text-sm text-red-700 dark:text-red-300">{error}</span>
          <Button type="button" variant="outline" size="sm" onClick={loadUsers}>
            Retry
          </Button>
        </div>
      )}

      <div className="rounded-[8px] border border-border bg-surface overflow-hidden">
        {loading && items.length === 0 ? (
          <div className="p-8 text-center text-sm text-muted-foreground">Loading users...</div>
        ) : items.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Users className="h-8 w-8 text-muted-foreground mx-auto" />
            <div className="text-sm font-medium text-foreground">No users found</div>
            <p className="text-xs text-muted-foreground">
              Try clearing your search or status filters.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/40 text-xs text-muted-foreground">
                <tr>
                  <th className="text-left px-4 py-3 font-medium">User</th>
                  <th className="text-left px-4 py-3 font-medium">Account Type</th>
                  <th className="text-left px-4 py-3 font-medium">Company</th>
                  <th className="text-left px-4 py-3 font-medium">Verification</th>
                  <th className="text-left px-4 py-3 font-medium">Status</th>
                  <th className="text-right px-4 py-3 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {items.map((u) => (
                  <tr key={u.id} className="hover:bg-muted/20">
                    <td className="px-4 py-3">
                      <Link
                        to={`/platform/users/${u.id}`}
                        className="font-medium text-foreground hover:text-primary"
                      >
                        {u.fullName}
                      </Link>
                      <div className="text-xs text-muted-foreground">{u.email}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-foreground">
                      {u.accountType === 'company_admin'
                        ? 'Company Admin'
                        : u.accountType === 'staff'
                          ? 'Staff'
                          : 'Legacy'}
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {u.company ? (
                        <Link
                          to={`/platform/companies/${u.company.id}`}
                          className="text-foreground hover:text-primary"
                        >
                          {u.company.companyName}
                        </Link>
                      ) : (
                        'Unconnected'
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <PlatformStatusBadge
                        status={u.emailVerified ? 'verified' : 'unverified'}
                        label={u.emailVerified ? 'Verified' : 'Pending'}
                      />
                    </td>
                    <td className="px-4 py-3">
                      <PlatformStatusBadge status={u.accountStatus} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        <Link
                          to={`/platform/users/${u.id}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] border border-border text-xs text-foreground hover:bg-muted/50"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Details
                        </Link>
                        {u.accountStatus === 'active' ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setActionError('');
                              setActionTarget({ type: 'suspend', user: u });
                            }}
                          >
                            Suspend
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setActionError('');
                              setActionTarget({ type: 'reactivate', user: u });
                            }}
                          >
                            Reactivate
                          </Button>
                        )}
                      </div>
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
        open={Boolean(actionTarget)}
        title={
          actionTarget?.type === 'suspend'
            ? `Suspend ${actionTarget?.user?.fullName}`
            : `Reactivate ${actionTarget?.user?.fullName}`
        }
        description={
          actionTarget?.type === 'suspend'
            ? 'Suspending this account revokes all active sessions and prevents sign-in across the platform.'
            : 'Reactivating restores sign-in access for this user.'
        }
        confirmLabel={actionTarget?.type === 'suspend' ? 'Suspend User' : 'Reactivate User'}
        variant={actionTarget?.type === 'suspend' ? 'danger' : 'primary'}
        requireReason={actionTarget?.type === 'suspend'}
        reasonLabel="Reason"
        loading={actionLoading}
        error={actionError}
        onConfirm={handleConfirm}
        onClose={() => setActionTarget(null)}
      />
    </div>
  );
}
