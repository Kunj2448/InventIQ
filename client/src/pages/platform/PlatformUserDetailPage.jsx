import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, KeyRound, ShieldAlert, CheckCircle2 } from 'lucide-react';
import platformService from '@/services/platformService';
import {
  PlatformStatusBadge,
  AdministrativeConfirmationDialog,
} from '@/components/platform/PlatformComponents';
import { Button } from '@/components/ui/Button';

export function PlatformUserDetailPage() {
  const { userId } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [dialogType, setDialogType] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState('');

  const loadUser = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await platformService.getUserById(userId);
      setData(res?.data || res);
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Failed to load user details.');
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    loadUser();
  }, [loadUser]);

  const handleConfirm = async (reason) => {
    setActionLoading(true);
    setActionError('');
    try {
      if (dialogType === 'suspend') {
        await platformService.suspendUser(userId, reason);
      } else if (dialogType === 'reactivate') {
        await platformService.reactivateUser(userId, reason);
      } else if (dialogType === 'revoke-sessions') {
        await platformService.revokeUserSessions(userId, reason);
      }
      setDialogType(null);
      await loadUser();
    } catch (err) {
      setActionError(err?.response?.data?.message || err?.message || 'Action failed.');
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-sm text-muted-foreground">Loading user...</div>;
  }

  if (error || !data?.user) {
    return (
      <div className="space-y-4">
        <Link
          to="/platform/users"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Users
        </Link>
        <div
          role="alert"
          className="rounded-[8px] border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 p-4 text-sm text-red-700 dark:text-red-300"
        >
          {error || 'User not found.'}
        </div>
      </div>
    );
  }

  const { user, currentMembership, membershipHistory, sessions, securityEvents } = data;
  const isOwner = user.platformRole === 'super_admin';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="space-y-1">
          <Link
            to="/platform/users"
            className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Users
          </Link>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              {user.fullName}
            </h1>
            <PlatformStatusBadge status={user.accountStatus} />
          </div>
          <p className="text-xs text-muted-foreground">{user.email}</p>
        </div>

        {!isOwner && (
          <div className="flex items-center gap-2 flex-wrap">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setActionError('');
                setDialogType('revoke-sessions');
              }}
            >
              <KeyRound className="h-3.5 w-3.5 mr-1.5" />
              Revoke Sessions
            </Button>
            {user.accountStatus === 'active' ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setActionError('');
                  setDialogType('suspend');
                }}
              >
                <ShieldAlert className="h-3.5 w-3.5 mr-1.5 text-red-600" />
                Suspend User
              </Button>
            ) : (
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setActionError('');
                  setDialogType('reactivate');
                }}
              >
                <CheckCircle2 className="h-3.5 w-3.5 mr-1.5" />
                Reactivate User
              </Button>
            )}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="rounded-[8px] border border-border bg-surface p-4 space-y-3">
          <h2 className="text-sm font-semibold text-foreground">Identity Details</h2>
          <dl className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <dt className="text-muted-foreground">Account Type</dt>
              <dd className="text-foreground font-medium mt-0.5">{user.accountType}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Email Verification</dt>
              <dd className="mt-0.5">
                <PlatformStatusBadge
                  status={user.emailVerified ? 'verified' : 'unverified'}
                  label={user.emailVerified ? 'Verified' : 'Unverified'}
                />
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Phone</dt>
              <dd className="text-foreground mt-0.5">{user.phone || '—'}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Last Sign-In</dt>
              <dd className="text-foreground mt-0.5">
                {user.lastLoginAt ? new Date(user.lastLoginAt).toLocaleString() : '—'}
              </dd>
            </div>
          </dl>
        </section>

        <section className="rounded-[8px] border border-border bg-surface p-4 space-y-3">
          <h2 className="text-sm font-semibold text-foreground">Current Company Membership</h2>
          {currentMembership ? (
            <div className="space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Company</span>
                <Link
                  to={`/platform/companies/${currentMembership.companyId}`}
                  className="font-medium text-primary hover:underline"
                >
                  {currentMembership.companyName}
                </Link>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Role</span>
                <span className="text-foreground">{currentMembership.companyRole}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Employee ID</span>
                <span className="font-mono text-foreground">{currentMembership.employeeId}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Designation</span>
                <span className="text-foreground">{currentMembership.designation || '—'}</span>
              </div>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">No active company membership.</p>
          )}
        </section>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="rounded-[8px] border border-border bg-surface overflow-hidden">
          <div className="px-4 py-3 border-b border-border">
            <h2 className="text-sm font-semibold text-foreground">Recent Sessions</h2>
          </div>
          {sessions?.length ? (
            <ul className="divide-y divide-border">
              {sessions.map((s) => (
                <li key={s.id} className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="text-foreground truncate">{s.userAgent || 'Browser Session'}</div>
                    <div className="text-muted-foreground font-mono">
                      {s.ipAddress || '—'} · {new Date(s.createdAt).toLocaleDateString()}
                    </div>
                  </div>
                  <PlatformStatusBadge status={s.status} />
                </li>
              ))}
            </ul>
          ) : (
            <div className="p-6 text-center text-xs text-muted-foreground">No sessions recorded.</div>
          )}
        </section>

        <section className="rounded-[8px] border border-border bg-surface overflow-hidden">
          <div className="px-4 py-3 border-b border-border">
            <h2 className="text-sm font-semibold text-foreground">
              Membership History & Security Events
            </h2>
          </div>
          {membershipHistory?.length || securityEvents?.length ? (
            <ul className="divide-y divide-border">
              {membershipHistory?.map((m) => (
                <li key={m.id} className="px-4 py-2.5 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-medium text-foreground">{m.companyName}</div>
                    <div className="text-muted-foreground">
                      {m.companyRole} · {m.employeeId}
                    </div>
                  </div>
                  <PlatformStatusBadge status={m.status} />
                </li>
              ))}
              {securityEvents?.map((ev) => (
                <li key={ev.id} className="px-4 py-2.5 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-medium text-foreground">{ev.action}</div>
                    <div className="text-muted-foreground">{ev.description}</div>
                  </div>
                  <span className="text-muted-foreground shrink-0">
                    {new Date(ev.createdAt).toLocaleDateString()}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="p-6 text-center text-xs text-muted-foreground">
              No membership history or security events.
            </div>
          )}
        </section>
      </div>

      <AdministrativeConfirmationDialog
        open={Boolean(dialogType)}
        title={
          dialogType === 'suspend'
            ? 'Suspend User Account'
            : dialogType === 'reactivate'
              ? 'Reactivate User Account'
              : 'Revoke All User Sessions'
        }
        description={
          dialogType === 'suspend'
            ? 'All active sessions will be revoked and sign-in will be disabled.'
            : dialogType === 'reactivate'
              ? 'The user will be able to sign in again.'
              : 'All active sessions for this user will be immediately invalidated.'
        }
        confirmLabel="Confirm"
        variant={dialogType === 'reactivate' ? 'primary' : 'danger'}
        requireReason={dialogType === 'suspend'}
        reasonLabel="Reason"
        loading={actionLoading}
        error={actionError}
        onConfirm={handleConfirm}
        onClose={() => setDialogType(null)}
      />
    </div>
  );
}
