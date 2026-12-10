import React from 'react';
import { Link } from 'react-router-dom';
import { Building2, ShieldCheck, Users } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { CompanyConnectionIdPanel } from '@/components/company/CompanyConnectionIdPanel';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';

export function CompanyConnectionIdPage() {
  const { workspace } = useAuth();

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Company Connection ID
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Manage the secret onboarding key used by verified Staff accounts to request access to{' '}
            <span className="font-medium text-foreground">
              {workspace?.companyName || 'your company'}
            </span>
            .
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link to="/company/employees">
            <Button type="button" variant="outline" size="sm">
              <Users className="h-3.5 w-3.5 mr-1.5" />
              Team Employees
            </Button>
          </Link>
          <Link to="/company/requests">
            <Button type="button" variant="outline" size="sm">
              Review Requests
            </Button>
          </Link>
        </div>
      </div>

      <Card className="border-border bg-surface">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold text-foreground flex items-center gap-2">
            <Building2 className="h-4 w-4 text-primary" aria-hidden="true" />
            Company Identity vs. Connection Secret
          </CardTitle>
          <CardDescription className="text-xs text-muted-foreground">
            Your Public Company ID identifies your business directory profile, while the secret
            Connection ID is stored as a cryptographic digest and shown only once upon generation.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="rounded-[6px] border border-border bg-background p-3">
            <div className="text-muted-foreground">Company Name</div>
            <div className="font-semibold text-foreground mt-0.5">
              {workspace?.companyName || '—'}
            </div>
          </div>
          <div className="rounded-[6px] border border-border bg-background p-3">
            <div className="text-muted-foreground">Public Company ID</div>
            <div className="font-mono font-semibold text-foreground mt-0.5">
              {workspace?.publicCompanyId || '—'}
            </div>
          </div>
        </CardContent>
      </Card>

      <CompanyConnectionIdPanel />

      <div className="rounded-[8px] border border-border bg-muted/30 p-3.5 text-xs text-muted-foreground flex items-start gap-2.5">
        <ShieldCheck className="h-4 w-4 text-primary shrink-0 mt-0.5" aria-hidden="true" />
        <span>
          Submitting a valid Connection ID never grants automatic access. Every Staff request must be
          explicitly approved by a Company Admin, and rotating the Connection ID automatically
          invalidates pending requests created with the previous version.
        </span>
      </div>
    </div>
  );
}
