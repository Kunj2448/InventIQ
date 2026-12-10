import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ShieldAlert, User as UserIcon, Settings, LogOut, RefreshCw, Building2 } from 'lucide-react';
import { useAuth, ACCESS_STATES } from '@/context/AuthContext';
import { formatDateTime } from '@/utils/formatters';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';

export function WorkspaceStatusPage() {
  const { accessState, membershipContext, logout, refreshUser } = useAuth();
  const [refreshing, setRefreshing] = useState(false);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refreshUser();
    } finally {
      setRefreshing(false);
    }
  };

  const isSuspendedMembership = accessState === ACCESS_STATES.MEMBERSHIP_SUSPENDED;
  const isSuspendedCompany = accessState === ACCESS_STATES.COMPANY_SUSPENDED;

  const title = isSuspendedMembership
    ? 'Company Membership Suspended'
    : isSuspendedCompany
      ? 'Workspace Access Unavailable'
      : 'Account Access Disabled';

  const description = isSuspendedMembership
    ? 'Your company workspace access has been temporarily suspended by a Company Administrator. Your personal InventIQ account remains active.'
    : isSuspendedCompany
      ? 'Your company workspace is temporarily unavailable. Your account remains active, but company operations are restricted until the workspace is restored.'
      : 'Your InventIQ account is currently deactivated. Please contact support for assistance.';

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4 sm:p-6">
      <Card className="w-full max-w-lg border-border bg-surface shadow-[var(--iq-shadow-sm)]">
        <CardHeader className="space-y-2">
          <div className="h-10 w-10 rounded-[8px] bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-400 flex items-center justify-center">
            <ShieldAlert className="h-5 w-5" aria-hidden="true" />
          </div>
          <CardTitle className="text-lg font-semibold text-foreground">{title}</CardTitle>
          <CardDescription className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
            {description}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {isSuspendedCompany && (
            <div className="rounded-md border border-border bg-muted/40 p-3.5 text-xs space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground flex items-center gap-1.5">
                  <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Company
                </span>
                <span className="font-semibold text-foreground">
                  {membershipContext?.companyName || 'Assigned Company'}
                </span>
              </div>
              {membershipContext?.publicCompanyId && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Public Company ID</span>
                  <span className="font-mono text-foreground">{membershipContext.publicCompanyId}</span>
                </div>
              )}
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Workspace Status</span>
                <span className="px-2 py-0.5 rounded border border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-400 font-medium">
                  Suspended
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Suspension Date</span>
                <span className="text-foreground">
                  {membershipContext?.companySuspendedAt
                    ? formatDateTime(membershipContext.companySuspendedAt)
                    : '—'}
                </span>
              </div>
              {membershipContext?.companySuspendedReason && (
                <div className="pt-1 border-t border-border">
                  <span className="text-muted-foreground block mb-1">Reason Provided</span>
                  <p className="text-foreground bg-background p-2 rounded border border-border">
                    {membershipContext.companySuspendedReason}
                  </p>
                </div>
              )}
              <p className="text-[11px] text-muted-foreground pt-1">
                Need help? Review your personal notifications or contact InventIQ platform support.
              </p>
            </div>
          )}

          {isSuspendedMembership && (
            <div className="rounded-md border border-border bg-muted/40 p-3.5 text-xs space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground flex items-center gap-1.5">
                  <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Company
                </span>
                <span className="font-semibold text-foreground">
                  {membershipContext?.companyName || 'Assigned Company'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Membership Status</span>
                <span className="px-2 py-0.5 rounded border border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-400 font-medium">
                  Suspended
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Suspension Date</span>
                <span className="text-foreground">
                  {membershipContext?.suspendedAt ? formatDateTime(membershipContext.suspendedAt) : '—'}
                </span>
              </div>
              {membershipContext?.suspensionReason && (
                <div className="pt-1 border-t border-border">
                  <span className="text-muted-foreground block mb-1">Reason Provided</span>
                  <p className="text-foreground bg-background p-2 rounded border border-border">
                    {membershipContext.suspensionReason}
                  </p>
                </div>
              )}
              <p className="text-[11px] text-muted-foreground pt-1">
                Contact your Company Admin if you believe this suspension should be reviewed or reactivated.
              </p>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" onClick={handleRefresh} disabled={refreshing}>
              <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
              Refresh Status
            </Button>
            {accessState !== ACCESS_STATES.ACCOUNT_DISABLED && (
              <>
                <Link to="/staff/profile">
                  <Button type="button" variant="outline" size="sm">
                    <UserIcon className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
                    Personal Profile
                  </Button>
                </Link>
                <Link to="/staff/settings">
                  <Button type="button" variant="outline" size="sm">
                    <Settings className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
                    Personal Settings
                  </Button>
                </Link>
              </>
            )}
            <Button type="button" size="sm" onClick={logout}>
              <LogOut className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
              Sign Out
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
