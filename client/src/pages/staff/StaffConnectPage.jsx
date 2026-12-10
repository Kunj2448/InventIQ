import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Link2,
  Building2,
  UserCheck,
  ShieldCheck,
  ArrowRight,
  AlertCircle,
  MapPin,
  Tag,
  Clock,
  CheckCircle2,
  XCircle,
  RefreshCw,
  Loader2,
  Ban,
} from 'lucide-react';
import authService from '@/services/authService';
import { useAuth } from '@/context/AuthContext';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import { formatDateTime } from '@/utils/formatters';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';

export function StaffConnectPage() {
  const { user, accessState, membershipContext, refreshUser } = useAuth();
  const navigate = useNavigate();
  const displayName = user?.fullName || user?.name || 'Team Member';

  const [loadingRequests, setLoadingRequests] = useState(true);
  const [currentRequest, setCurrentRequest] = useState(null);
  const [dismissTerminal, setDismissTerminal] = useState(false);

  const [connectionCode, setConnectionCode] = useState('');
  const [lookingUp, setLookingUp] = useState(false);
  const [lookupError, setLookupError] = useState(null);
  const [preview, setPreview] = useState(null);

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [requestMessage, setRequestMessage] = useState('');
  const [submittingRequest, setSubmittingRequest] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const idempotencyKeyRef = useRef('');
  const confirmDialogRef = useRef(null);

  useFocusTrap(confirmOpen, confirmDialogRef, () => {
    if (!submittingRequest) setConfirmOpen(false);
  });

  const [cancelling, setCancelling] = useState(false);
  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false);
  const [actionError, setActionError] = useState(null);

  const loadRequests = useCallback(async ({ alsoRefreshAuth = false } = {}) => {
    setLoadingRequests(true);
    setActionError(null);
    try {
      const res = await authService.listMyConnectionRequests();
      if (res.success && res.data) {
        const reqItem = res.data.currentRequest || null;
        setCurrentRequest(reqItem);
        if (reqItem && reqItem.status === 'pending') {
          setDismissTerminal(false);
        }
        if (alsoRefreshAuth || (reqItem?.status === 'approved' && accessState !== 'STAFF_READY')) {
          await refreshUser();
        }
      }
    } catch {
      // Keep current view if refresh fails temporarily
    } finally {
      setLoadingRequests(false);
    }
  }, [accessState, refreshUser]);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  // Controlled visibility-aware polling while a request is pending approval
  useEffect(() => {
    if (currentRequest?.status !== 'pending') return undefined;
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      loadRequests({ alsoRefreshAuth: true });
    }, 15000);
    return () => clearInterval(interval);
  }, [currentRequest?.status, loadRequests]);

  const handleLookup = async (e) => {
    e.preventDefault();
    if (lookingUp) return;
    const trimmed = connectionCode.trim();
    if (trimmed.length < 6) {
      setLookupError('Please enter a valid Company Connection ID.');
      setPreview(null);
      return;
    }

    setLookingUp(true);
    setLookupError(null);
    setPreview(null);
    try {
      const res = await authService.lookupCompanyConnectionId(trimmed);
      if (res.success && res.data?.companyPreview) {
        setPreview(res.data.companyPreview);
        idempotencyKeyRef.current =
          typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID()
            : `req-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      } else {
        setLookupError(res.message || 'Invalid or expired Company Connection ID.');
      }
    } catch (err) {
      setLookupError(err.response?.data?.message || 'Invalid or expired Company Connection ID.');
    } finally {
      setLookingUp(false);
    }
  };

  const handleSubmitRequest = async (e) => {
    e.preventDefault();
    if (submittingRequest || !preview) return;
    setSubmittingRequest(true);
    setSubmitError(null);
    try {
      const res = await authService.submitConnectionRequest({
        connectionCode: connectionCode.trim(),
        message: requestMessage.trim(),
        idempotencyKey: idempotencyKeyRef.current,
      });
      if (res.success && res.data?.request) {
        setCurrentRequest(res.data.request);
        setConfirmOpen(false);
        setPreview(null);
        setConnectionCode('');
        setRequestMessage('');
        setDismissTerminal(false);
        await refreshUser();
      } else {
        setSubmitError(res.message || 'Unable to submit connection request.');
      }
    } catch (err) {
      setSubmitError(err.response?.data?.message || 'Unable to submit connection request.');
    } finally {
      setSubmittingRequest(false);
    }
  };

  const handleCancelRequest = async () => {
    if (cancelling || !currentRequest?.id) return;
    setCancelling(true);
    setActionError(null);
    try {
      const res = await authService.cancelMyConnectionRequest(currentRequest.id);
      if (res.success && res.data?.request) {
        setCurrentRequest(res.data.request);
        setCancelConfirmOpen(false);
        setDismissTerminal(false);
        await refreshUser();
      }
    } catch (err) {
      setActionError(err.response?.data?.message || 'Unable to cancel connection request.');
      await loadRequests({ alsoRefreshAuth: true });
    } finally {
      setCancelling(false);
    }
  };

  const handleContinueToWorkspace = async () => {
    await refreshUser();
    navigate('/staff/workspace', { replace: true });
  };

  const isStaleApprovedAfterRemoval =
    currentRequest?.status === 'approved' &&
    membershipContext?.status === 'revoked' &&
    accessState !== 'STAFF_READY';

  const effectiveRequest = isStaleApprovedAfterRemoval ? null : currentRequest;

  const activeStatus =
    !dismissTerminal && effectiveRequest ? effectiveRequest.status : 'not_connected';

  const statusBadgeText =
    activeStatus === 'approved'
      ? 'Approved'
      : activeStatus === 'pending'
        ? 'Pending Approval'
        : activeStatus === 'rejected'
          ? 'Request Declined'
          : activeStatus === 'cancelled'
            ? 'Cancelled'
            : activeStatus === 'expired'
              ? 'Expired'
              : 'Not connected';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-foreground tracking-tight">
            Connect to a Company
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground mt-1">
            Welcome, <span className="font-medium text-foreground">{displayName}</span>. Your personal Staff account is active and verified.
          </p>
        </div>
        <span
          className={`inline-flex items-center self-start gap-2 px-3 py-1.5 rounded-[6px] border text-xs font-medium ${
            activeStatus === 'approved'
              ? 'border-primary/30 bg-primary/10 text-primary'
              : 'border-border bg-surface text-amber-800 dark:text-amber-400'
          }`}
        >
          <span
            className={`h-2 w-2 rounded-full ${
              activeStatus === 'approved' ? 'bg-primary' : 'bg-amber-500'
            }`}
            aria-hidden="true"
          />
          Connection Status: {statusBadgeText}
        </span>
      </div>

      {actionError && (
        <div
          role="alert"
          className="p-3 rounded-[6px] bg-[var(--iq-destructive-bg)] border border-[var(--iq-destructive-border)] text-[var(--iq-destructive)] text-xs flex items-center gap-2"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{actionError}</span>
        </div>
      )}

      {!effectiveRequest && membershipContext?.status === 'revoked' && (
        <Card className="border-border bg-surface shadow-[var(--iq-shadow-sm)]">
          <CardContent className="p-4 text-xs space-y-1">
            <p className="font-semibold text-foreground">
              {membershipContext.removalType === 'voluntary_departure'
                ? `You left ${membershipContext.companyName || 'your previous company'}`
                : `Membership removed from ${membershipContext.companyName || 'your previous company'}`}
            </p>
            <p className="text-muted-foreground leading-relaxed">
              Your personal InventIQ account remains active. To rejoin a company, enter a valid Company Connection ID below and submit a new connection request for administrator approval.
            </p>
          </CardContent>
        </Card>
      )}

      {loadingRequests ? (
        <Card className="border-border bg-surface">
          <CardContent className="py-8 flex items-center justify-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />
            <span>Checking connection status...</span>
          </CardContent>
        </Card>
      ) : activeStatus === 'approved' ? (
        <Card className="border-primary/30 bg-surface shadow-[var(--iq-shadow-sm)]">
          <CardHeader className="space-y-1.5">
            <div className="flex items-center gap-2 text-primary">
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
              <CardTitle className="text-base font-semibold text-foreground">
                Connection Approved
              </CardTitle>
            </div>
            <CardDescription className="text-xs sm:text-sm text-muted-foreground">
              Your request to join <span className="font-semibold text-foreground">{currentRequest?.company?.companyName}</span> has been approved.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-md border border-border bg-muted/40 p-3 text-xs space-y-2">
              <div className="flex justify-between gap-2">
                <span className="text-muted-foreground">Company</span>
                <span className="font-semibold text-foreground">{currentRequest?.company?.companyName}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-muted-foreground">Assigned Role</span>
                <span className="font-medium text-foreground">Staff</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-muted-foreground">Assigned Employee ID</span>
                <span className="font-mono font-semibold text-foreground">
                  {currentRequest?.membership?.employeeId || 'Assigned'}
                </span>
              </div>
            </div>
            <Button type="button" onClick={handleContinueToWorkspace}>
              Continue to Workspace
              <ArrowRight className="h-4 w-4 ml-1.5" aria-hidden="true" />
            </Button>
          </CardContent>
        </Card>
      ) : activeStatus === 'pending' ? (
        <Card className="border-border bg-surface shadow-[var(--iq-shadow-sm)]">
          <CardHeader className="space-y-1.5">
            <div className="flex items-center gap-2 text-amber-800 dark:text-amber-400">
              <Clock className="h-4 w-4" aria-hidden="true" />
              <span className="text-xs font-semibold uppercase tracking-wider">Pending Approval</span>
            </div>
            <CardTitle className="text-base font-semibold text-foreground">
              Waiting for Company Admin Review
            </CardTitle>
            <CardDescription className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
              Your request to join <span className="font-semibold text-foreground">{currentRequest?.company?.companyName}</span> has been sent. Access to the company workspace is granted only after an administrator approves your request.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-md border border-border bg-muted/40 p-3 text-xs space-y-1.5">
              <div className="flex justify-between gap-2">
                <span className="text-muted-foreground">Company</span>
                <span className="font-semibold text-foreground">{currentRequest?.company?.companyName}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-muted-foreground">Submitted</span>
                <span className="text-foreground">
                  {currentRequest?.requestedAt ? formatDateTime(currentRequest.requestedAt) : '—'}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-muted-foreground">Status</span>
                <span className="font-medium text-amber-800 dark:text-amber-400">Pending Approval</span>
              </div>
            </div>

            {cancelConfirmOpen && (
              <div className="p-3 rounded-md border border-border bg-muted/40 space-y-2.5 text-xs">
                <p className="font-medium text-foreground">
                  Cancel your pending request to {currentRequest?.company?.companyName}?
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    disabled={cancelling}
                    onClick={handleCancelRequest}
                  >
                    {cancelling ? 'Cancelling...' : 'Confirm Cancel Request'}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={cancelling}
                    onClick={() => setCancelConfirmOpen(false)}
                  >
                    Keep Pending
                  </Button>
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => loadRequests({ alsoRefreshAuth: true })}
              >
                <RefreshCw className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
                Refresh Status
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setCancelConfirmOpen(true)}
              >
                <Ban className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
                Cancel Request
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : ['rejected', 'cancelled', 'expired'].includes(activeStatus) ? (
        <Card className="border-border bg-surface shadow-[var(--iq-shadow-sm)]">
          <CardHeader className="space-y-1.5">
            <div className="flex items-center gap-2 text-muted-foreground">
              {activeStatus === 'rejected' ? (
                <XCircle className="h-4 w-4 text-[var(--iq-destructive)]" aria-hidden="true" />
              ) : (
                <AlertCircle className="h-4 w-4 text-amber-800 dark:text-amber-400" aria-hidden="true" />
              )}
              <CardTitle className="text-base font-semibold text-foreground">
                {activeStatus === 'rejected'
                  ? 'Connection Request Declined'
                  : activeStatus === 'cancelled'
                    ? 'Connection Request Cancelled'
                    : 'Connection Request Expired'}
              </CardTitle>
            </div>
            <CardDescription className="text-xs sm:text-sm text-muted-foreground">
              {activeStatus === 'rejected'
                ? `Your request to join ${currentRequest?.company?.companyName || 'the company'} was declined.`
                : activeStatus === 'cancelled'
                  ? 'Your previous connection request was cancelled. You can connect to a company anytime with a valid Connection ID.'
                  : 'Your pending connection request expired because it was not reviewed before expiration or the Connection ID was rotated. Ask your Company Admin for a current Connection ID.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {activeStatus === 'rejected' && currentRequest?.rejectionReason && (
              <div className="p-3 rounded-md border border-border bg-muted/40 text-xs">
                <span className="font-medium text-foreground">Reason: </span>
                <span className="text-muted-foreground">{currentRequest.rejectionReason}</span>
              </div>
            )}
            <Button type="button" size="sm" onClick={() => setDismissTerminal(true)}>
              {activeStatus === 'cancelled' ? 'Connect to a Company' : 'Submit a New Request'}
            </Button>
          </CardContent>
        </Card>
      ) : (
        <Card className="border-border bg-surface shadow-[var(--iq-shadow-sm)]">
          <CardHeader className="space-y-1.5">
            <div className="flex items-center gap-2 text-primary">
              <Link2 className="h-4 w-4" aria-hidden="true" />
              <span className="text-xs font-semibold uppercase tracking-wider">Company Connection</span>
            </div>
            <CardTitle className="text-base font-semibold text-foreground">
              Company Connection ID
            </CardTitle>
            <CardDescription className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
              Connect with your company to access your assigned workspace. Ask your company administrator for the Company Connection ID.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {lookupError && (
              <div
                role="alert"
                className="p-3 rounded-[6px] bg-[var(--iq-destructive-bg)] border border-[var(--iq-destructive-border)] text-[var(--iq-destructive)] text-xs flex items-center gap-2"
              >
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{lookupError}</span>
              </div>
            )}

            <form onSubmit={handleLookup} className="space-y-2">
              <label htmlFor="connection-id-input" className="block text-xs font-medium text-foreground">
                Company Connection ID
              </label>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <Input
                  id="connection-id-input"
                  value={connectionCode}
                  onChange={(e) => {
                    setConnectionCode(e.target.value.toUpperCase());
                    if (preview) setPreview(null);
                    if (lookupError) setLookupError(null);
                  }}
                  placeholder="IQ-XXXX-XXXX-XXXX-XXXX"
                  aria-describedby="connection-id-helper"
                  className="font-mono text-xs"
                  autoComplete="off"
                  required
                />
                <Button type="submit" disabled={lookingUp || !connectionCode.trim()} className="shrink-0">
                  {lookingUp ? 'Verifying ID...' : 'Verify Connection ID'}
                </Button>
              </div>
              <p id="connection-id-helper" className="text-xs text-muted-foreground">
                Enter the Company Connection ID shared by your employer to preview their workspace identity.
              </p>
            </form>

            {preview && (
              <div
                role="status"
                className="p-4 rounded-[8px] border border-primary/30 bg-primary/5 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Building2 className="h-4 w-4 text-primary" aria-hidden="true" />
                    <span className="text-sm font-semibold text-foreground">{preview.companyName}</span>
                  </div>
                  <span className="text-[11px] font-medium text-amber-800 dark:text-amber-400">
                    Not connected
                  </span>
                </div>
                <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <Tag className="h-3.5 w-3.5" aria-hidden="true" />
                    {preview.businessCategory}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                    {preview.location}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">
                  Submitting a request does not grant immediate access. Your Company Admin must approve your membership first.
                </p>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    setSubmitError(null);
                    setConfirmOpen(true);
                  }}
                >
                  Request to Join Company
                  <ArrowRight className="h-3.5 w-3.5 ml-1.5" aria-hidden="true" />
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Request Confirmation Dialog */}
      {confirmOpen && preview && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="request-confirm-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !submittingRequest) {
              setConfirmOpen(false);
            }
          }}
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto"
        >
          <Card
            ref={confirmDialogRef}
            tabIndex={-1}
            className="w-full max-w-md border-border bg-surface shadow-lg focus:outline-none"
          >
            <CardHeader>
              <CardTitle id="request-confirm-title" className="text-base font-semibold text-foreground">
                Confirm Company Connection Request
              </CardTitle>
              <CardDescription className="text-xs text-muted-foreground">
                Submitting this request does not grant immediate workspace access. An administrator must review and approve it.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmitRequest} className="space-y-3.5">
                {submitError && (
                  <div
                    role="alert"
                    className="p-2.5 rounded-md bg-[var(--iq-destructive-bg)] border border-[var(--iq-destructive-border)] text-[var(--iq-destructive)] text-xs flex items-center gap-2"
                  >
                    <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{submitError}</span>
                  </div>
                )}

                <div className="rounded-md border border-border bg-muted/40 p-3 text-xs space-y-1.5">
                  <div className="flex justify-between gap-2">
                    <span className="text-muted-foreground">Company</span>
                    <span className="font-semibold text-foreground">{preview.companyName}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-muted-foreground">Category</span>
                    <span className="text-foreground">{preview.businessCategory}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-muted-foreground">Location</span>
                    <span className="text-foreground">{preview.location}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-muted-foreground">Your Name</span>
                    <span className="font-medium text-foreground">{displayName}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-muted-foreground">Verified Email</span>
                    <span className="text-foreground">{user?.email}</span>
                  </div>
                </div>

                <div>
                  <label htmlFor="request-note-input" className="block text-xs font-medium text-foreground mb-1">
                    Optional Message to Company Admin
                  </label>
                  <textarea
                    id="request-note-input"
                    rows={3}
                    maxLength={300}
                    placeholder="e.g. Sales counter staff joining the main branch"
                    value={requestMessage}
                    onChange={(e) => setRequestMessage(e.target.value)}
                    className="w-full rounded-[5px] border border-input bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/20"
                  />
                </div>

                <div className="flex flex-wrap justify-end gap-2 pt-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={submittingRequest}
                    onClick={() => setConfirmOpen(false)}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" size="sm" disabled={submittingRequest}>
                    {submittingRequest ? 'Submitting...' : 'Submit Connection Request'}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="border-border bg-surface">
          <CardContent className="pt-5 space-y-2">
            <Building2 className="h-4 w-4 text-primary" aria-hidden="true" />
            <div className="text-xs font-semibold text-foreground">1. Get Connection ID</div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Your employer&apos;s Company Admin shares a unique Company Connection ID with you.
            </p>
          </CardContent>
        </Card>

        <Card className="border-border bg-surface">
          <CardContent className="pt-5 space-y-2">
            <UserCheck className="h-4 w-4 text-primary" aria-hidden="true" />
            <div className="text-xs font-semibold text-foreground">2. Admin Approval</div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              After you submit a request, your Company Admin reviews and approves your membership.
            </p>
          </CardContent>
        </Card>

        <Card className="border-border bg-surface">
          <CardContent className="pt-5 space-y-2">
            <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
            <div className="text-xs font-semibold text-foreground">3. Workspace Access</div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Once approved, your assigned company modules appear automatically when you sign in.
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-wrap gap-3">
        <Link
          to="/staff/profile"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
        >
          Manage My Profile
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
        <Link
          to="/staff/settings"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
        >
          Account Settings &amp; Security
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
