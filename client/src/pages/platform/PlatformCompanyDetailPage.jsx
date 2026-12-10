import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Building2, ShieldAlert, CheckCircle2 } from 'lucide-react';
import platformService from '@/services/platformService';
import {
  PlatformStatusBadge,
  AdministrativeConfirmationDialog,
} from '@/components/platform/PlatformComponents';
import { Button } from '@/components/ui/Button';

export function PlatformCompanyDetailPage() {
  const { companyId } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [dialogType, setDialogType] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState('');

  const loadCompany = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await platformService.getCompanyById(companyId);
      setData(res?.data || res);
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Unable to load company details.');
    } finally {
      setLoading(false);
    }
  }, [companyId]);

  useEffect(() => {
    loadCompany();
  }, [loadCompany]);

  const handleConfirm = async (reason, extra = {}) => {
    setActionLoading(true);
    setActionError('');
    try {
      if (dialogType === 'suspend') {
        await platformService.suspendCompany(companyId, reason, extra);
      } else {
        await platformService.reactivateCompany(companyId, reason);
      }
      setDialogType(null);
      await loadCompany();
    } catch (err) {
      setActionError(err?.response?.data?.message || err?.message || 'Action failed.');
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-sm text-muted-foreground">Loading company...</div>;
  }

  if (error || !data?.company) {
    return (
      <div className="space-y-4">
        <Link
          to="/platform/companies"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Companies
        </Link>
        <div
          role="alert"
          className="rounded-[8px] border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 p-4 text-sm text-red-700 dark:text-red-300"
        >
          {error || 'Company not found.'}
        </div>
      </div>
    );
  }

  const { company, owner, membershipSummary, auditHistory } = data;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="space-y-1">
          <Link
            to="/platform/companies"
            className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Companies
          </Link>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              {company.companyName}
            </h1>
            <PlatformStatusBadge status={company.status} />
          </div>
          <p className="text-xs text-muted-foreground font-mono">
            Public ID: {company.publicCompanyId}
          </p>
        </div>

        <div>
          {company.status === 'active' ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setActionError('');
                setDialogType('suspend');
              }}
            >
              <ShieldAlert className="h-4 w-4 mr-1.5 text-red-600" />
              Suspend Company
            </Button>
          ) : company.status === 'suspended' ? (
            <Button
              type="button"
              onClick={() => {
                setActionError('');
                setDialogType('reactivate');
              }}
            >
              <CheckCircle2 className="h-4 w-4 mr-1.5" />
              Reactivate Company
            </Button>
          ) : null}
        </div>
      </div>

      {/* Metadata & Privacy Notice */}
      <div className="rounded-[8px] border border-border bg-muted/30 px-4 py-2.5 text-xs text-muted-foreground flex items-center gap-2">
        <Building2 className="h-4 w-4 shrink-0 text-primary" />
        <span>
          Platform isolation active: only company profile, ownership metadata, and membership counts
          are displayed. Confidential business inventory, sales, and financial records remain private.
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <section className="lg:col-span-2 rounded-[8px] border border-border bg-surface p-4 space-y-3">
          <h2 className="text-sm font-semibold text-foreground">Company Profile</h2>
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <dt className="text-muted-foreground">Legal Name</dt>
              <dd className="text-foreground font-medium mt-0.5">
                {company.legalBusinessName || company.companyName}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Business Category</dt>
              <dd className="text-foreground font-medium mt-0.5">
                {company.businessCategory || '—'}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Business Email</dt>
              <dd className="text-foreground font-medium mt-0.5">{company.businessEmail || '—'}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Business Phone</dt>
              <dd className="text-foreground font-medium mt-0.5">{company.businessPhone || '—'}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">GSTIN</dt>
              <dd className="text-foreground font-mono mt-0.5">{company.gstNumber || '—'}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Registered At</dt>
              <dd className="text-foreground mt-0.5">
                {new Date(company.createdAt).toLocaleString()}
              </dd>
            </div>
          </dl>
          {company.status === 'suspended' && company.suspendedReason && (
            <div className="rounded-[6px] border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 p-3 text-xs text-red-700 dark:text-red-300">
              <strong>Suspension Reason:</strong> {company.suspendedReason}
            </div>
          )}
        </section>

        <section className="rounded-[8px] border border-border bg-surface p-4 space-y-3">
          <h2 className="text-sm font-semibold text-foreground">Owner & Membership Summary</h2>
          {owner ? (
            <div className="p-3 rounded-[6px] border border-border bg-background space-y-1 text-xs">
              <div className="font-semibold text-foreground">{owner.fullName}</div>
              <div className="text-muted-foreground">{owner.email}</div>
              <div className="pt-1 flex items-center justify-between">
                <PlatformStatusBadge status={owner.accountStatus} />
                <Link to={`/platform/users/${owner.id}`} className="text-primary hover:underline">
                  View User
                </Link>
              </div>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">No owner record linked.</p>
          )}
          <div className="space-y-1.5 text-xs pt-2 border-t border-border">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Total Memberships</span>
              <span className="font-mono text-foreground">{membershipSummary?.totalMemberships ?? 0}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Active Staff</span>
              <span className="font-mono text-foreground">{membershipSummary?.activeEmployees ?? 0}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Suspended Staff</span>
              <span className="font-mono text-foreground">{membershipSummary?.suspendedEmployees ?? 0}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Pending Requests</span>
              <span className="font-mono text-foreground">
                {membershipSummary?.pendingConnectionRequests ?? 0}
              </span>
            </div>
          </div>
        </section>
      </div>

      {/* Audit History */}
      <section className="rounded-[8px] border border-border bg-surface overflow-hidden">
        <div className="px-4 py-3 border-b border-border">
          <h2 className="text-sm font-semibold text-foreground">Platform Audit History</h2>
        </div>
        {auditHistory?.length ? (
          <ul className="divide-y divide-border">
            {auditHistory.map((item) => (
              <li key={item.id} className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-medium text-foreground">{item.action}</div>
                  <div className="text-muted-foreground">
                    By {item.actorName}
                    {item.metadata?.reason ? ` — ${item.metadata.reason}` : ''}
                  </div>
                </div>
                <span className="text-muted-foreground shrink-0">
                  {new Date(item.createdAt).toLocaleString()}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <div className="p-6 text-center text-xs text-muted-foreground">
            No platform audit events recorded for this company.
          </div>
        )}
      </section>

      <AdministrativeConfirmationDialog
        open={Boolean(dialogType)}
        title={dialogType === 'suspend' ? 'Suspend Company Workspace' : 'Reactivate Company Workspace'}
        description={
          dialogType === 'suspend'
            ? 'All active workspace sessions for this company will be cleared immediately. Existing inventory and accounting data remain intact.'
            : 'Company members will regain workspace access according to their membership status.'
        }
        confirmLabel={dialogType === 'suspend' ? 'Confirm Suspension' : 'Confirm Reactivation'}
        variant={dialogType === 'suspend' ? 'danger' : 'primary'}
        requireReason={dialogType === 'suspend'}
        showReasonCategory={dialogType === 'suspend'}
        showInternalNote={dialogType === 'suspend'}
        reasonLabel="Reason"
        loading={actionLoading}
        error={actionError}
        onConfirm={handleConfirm}
        onClose={() => setDialogType(null)}
      />
    </div>
  );
}
