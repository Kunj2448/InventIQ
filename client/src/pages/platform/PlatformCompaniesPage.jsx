import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, Building2, RefreshCw, Eye } from 'lucide-react';
import platformService from '@/services/platformService';
import {
  PlatformStatusBadge,
  PlatformPagination,
  AdministrativeConfirmationDialog,
} from '@/components/platform/PlatformComponents';
import { Button } from '@/components/ui/Button';

export function PlatformCompaniesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [searchInput, setSearchInput] = useState(searchParams.get('search') || '');
  const [statusFilter, setStatusFilter] = useState(searchParams.get('status') || '');
  const [page, setPage] = useState(Number(searchParams.get('page')) || 1);

  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [actionTarget, setActionTarget] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState('');

  const loadCompanies = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await platformService.getCompanies({
        page,
        limit: 12,
        search: searchInput.trim() || undefined,
        status: statusFilter || undefined,
      });
      const payload = res?.data || res;
      setItems(payload?.items || []);
      setPagination(payload?.pagination || { page: 1, totalPages: 1, total: 0 });
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Failed to load companies.');
    } finally {
      setLoading(false);
    }
  }, [page, searchInput, statusFilter]);

  useEffect(() => {
    const timer = setTimeout(loadCompanies, 200);
    return () => clearTimeout(timer);
  }, [loadCompanies]);

  const handleConfirmAction = async (reason, extra = {}) => {
    if (!actionTarget) return;
    setActionLoading(true);
    setActionError('');
    try {
      if (actionTarget.type === 'suspend') {
        await platformService.suspendCompany(actionTarget.company.id, reason, extra);
      } else {
        await platformService.reactivateCompany(actionTarget.company.id, reason);
      }
      setActionTarget(null);
      await loadCompanies();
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
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Companies</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Inspect registered company workspaces, ownership metadata, and workspace status.
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={loadCompanies} disabled={loading}>
          <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      </div>

      {/* Filters */}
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
            placeholder="Search by company name, public ID, or business email..."
            aria-label="Search companies"
            className="w-full h-9 pl-9 pr-3 rounded-[6px] border border-border bg-background text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
          />
        </div>
        <select
          aria-label="Filter by company status"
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
          <option value="pending">Pending</option>
          <option value="archived">Archived</option>
        </select>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-[8px] border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 p-4 flex items-center justify-between"
        >
          <span className="text-sm text-red-700 dark:text-red-300">{error}</span>
          <Button type="button" variant="outline" size="sm" onClick={loadCompanies}>
            Retry
          </Button>
        </div>
      )}

      <div className="rounded-[8px] border border-border bg-surface overflow-hidden">
        {loading && items.length === 0 ? (
          <div className="p-8 text-center text-sm text-muted-foreground">Loading companies...</div>
        ) : items.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Building2 className="h-8 w-8 text-muted-foreground mx-auto" />
            <div className="text-sm font-medium text-foreground">No companies found</div>
            <p className="text-xs text-muted-foreground">
              Adjust your search or status filter to view registered companies.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/40 text-xs text-muted-foreground">
                <tr>
                  <th className="text-left px-3 sm:px-4 py-3 font-medium">Company</th>
                  <th className="hidden xl:table-cell text-left px-4 py-3 font-medium">Owner</th>
                  <th className="hidden xl:table-cell text-left px-4 py-3 font-medium">Category</th>
                  <th className="hidden xl:table-cell text-left px-4 py-3 font-medium">Memberships</th>
                  <th className="text-left px-3 sm:px-4 py-3 font-medium">Status</th>
                  <th className="text-right px-3 sm:px-4 py-3 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {items.map((c) => (
                  <tr key={c.id} className="hover:bg-muted/20">
                    <td className="px-3 sm:px-4 py-3">
                      <Link
                        to={`/platform/companies/${c.id}`}
                        className="font-medium text-foreground hover:text-primary"
                      >
                        {c.companyName}
                      </Link>
                      <div className="text-[11px] text-muted-foreground font-mono">
                        {c.publicCompanyId}
                      </div>
                      <div className="xl:hidden text-[11px] text-muted-foreground mt-0.5 truncate max-w-[180px]">
                        {c.owner?.fullName || '—'} · {c.activeEmployeeCount}/{c.employeeCount} active
                      </div>
                    </td>
                    <td className="hidden xl:table-cell px-4 py-3">
                      <div className="text-xs font-medium text-foreground">
                        {c.owner?.fullName || '—'}
                      </div>
                      <div className="text-[11px] text-muted-foreground">{c.owner?.email || ''}</div>
                    </td>
                    <td className="hidden xl:table-cell px-4 py-3 text-xs text-muted-foreground">
                      {c.businessCategory || '—'}
                    </td>
                    <td className="hidden xl:table-cell px-4 py-3 text-xs font-mono text-foreground">
                      {c.activeEmployeeCount} / {c.employeeCount}
                    </td>
                    <td className="px-3 sm:px-4 py-3">
                      <PlatformStatusBadge status={c.status} />
                    </td>
                    <td className="px-3 sm:px-4 py-3 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5 sm:gap-2 flex-wrap">
                        <Link
                          to={`/platform/companies/${c.id}`}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-[6px] border border-border text-xs text-foreground hover:bg-muted/50"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span className="hidden sm:inline">Inspect</span>
                        </Link>
                        {c.status === 'active' ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setActionError('');
                              setActionTarget({ type: 'suspend', company: c });
                            }}
                          >
                            Suspend
                          </Button>
                        ) : c.status === 'suspended' ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setActionError('');
                              setActionTarget({ type: 'reactivate', company: c });
                            }}
                          >
                            Reactivate
                          </Button>
                        ) : null}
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
            ? `Suspend ${actionTarget?.company?.companyName}`
            : `Reactivate ${actionTarget?.company?.companyName}`
        }
        description={
          actionTarget?.type === 'suspend'
            ? 'Suspending a company workspace blocks operational access and clears active workspace sessions while preserving all business records.'
            : 'Reactivating restores operational workspace access for authorized company members.'
        }
        confirmLabel={actionTarget?.type === 'suspend' ? 'Suspend Company' : 'Reactivate Company'}
        variant={actionTarget?.type === 'suspend' ? 'danger' : 'primary'}
        requireReason={actionTarget?.type === 'suspend'}
        showReasonCategory={actionTarget?.type === 'suspend'}
        showInternalNote={actionTarget?.type === 'suspend'}
        reasonLabel="User-Safe Suspension Reason"
        reasonPlaceholder="Enter documented reason for audit log..."
        loading={actionLoading}
        error={actionError}
        onConfirm={handleConfirmAction}
        onClose={() => setActionTarget(null)}
      />
    </div>
  );
}
