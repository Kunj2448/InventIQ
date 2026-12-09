import React from 'react';
import { Link } from 'react-router-dom';
import { Building2, CheckCircle2, ShieldCheck, User as UserIcon, Settings, LogOut } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { formatRoleLabel } from '@/utils/accessLabels';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';

const PERMISSION_LABELS = {
  'products:read': 'View Products',
  'products:write': 'Manage Products',
  'categories:read': 'View Categories',
  'categories:write': 'Manage Categories',
  'suppliers:read': 'View Suppliers',
  'suppliers:write': 'Manage Suppliers',
  'pos:operate': 'Operate Point of Sale',
  'sales:read_own': 'View Own Sales',
  'sales:read_all': 'View All Sales',
  'purchases:read': 'View Purchases',
  'purchases:write': 'Manage Purchases',
  'reports:read': 'View Reports',
  'settings:manage': 'Manage Company Settings',
  'staff:manage': 'Manage Staff & Requests',
  'inventory:adjust': 'Adjust Inventory Stock',
};

export function StaffWorkspacePlaceholderPage() {
  const { user, workspace, permissions, logout } = useAuth();

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-foreground tracking-tight">
            {workspace?.companyName || 'Company Workspace'}
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground mt-1">
            Welcome, <span className="font-medium text-foreground">{user?.fullName || user?.name}</span>. Your company membership is active.
          </p>
        </div>
        <span className="inline-flex items-center self-start gap-2 px-3 py-1.5 rounded-[6px] border border-primary/30 bg-primary/10 text-xs font-medium text-primary">
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          Connected
        </span>
      </div>

      <Card className="border-border bg-surface shadow-[var(--iq-shadow-sm)]">
        <CardHeader className="space-y-1.5">
          <div className="flex items-center gap-2 text-primary">
            <Building2 className="h-4 w-4" aria-hidden="true" />
            <CardTitle className="text-base font-semibold text-foreground">
              Membership Summary
            </CardTitle>
          </div>
          <CardDescription className="text-xs text-muted-foreground">
            Your assigned company identity and least-privilege permissions.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="rounded-md border border-border bg-muted/40 p-3 text-xs space-y-2">
            <div className="flex justify-between gap-3">
              <span className="text-muted-foreground">Company</span>
              <span className="font-semibold text-foreground">{workspace?.companyName || '—'}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-muted-foreground">Staff Name</span>
              <span className="font-medium text-foreground">{user?.fullName || user?.name}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-muted-foreground">Employee ID</span>
              <span data-testid="assigned-employee-id" className="font-mono font-semibold text-foreground">
                {workspace?.employeeId || '—'}
              </span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-muted-foreground">Assigned Role</span>
              <span className="font-medium text-foreground">{formatRoleLabel(workspace?.companyRole)}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-muted-foreground">Membership Status</span>
              <span className="text-primary font-medium">Active</span>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <ShieldCheck className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              <span>Assigned Permissions</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {(permissions || []).map((perm) => (
                <span
                  key={perm}
                  className="px-2.5 py-1 rounded-[5px] border border-border bg-background text-xs text-foreground"
                >
                  {PERMISSION_LABELS[perm] || perm}
                </span>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-2 pt-2">
            <Link to="/staff/profile">
              <Button type="button" variant="outline" size="sm">
                <UserIcon className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
                My Profile
              </Button>
            </Link>
            <Link to="/staff/settings">
              <Button type="button" variant="outline" size="sm">
                <Settings className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
                Settings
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
