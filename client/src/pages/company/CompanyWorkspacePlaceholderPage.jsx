import React from 'react';
import { Link } from 'react-router-dom';
import { Building2, CheckCircle2, User, LogOut, Users } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { formatAccessStateLabel, formatRoleLabel } from '@/utils/accessLabels';
import { CompanyConnectionIdPanel } from '@/components/company/CompanyConnectionIdPanel';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';

export function CompanyWorkspacePlaceholderPage() {
  const { user, workspace, accessState, logout } = useAuth();

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4 sm:p-6">
      <Card className="w-full max-w-xl border-border bg-surface shadow-[var(--iq-shadow-sm)]">
        <CardHeader className="space-y-1.5">
          <div className="flex items-center gap-2 text-primary">
            <Building2 className="h-5 w-5" aria-hidden="true" />
            <CardTitle className="text-lg font-semibold text-foreground">
              {workspace?.companyName || 'Company Workspace'}
            </CardTitle>
          </div>
          <CardDescription className="text-xs text-muted-foreground">
            Your isolated InventIQ company workspace is active and ready.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="rounded-md border border-border bg-muted/40 p-3 text-xs space-y-1.5">
            <div className="flex justify-between gap-3">
              <span className="text-muted-foreground">Company ID</span>
              <span className="font-mono font-semibold text-foreground">{workspace?.publicCompanyId || '—'}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-muted-foreground">Owner</span>
              <span className="font-medium text-foreground text-right">
                {user?.fullName} ({user?.email})
              </span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-muted-foreground">Role &amp; Status</span>
              <span className="font-medium text-foreground">
                {formatRoleLabel(workspace?.companyRole)} · {formatAccessStateLabel(accessState)}
              </span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-muted-foreground">Onboarding Status</span>
              <span className="inline-flex items-center gap-1 text-primary font-medium">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                Completed
              </span>
            </div>
          </div>

          <CompanyConnectionIdPanel />

          <div className="flex flex-wrap gap-2">
            <Link to="/dashboard">
              <Button type="button" size="sm">
                Open Operations Dashboard
              </Button>
            </Link>
            <Link to="/company/employees">
              <Button type="button" variant="outline" size="sm">
                <Users className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
                Team Employees
              </Button>
            </Link>
            <Link to="/company/requests">
              <Button type="button" variant="outline" size="sm">
                <Users className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
                Team Connection Requests
              </Button>
            </Link>
            <Link to="/account/profile">
              <Button type="button" variant="outline" size="sm">
                <User className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
                Personal Profile
              </Button>
            </Link>
            <Button type="button" variant="outline" size="sm" onClick={logout}>
              <LogOut className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
              Sign Out
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
