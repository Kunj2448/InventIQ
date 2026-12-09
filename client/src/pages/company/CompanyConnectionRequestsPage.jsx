import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  Search,
  RefreshCw,
  CheckCircle2,
  XCircle,
  AlertCircle,
  ArrowLeft,
  Loader2,
  ShieldCheck,
  Eye,
} from 'lucide-react';
import authService from '@/services/authService';
import { useAuth } from '@/context/AuthContext';
import { formatDate, formatDateTime } from '@/utils/formatters';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';

const STATUS_TABS = [
  { id: 'pending', label: 'Pending' },
  { id: 'approved', label: 'Approved' },
  { id: 'rejected', label: 'Rejected' },
  { id: 'cancelled', label: 'Cancelled' },
  { id: 'expired', label: 'Expired' },
];

const DEFAULT_STAFF_PERMISSION_SUMMARY = [
  'View Products',
  'View Categories',
  'Operate Point of Sale',
  'View Own Sales',
];

export function CompanyConnectionRequestsPage() {
  const { workspace } = useAuth();

  const [statusFilter, setStatusFilter] = useState('pending');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [requests, setRequests] = useState([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [banner, setBanner] = useState(null);

  const [detailRequest, setDetailRequest] = useState(null);
  const [approveTarget, setApproveTarget] = useState(null);
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [processing, setProcessing] = useState(false);

  const loadRequests = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authService.listCompanyConnectionRequests({
        status: statusFilter,
        search: search.trim(),
        page,
        limit: 10,
      });
      if (res.success && res.data) {
        setRequests(res.data.requests || []);
        setPendingCount(res.data.pendingCount ?? 0);
        setPagination(res.data.pagination || { page: 1, limit: 10, total: 0, totalPages: 1 });
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to load connection requests.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search, page]);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  const handleApprove = async () => {
    if (!approveTarget || processing) return;
    setProcessing(true);
    setError(null);
    setBanner(null);
    try {
      const res = await authService.approveCompanyConnectionRequest(approveTarget.id);
      if (res.success) {
        const empId = res.data?.membership?.employeeId || '';
        setBanner(
          `Approved ${approveTarget.staff?.fullName || 'Staff'} (${empId}).`
        );
        setApproveTarget(null);
        setDetailRequest(null);
        await loadRequests();
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to approve connection request.');
      setApproveTarget(null);
    } finally {
      setProcessing(false);
    }
  };

  const handleReject = async (e) => {
    e.preventDefault();
    if (!rejectTarget || processing) return;
    setProcessing(true);
    setError(null);
    setBanner(null);
    try {
      const res = await authService.rejectCompanyConnectionRequest(rejectTarget.id, {
        reason: rejectReason.trim(),
      });
      if (res.success) {
        setBanner(`Declined request from ${rejectTarget.staff?.fullName || 'Staff'}.`);
        setRejectTarget(null);
        setRejectReason('');
        setDetailRequest(null);
        await loadRequests();
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to reject connection request.');
      setRejectTarget(null);
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="min-h-screen bg-background p-4 sm:p-6 lg:p-8">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <Link
              to="/workspace"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground mb-2"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Back to {workspace?.companyName || 'Workspace'}
            </Link>
            <div className="flex items-center gap-2.5">
              <h1 className="text-xl sm:text-2xl font-semibold text-foreground tracking-tight">
                Team Connection Requests
              </h1>
              <span
                data-testid="pending-requests-count"
                className="px-2 py-0.5 rounded-full bg-primary/10 text-primary text-xs font-semibold"
              >
                {pendingCount} Pending
              </span>
            </div>
            <p className="text-xs sm:text-sm text-muted-foreground mt-1">
              Review and approve verified staff members requesting access to {workspace?.companyName || 'your company'}.
            </p>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={loadRequests} disabled={loading}>
            <RefreshCw className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
            Refresh
          </Button>
        </div>

        {error && (
          <div
            role="alert"
            className="p-3 rounded-[6px] bg-[var(--iq-destructive-bg)] border border-[var(--iq-destructive-border)] text-[var(--iq-destructive)] text-xs flex items-center gap-2"
          >
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {banner && (
          <div
            role="status"
            className="p-3 rounded-[6px] bg-primary/10 border border-primary/20 text-primary text-xs flex items-center gap-2"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{banner}</span>
          </div>
        )}

        <Card className="border-border bg-surface shadow-[var(--iq-shadow-sm)]">
          <CardHeader className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Request status filters">
                {STATUS_TABS.map((tab) => {
                  const active = statusFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => {
                        setStatusFilter(tab.id);
                        setPage(1);
                      }}
                      className={`px-3 py-1.5 rounded-[6px] text-xs font-medium transition-colors ${
                        active
                          ? 'bg-primary text-primary-foreground'
                          : 'bg-background border border-border text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-2.5" aria-hidden="true" />
                <Input
                  aria-label="Search requests by name or email"
                  placeholder="Search name or email..."
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  className="pl-8 text-xs"
                />
              </div>
            </div>
          </CardHeader>

          <CardContent>
            {loading ? (
              <div className="py-10 flex items-center justify-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />
                <span>Loading connection requests...</span>
              </div>
            ) : requests.length === 0 ? (
              <div className="py-10 text-center space-y-2">
                <Users className="h-8 w-8 text-muted-foreground mx-auto" aria-hidden="true" />
                <div className="text-sm font-medium text-foreground">No {statusFilter} requests</div>
                <p className="text-xs text-muted-foreground">
                  {statusFilter === 'pending'
                    ? 'Share your Company Connection ID with staff members so they can request access.'
                    : `No ${statusFilter} connection requests match your current filter.`}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-border">
                {requests.map((reqItem) => (
                  <div
                    key={reqItem.id}
                    className="py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-foreground">
                          {reqItem.staff?.fullName || 'Staff Member'}
                        </span>
                        {reqItem.staff?.emailVerified && (
                          <span className="px-1.5 py-0.5 rounded bg-primary/10 text-primary text-[11px] font-medium">
                            Verified Email
                          </span>
                        )}
                        <span className="px-2 py-0.5 rounded border border-border bg-background text-[11px] font-medium capitalize text-foreground">
                          {reqItem.status}
                        </span>
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {reqItem.staff?.email} · Requested{' '}
                        {reqItem.requestedAt ? formatDate(reqItem.requestedAt) : '—'}
                      </div>
                      {reqItem.message && (
                        <p className="text-xs text-foreground/90 bg-muted/40 px-2.5 py-1.5 rounded border border-border max-w-xl break-words">
                          &ldquo;{reqItem.message}&rdquo;
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setDetailRequest(reqItem)}
                      >
                        <Eye className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
                        Details
                      </Button>
                      {reqItem.status === 'pending' && (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => setApproveTarget(reqItem)}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
                            Approve
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setRejectReason('');
                              setRejectTarget(reqItem);
                            }}
                          >
                            <XCircle className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
                            Reject
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {pagination.totalPages > 1 && (
              <div className="pt-4 mt-4 border-t border-border flex items-center justify-between text-xs text-muted-foreground">
                <span>
                  Page {pagination.page} of {pagination.totalPages} ({pagination.total} total)
                </span>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    Previous
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={page >= pagination.totalPages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Request Details Modal */}
      {detailRequest && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="req-details-title"
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
        >
          <Card className="w-full max-w-md border-border bg-surface shadow-lg">
            <CardHeader>
              <CardTitle id="req-details-title" className="text-base font-semibold text-foreground">
                Staff Connection Request Details
              </CardTitle>
              <CardDescription className="text-xs text-muted-foreground">
                Review applicant identity and verification details.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="rounded-md border border-border bg-muted/40 p-3 text-xs space-y-2">
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">Full Name</span>
                  <span className="font-semibold text-foreground">{detailRequest.staff?.fullName}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">Email</span>
                  <span className="text-foreground">{detailRequest.staff?.email}</span>
                </div>
                {detailRequest.staff?.phone && (
                  <div className="flex justify-between gap-2">
                    <span className="text-muted-foreground">Mobile</span>
                    <span className="text-foreground">{detailRequest.staff.phone}</span>
                  </div>
                )}
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">Email Verification</span>
                  <span className="text-primary font-medium">
                    {detailRequest.staff?.emailVerified ? 'Verified' : 'Unverified'}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">Request Date</span>
                  <span className="text-foreground">
                    {detailRequest.requestedAt ? formatDateTime(detailRequest.requestedAt) : '—'}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">Status</span>
                  <span className="capitalize font-medium text-foreground">{detailRequest.status}</span>
                </div>
              </div>

              {detailRequest.message && (
                <div className="text-xs space-y-1">
                  <div className="font-medium text-foreground">Staff Message</div>
                  <p className="p-2.5 rounded border border-border bg-background text-muted-foreground break-words">
                    {detailRequest.message}
                  </p>
                </div>
              )}

              <div className="flex flex-wrap justify-end gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setDetailRequest(null)}>
                  Close
                </Button>
                {detailRequest.status === 'pending' && (
                  <>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => {
                        setApproveTarget(detailRequest);
                        setDetailRequest(null);
                      }}
                    >
                      Approve
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setRejectReason('');
                        setRejectTarget(detailRequest);
                        setDetailRequest(null);
                      }}
                    >
                      Reject
                    </Button>
                  </>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Approval Confirmation Dialog */}
      {approveTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="approve-confirm-title"
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
        >
          <Card className="w-full max-w-md border-border bg-surface shadow-lg">
            <CardHeader>
              <div className="flex items-center gap-2 text-primary">
                <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                <CardTitle id="approve-confirm-title" className="text-base font-semibold text-foreground">
                  Approve Staff Membership
                </CardTitle>
              </div>
              <CardDescription className="text-xs text-muted-foreground">
                Confirm adding this verified staff member to your company workspace.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="rounded-md border border-border bg-muted/40 p-3 text-xs space-y-1.5">
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">Staff Name</span>
                  <span className="font-semibold text-foreground">{approveTarget.staff?.fullName}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">Staff Email</span>
                  <span className="text-foreground">{approveTarget.staff?.email}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">Company</span>
                  <span className="font-medium text-foreground">{workspace?.companyName}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">Assigned Role</span>
                  <span className="font-medium text-foreground">Staff</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">Employee ID</span>
                  <span className="font-mono text-foreground">Auto-assigned (EMP-XXXX)</span>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-xs font-medium text-foreground">Default Least-Privilege Permissions</div>
                <ul className="grid grid-cols-2 gap-1.5 text-xs text-muted-foreground">
                  {DEFAULT_STAFF_PERMISSION_SUMMARY.map((p) => (
                    <li key={p} className="px-2 py-1 rounded border border-border bg-background text-foreground">
                      {p}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex flex-wrap justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={processing}
                  onClick={() => setApproveTarget(null)}
                >
                  Cancel
                </Button>
                <Button type="button" size="sm" disabled={processing} onClick={handleApprove}>
                  {processing ? 'Approving...' : 'Confirm Approval'}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Rejection Confirmation Dialog */}
      {rejectTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reject-confirm-title"
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
        >
          <Card className="w-full max-w-md border-border bg-surface shadow-lg">
            <CardHeader>
              <CardTitle id="reject-confirm-title" className="text-base font-semibold text-foreground">
                Decline Connection Request
              </CardTitle>
              <CardDescription className="text-xs text-muted-foreground">
                Declining {rejectTarget.staff?.fullName}&apos;s request does not grant any company access.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleReject} className="space-y-3.5">
                <div>
                  <label htmlFor="reject-reason-input" className="block text-xs font-medium text-foreground mb-1">
                    Optional Rejection Reason
                  </label>
                  <textarea
                    id="reject-reason-input"
                    rows={3}
                    maxLength={300}
                    placeholder="Optional note for the applicant"
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    className="w-full rounded-[5px] border border-input bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/20"
                  />
                </div>
                <div className="flex flex-wrap justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={processing}
                    onClick={() => setRejectTarget(null)}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" variant="destructive" size="sm" disabled={processing}>
                    {processing ? 'Declining...' : 'Confirm Reject'}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
