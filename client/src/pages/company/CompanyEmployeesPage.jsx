import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  UserCheck,
  UserX,
  Clock,
  Search,
  RefreshCw,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
  Shield,
  SlidersHorizontal,
} from 'lucide-react';
import authService from '@/services/authService';
import { useAuth } from '@/context/AuthContext';
import { formatDate } from '@/utils/formatters';
import { formatRoleLabel } from '@/utils/accessLabels';
import { DESIGNATION_SUGGESTIONS } from '@/utils/permissions';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';

const STATUS_BADGES = {
  active: 'border-primary/30 bg-primary/10 text-primary',
  suspended: 'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-400',
  revoked: 'border-border bg-muted text-muted-foreground',
};

const STATUS_LABELS = {
  active: 'Active',
  suspended: 'Suspended',
  revoked: 'Removed',
};

function getInitials(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'IQ';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function CompanyEmployeesPage() {
  const { workspace } = useAuth();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [designation, setDesignation] = useState('');
  const [sortBy, setSortBy] = useState('joinedAt');
  const [sortOrder, setSortOrder] = useState('desc');
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [items, setItems] = useState([]);
  const [summary, setSummary] = useState({
    totalMembers: null,
    activeMembers: null,
    suspendedMembers: null,
    activeStaff: null,
    pendingRequests: null,
  });
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 1 });

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
    }, 200);
    return () => clearTimeout(timer);
  }, [search]);

  const loadMembers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authService.listCompanyMembers({
        search: debouncedSearch,
        status,
        designation,
        sortBy,
        sortOrder,
        page,
        limit: 10,
      });
      if (res.success && res.data) {
        setItems(res.data.items || []);
        setSummary(res.data.summary || {});
        setPagination(res.data.pagination || { page: 1, limit: 10, total: 0, totalPages: 1 });
        setHasLoadedOnce(true);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to load company employees.');
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, status, designation, sortBy, sortOrder, page]);

  useEffect(() => {
    loadMembers();
  }, [loadMembers]);

  return (
    <div className="min-h-screen bg-background p-4 sm:p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <Link
              to="/workspace"
              className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground mb-2"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Back to {workspace?.companyName || 'Company Workspace'}
            </Link>
            <h1 className="text-xl sm:text-2xl font-semibold text-foreground tracking-tight">
              Team Management — Employees
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground mt-1">
              Manage employee memberships, designations, and permissions for {workspace?.companyName || 'your company'}.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 self-start">
            <Link to="/company/requests">
              <Button type="button" variant="outline" size="sm">
                <Clock className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
                Connection Requests ({hasLoadedOnce ? summary.pendingRequests ?? 0 : '—'})
              </Button>
            </Link>
            <Button type="button" variant="outline" size="sm" onClick={loadMembers} disabled={loading}>
              <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
              Refresh
            </Button>
          </div>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <Card className="border-border bg-surface shadow-[var(--iq-shadow-sm)]">
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">Total Members</p>
                <p className="text-2xl font-semibold text-foreground mt-0.5">
                  {hasLoadedOnce && !error ? summary.totalMembers ?? 0 : error && !hasLoadedOnce ? '—' : summary.totalMembers ?? '—'}
                </p>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  {error && !hasLoadedOnce ? 'Unavailable' : 'Includes owner, excludes removed'}
                </p>
              </div>
              <div className="h-9 w-9 rounded-[6px] bg-primary/10 text-primary flex items-center justify-center">
                <Users className="h-4 w-4" aria-hidden="true" />
              </div>
            </CardContent>
          </Card>

          <Card className="border-border bg-surface shadow-[var(--iq-shadow-sm)]">
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">Active Employees</p>
                <p className="text-2xl font-semibold text-foreground mt-0.5">
                  {hasLoadedOnce && !error ? summary.activeMembers ?? 0 : error && !hasLoadedOnce ? '—' : summary.activeMembers ?? '—'}
                </p>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  {error && !hasLoadedOnce ? 'Unavailable' : `${summary.activeStaff || 0} Staff + Owner/Admins`}
                </p>
              </div>
              <div className="h-9 w-9 rounded-[6px] bg-primary/10 text-primary flex items-center justify-center">
                <UserCheck className="h-4 w-4" aria-hidden="true" />
              </div>
            </CardContent>
          </Card>

          <Card className="border-border bg-surface shadow-[var(--iq-shadow-sm)]">
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">Suspended</p>
                <p className="text-2xl font-semibold text-foreground mt-0.5">
                  {hasLoadedOnce && !error ? summary.suspendedMembers ?? 0 : error && !hasLoadedOnce ? '—' : summary.suspendedMembers ?? '—'}
                </p>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  {error && !hasLoadedOnce ? 'Unavailable' : 'Temporarily restricted'}
                </p>
              </div>
              <div className="h-9 w-9 rounded-[6px] bg-amber-500/10 text-amber-700 dark:text-amber-400 flex items-center justify-center">
                <UserX className="h-4 w-4" aria-hidden="true" />
              </div>
            </CardContent>
          </Card>

          <Card className="border-border bg-surface shadow-[var(--iq-shadow-sm)]">
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">Pending Requests</p>
                <p className="text-2xl font-semibold text-foreground mt-0.5">
                  {hasLoadedOnce && !error ? summary.pendingRequests ?? 0 : error && !hasLoadedOnce ? '—' : summary.pendingRequests ?? '—'}
                </p>
                <Link to="/company/requests" className="text-[11px] text-primary hover:underline mt-0.5 inline-block">
                  Review requests
                </Link>
              </div>
              <div className="h-9 w-9 rounded-[6px] bg-primary/10 text-primary flex items-center justify-center">
                <Clock className="h-4 w-4" aria-hidden="true" />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Filters & Table */}
        <Card className="border-border bg-surface shadow-[var(--iq-shadow-sm)]">
          <CardHeader className="border-b border-border pb-4 space-y-3">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filter employees by status">
                {[
                  ['all', 'All'],
                  ['active', 'Active'],
                  ['suspended', 'Suspended'],
                  ['revoked', 'Removed'],
                ].map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={status === key}
                    onClick={() => {
                      setStatus(key);
                      setPage(1);
                    }}
                    className={`px-3 py-1.5 rounded-[5px] text-xs font-medium transition-colors cursor-pointer ${
                      status === key
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-background text-muted-foreground hover:text-foreground border border-border'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-full sm:w-56">
                  <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                  <Input
                    type="search"
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPage(1);
                    }}
                    placeholder="Search name, email, or ID..."
                    aria-label="Search employees by name, email, or employee ID"
                    className="pl-8 h-8 text-xs"
                  />
                </div>

                <select
                  value={designation}
                  onChange={(e) => {
                    setDesignation(e.target.value);
                    setPage(1);
                  }}
                  aria-label="Filter by designation"
                  className="h-8 rounded-[5px] border border-border bg-background px-2.5 text-xs text-foreground"
                >
                  <option value="">All Designations</option>
                  {DESIGNATION_SUGGESTIONS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>

                <select
                  value={`${sortBy}:${sortOrder}`}
                  onChange={(e) => {
                    const [field, dir] = e.target.value.split(':');
                    setSortBy(field);
                    setSortOrder(dir);
                    setPage(1);
                  }}
                  aria-label="Sort employees"
                  className="h-8 rounded-[5px] border border-border bg-background px-2.5 text-xs text-foreground"
                >
                  <option value="joinedAt:desc">Newest Joined</option>
                  <option value="joinedAt:asc">Oldest Joined</option>
                  <option value="fullName:asc">Name (A-Z)</option>
                  <option value="employeeId:asc">Employee ID</option>
                </select>
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-0">
            {error && (
              <div role="alert" className="m-4 p-3 rounded-[6px] bg-[var(--iq-destructive-bg)] border border-[var(--iq-destructive-border)] text-[var(--iq-destructive)] text-xs flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    {error}
                    {hasLoadedOnce ? ' (Showing previously loaded data.)' : ''}
                  </span>
                </div>
                <Button type="button" variant="outline" size="sm" onClick={loadMembers}>
                  Retry
                </Button>
              </div>
            )}

            {loading ? (
              <div className="p-4 space-y-3" aria-label="Loading employees">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="h-14 rounded-md bg-muted/50 animate-pulse" />
                ))}
              </div>
            ) : error && !hasLoadedOnce ? (
              <div className="py-12 px-4 text-center space-y-2">
                <AlertCircle className="h-8 w-8 text-destructive mx-auto" aria-hidden="true" />
                <CardTitle className="text-sm font-medium text-foreground">
                  Employee directory is temporarily unavailable
                </CardTitle>
                <p className="text-xs text-muted-foreground max-w-md mx-auto">
                  Please retry loading your company team directory.
                </p>
              </div>
            ) : items.length === 0 ? (
              <div className="py-12 px-4 text-center space-y-2">
                <Users className="h-8 w-8 text-muted-foreground mx-auto" aria-hidden="true" />
                <CardTitle className="text-sm font-medium text-foreground">
                  No employees match the selected filters
                </CardTitle>
                <p className="text-xs text-muted-foreground max-w-md mx-auto">
                  Approve verified Staff connection requests or adjust your search and filter criteria.
                </p>
              </div>
            ) : (
              <>
                {/* Desktop Table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-border bg-muted/30 text-[11px] uppercase tracking-wider text-muted-foreground">
                        <th className="py-3 px-4 font-semibold">Employee</th>
                        <th className="py-3 px-4 font-semibold">Employee ID</th>
                        <th className="py-3 px-4 font-semibold">Designation</th>
                        <th className="py-3 px-4 font-semibold">Role</th>
                        <th className="py-3 px-4 font-semibold">Status</th>
                        <th className="py-3 px-4 font-semibold">Joined</th>
                        <th className="py-3 px-4 font-semibold text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border text-xs">
                      {items.map((emp) => (
                        <tr key={emp.id} className="hover:bg-muted/20 transition-colors">
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2.5">
                              <div className="h-8 w-8 rounded-full bg-primary/10 text-primary text-xs font-semibold flex items-center justify-center shrink-0">
                                {getInitials(emp.fullName)}
                              </div>
                              <div className="min-w-0">
                                <div className="font-medium text-foreground truncate flex items-center gap-1.5">
                                  <span>{emp.fullName}</span>
                                  {emp.isOwner && (
                                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-primary/10 text-primary text-[10px] font-medium">
                                      <Shield className="h-2.5 w-2.5" aria-hidden="true" />
                                      Owner
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-muted-foreground truncate">{emp.email}</div>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-4 font-mono text-foreground">{emp.employeeId || 'OWNER'}</td>
                          <td className="py-3 px-4 text-foreground">
                            {emp.designation || <span className="text-muted-foreground">—</span>}
                          </td>
                          <td className="py-3 px-4 text-foreground">{formatRoleLabel(emp.companyRole)}</td>
                          <td className="py-3 px-4">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded border text-[11px] font-medium ${
                                STATUS_BADGES[emp.status] || STATUS_BADGES.revoked
                              }`}
                            >
                              {STATUS_LABELS[emp.status] || emp.status}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-muted-foreground">{formatDate(emp.joinedAt)}</td>
                          <td className="py-3 px-4 text-right">
                            <Link to={`/company/employees/${emp.id}`}>
                              <Button type="button" variant="outline" size="sm">
                                <SlidersHorizontal className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
                                Manage
                              </Button>
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Cards */}
                <div className="md:hidden divide-y divide-border">
                  {items.map((emp) => (
                    <div key={emp.id} className="p-4 space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="h-9 w-9 rounded-full bg-primary/10 text-primary text-xs font-semibold flex items-center justify-center shrink-0">
                            {getInitials(emp.fullName)}
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-foreground truncate">{emp.fullName}</div>
                            <div className="text-xs text-muted-foreground truncate">{emp.email}</div>
                          </div>
                        </div>
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded border text-[11px] font-medium shrink-0 ${
                            STATUS_BADGES[emp.status] || STATUS_BADGES.revoked
                          }`}
                        >
                          {STATUS_LABELS[emp.status] || emp.status}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs bg-muted/30 rounded p-2.5 border border-border">
                        <div>
                          <span className="text-muted-foreground block text-[11px]">Employee ID</span>
                          <span className="font-mono font-medium text-foreground">{emp.employeeId || 'OWNER'}</span>
                        </div>
                        <div>
                          <span className="text-muted-foreground block text-[11px]">Designation</span>
                          <span className="text-foreground">{emp.designation || '—'}</span>
                        </div>
                        <div>
                          <span className="text-muted-foreground block text-[11px]">Role</span>
                          <span className="text-foreground">{formatRoleLabel(emp.companyRole)}</span>
                        </div>
                        <div>
                          <span className="text-muted-foreground block text-[11px]">Joined</span>
                          <span className="text-foreground">{formatDate(emp.joinedAt)}</span>
                        </div>
                      </div>

                      <Link to={`/company/employees/${emp.id}`} className="block">
                        <Button type="button" variant="outline" size="sm" className="w-full">
                          <SlidersHorizontal className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
                          View &amp; Manage Employee
                        </Button>
                      </Link>
                    </div>
                  ))}
                </div>
              </>
            )}

            {pagination.totalPages > 1 && (
              <div className="px-4 py-3 border-t border-border flex items-center justify-between text-xs text-muted-foreground">
                <span>
                  Page {pagination.page} of {pagination.totalPages} ({pagination.total} total)
                </span>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={page >= pagination.totalPages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
