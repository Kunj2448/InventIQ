import React, { useState, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import {
  Building2,
  CheckCircle2,
  ShieldCheck,
  User as UserIcon,
  Settings,
  LogOut,
  AlertCircle,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import authService from '@/services/authService';
import { formatDate } from '@/utils/formatters';
import { formatRoleLabel } from '@/utils/accessLabels';
import { PERMISSION_LABELS } from '@/utils/permissions';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';

export function StaffWorkspacePlaceholderPage() {
  const { user, workspace, permissions, logout, refreshUser } = useAuth();
  const navigate = useNavigate();

  const [leaveOpen, setLeaveOpen] = useState(false);
  const leaveModalRef = useRef(null);
  useFocusTrap(leaveOpen, leaveModalRef, () => setLeaveOpen(false));
  const [currentPassword, setCurrentPassword] = useState('');
  const [leaveReason, setLeaveReason] = useState('');
  const [leaving, setLeaving] = useState(false);
  const [leaveError, setLeaveError] = useState(null);

  const handleLeaveCompany = async (e) => {
    e.preventDefault();
    if (leaving) return;
    setLeaving(true);
    setLeaveError(null);
    try {
      await authService.leaveCompany({
        currentPassword,
        reason: leaveReason,
      });
      setLeaveOpen(false);
      setCurrentPassword('');
      setLeaveReason('');
      await refreshUser();
      navigate('/staff/connect', { replace: true });
    } catch (err) {
      setLeaveError(err.response?.data?.message || 'Unable to leave company.');
    } finally {
      setLeaving(false);
    }
  };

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
            Your assigned company identity, designation, and server-verified permissions.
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
              <span className="text-muted-foreground">Designation</span>
              <span className="font-medium text-foreground">{workspace?.designation || 'Not specified'}</span>
            </div>
            {workspace?.department && (
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">Department</span>
                <span className="font-medium text-foreground">{workspace.department}</span>
              </div>
            )}
            <div className="flex justify-between gap-3">
              <span className="text-muted-foreground">Assigned Role</span>
              <span className="font-medium text-foreground">{formatRoleLabel(workspace?.companyRole)}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-muted-foreground">Joined Date</span>
              <span className="text-foreground">
                {workspace?.joinedAt ? formatDate(workspace.joinedAt) : '—'}
              </span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-muted-foreground">Membership Status</span>
              <span className="text-primary font-medium">Active</span>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <ShieldCheck className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              <span>Assigned &amp; Effective Permissions</span>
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
            <p className="text-[11px] text-muted-foreground">
              Your effective permissions are enforced server-side across all authorized company operations.
            </p>
          </div>

          <div className="flex flex-wrap gap-2 pt-2">
            {(permissions || []).some((p) =>
              ['products:read', 'pos:operate', 'sales:read_own', 'sales:read_all', 'reports:read'].includes(p)
            ) && (
              <Link
                to={
                  permissions.includes('sales:read_own') || permissions.includes('sales:read_all') || permissions.includes('products:read')
                    ? '/dashboard'
                    : permissions.includes('pos:operate')
                      ? '/pos'
                      : '/reports'
                }
              >
                <Button type="button" size="sm">
                  Open Company Operations
                </Button>
              </Link>
            )}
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

      {/* Membership Settings / Voluntary Departure */}
      <Card className="border-border bg-surface shadow-[var(--iq-shadow-sm)]">
        <CardHeader className="space-y-1">
          <CardTitle className="text-sm font-semibold text-foreground">
            Membership Settings
          </CardTitle>
          <CardDescription className="text-xs text-muted-foreground">
            Leave your current company workspace if you are no longer employed here. Your personal InventIQ account remains active.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            onClick={() => setLeaveOpen(true)}
          >
            Leave Company
          </Button>
        </CardContent>
      </Card>

      {leaveOpen && (
        <div ref={leaveModalRef} role="dialog" aria-modal="true" aria-labelledby="leave-company-title" className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <Card className="w-full max-w-md border-border bg-surface shadow-lg">
            <CardHeader>
              <CardTitle id="leave-company-title" className="text-base font-semibold text-foreground">
                Leave {workspace?.companyName || 'Company'}
              </CardTitle>
              <CardDescription className="text-xs text-muted-foreground leading-relaxed">
                Leaving removes your company workspace access immediately. Existing company records remain intact, your personal InventIQ account stays active, and rejoining later requires a new approved connection request.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleLeaveCompany} className="space-y-3.5">
                {leaveError && (
                  <div role="alert" className="p-2.5 rounded bg-[var(--iq-destructive-bg)] border border-[var(--iq-destructive-border)] text-[var(--iq-destructive)] text-xs flex items-center gap-2">
                    <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{leaveError}</span>
                  </div>
                )}
                <div className="space-y-1.5">
                  <label htmlFor="leave-current-password" className="text-xs font-medium text-foreground">
                    Confirm Current Password
                  </label>
                  <Input
                    id="leave-current-password"
                    type="password"
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Enter your password"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="leave-reason" className="text-xs font-medium text-foreground">
                    Reason (Optional)
                  </label>
                  <Input
                    id="leave-reason"
                    maxLength={300}
                    value={leaveReason}
                    onChange={(e) => setLeaveReason(e.target.value)}
                    placeholder="Optional note"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-1">
                  <Button type="button" variant="outline" size="sm" onClick={() => setLeaveOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" variant="destructive" size="sm" disabled={leaving || !currentPassword}>
                    {leaving ? 'Leaving...' : 'Confirm Leave Company'}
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
