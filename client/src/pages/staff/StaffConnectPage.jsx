import React from 'react';
import { Link } from 'react-router-dom';
import { Link2, Building2, UserCheck, ShieldCheck, ArrowRight } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';

export function StaffConnectPage() {
  const { user } = useAuth();
  const displayName = user?.fullName || user?.name || 'Team Member';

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
        <span className="inline-flex items-center self-start gap-2 px-3 py-1.5 rounded-[6px] border border-border bg-surface text-xs font-medium text-amber-800 dark:text-amber-400">
          <span className="h-2 w-2 rounded-full bg-amber-500" aria-hidden="true" />
          Connection Status: Not connected
        </span>
      </div>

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
          <div className="space-y-2">
            <label htmlFor="connection-id-preview" className="block text-xs font-medium text-foreground">
              Company Connection ID
            </label>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <Input
                id="connection-id-preview"
                value=""
                placeholder="Ask your administrator for your Company Connection ID"
                disabled
                readOnly
                aria-describedby="connection-id-helper"
                className="font-mono text-xs"
              />
              <Button type="button" disabled className="shrink-0">
                Request Connection
              </Button>
            </div>
            <p id="connection-id-helper" className="text-xs text-muted-foreground">
              Company Connection ID submission is currently unavailable until your company administrator enables team invitations.
            </p>
          </div>
        </CardContent>
      </Card>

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
