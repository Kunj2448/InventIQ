import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw, ClipboardList, Link2, XCircle, Clock } from 'lucide-react';
import authService from '@/services/authService';
import { useAuth } from '@/context/AuthContext';
import { formatDateTime } from '@/utils/formatters';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';

export function StaffRequestsPage() {
  const { refreshUser } = useAuth();
  const [currentRequest, setCurrentRequest] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [cancelling, setCancelling] = useState(false);
  const [confirmCancelReq, setConfirmCancelReq] = useState(null);
  const [error, setError] = useState('');

  const loadRequests = useCallback(async ({ syncAuth = false } = {}) => {
    setLoading(true);
    setError('');
    try {
      const res = await authService.listMyConnectionRequests();
      const data = res?.data || {};
      setCurrentRequest(data.currentRequest || null);
      setHistory(Array.isArray(data.history) ? data.history : []);
      if (syncAuth || data.currentRequest?.status === 'approved') {
        await refreshUser();
      }
    } catch (err) {
      setError(err?.response?.data?.message || 'Unable to load connection requests.');
    } finally {
      setLoading(false);
    }
  }, [refreshUser]);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  const handleCancel = async (requestId) => {
    if (cancelling || !requestId) return;
    setCancelling(true);
    setError('');
    try {
      await authService.cancelMyConnectionRequest(requestId);
      setConfirmCancelReq(null);
      await loadRequests({ syncAuth: true });
    } catch (err) {
      setConfirmCancelReq(null);
      setError(err?.response?.data?.message || 'Unable to cancel connection request.');
      await loadRequests({ syncAuth: true });
    } finally {
      setCancelling(false);
    }
  };

  const allItems = [
    ...(currentRequest ? [currentRequest] : []),
    ...history.filter((h) => h.id !== currentRequest?.id),
  ];

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            My Connection Requests
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Track pending, approved, rejected, cancelled, and expired company connection requests.
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => loadRequests({ syncAuth: true })}
            disabled={loading}
          >
            <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh Status
          </Button>
          <Link to="/staff/connect">
            <Button type="button" size="sm">
              <Link2 className="h-3.5 w-3.5 mr-1.5" />
              {currentRequest?.status === 'pending' ? 'View Pending Request' : 'Connect to Company'}
            </Button>
          </Link>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-[8px] border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 p-3 text-xs text-red-700 dark:text-red-300"
        >
          {error}
        </div>
      )}

      <Card className="border-border bg-surface">
        <CardHeader>
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <ClipboardList className="h-4 w-4 text-primary" />
            Request History
          </CardTitle>
          <CardDescription className="text-xs">
            Only one pending request can be active at a time. Historical requests remain preserved.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading && allItems.length === 0 ? (
            <p className="text-xs text-muted-foreground py-4">Loading requests...</p>
          ) : allItems.length === 0 ? (
            <div className="py-8 text-center space-y-2">
              <p className="text-sm font-medium text-foreground">No connection requests yet</p>
              <p className="text-xs text-muted-foreground">
                Use a Company Connection ID from your employer to submit a request.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {allItems.map((reqItem) => (
                <li
                  key={reqItem.id}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-semibold text-foreground">
                        {reqItem.company?.companyName || reqItem.companyName || 'Company'}
                      </span>
                      {(reqItem.company?.publicCompanyId || reqItem.publicCompanyId) && (
                        <span className="text-[11px] font-mono text-muted-foreground">
                          {reqItem.company?.publicCompanyId || reqItem.publicCompanyId}
                        </span>
                      )}
                      <span className="px-2 py-0.5 rounded-[5px] border border-border bg-muted/40 text-[11px] font-medium capitalize text-foreground">
                        {reqItem.status}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground flex items-center gap-1.5 flex-wrap">
                      <Clock className="h-3 w-3 shrink-0" />
                      <span>Submitted {formatDateTime(reqItem.requestedAt || reqItem.createdAt)}</span>
                      {reqItem.expiresAt && reqItem.status === 'pending' && (
                        <span>· Expires {formatDateTime(reqItem.expiresAt)}</span>
                      )}
                      {(reqItem.decisionAt || reqItem.processedAt || reqItem.cancelledAt) && reqItem.status !== 'pending' && (
                        <span>· Decided {formatDateTime(reqItem.decisionAt || reqItem.processedAt || reqItem.cancelledAt)}</span>
                      )}
                    </p>
                    {reqItem.rejectionReason && (
                      <p className="text-xs text-amber-700 dark:text-amber-300">
                        Reason: {reqItem.rejectionReason}
                      </p>
                    )}
                  </div>

                  {reqItem.status === 'pending' && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={cancelling}
                      onClick={() => setConfirmCancelReq(reqItem)}
                    >
                      <XCircle className="h-3.5 w-3.5 mr-1.5" />
                      Cancel Request
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {confirmCancelReq && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="cancel-req-title"
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-xl border border-border bg-surface p-5 shadow-lg space-y-4">
            <h2 id="cancel-req-title" className="text-base font-semibold text-foreground">
              Cancel connection request?
            </h2>
            <p className="text-xs text-muted-foreground">
              Are you sure you want to cancel your pending request to{' '}
              <span className="font-medium text-foreground">
                {confirmCancelReq.company?.companyName || confirmCancelReq.companyName || 'this company'}
              </span>
              ?
            </p>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={cancelling}
                onClick={() => setConfirmCancelReq(null)}
              >
                Keep Request
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                disabled={cancelling}
                onClick={() => handleCancel(confirmCancelReq.id)}
              >
                {cancelling ? 'Cancelling...' : 'Confirm Cancel'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
