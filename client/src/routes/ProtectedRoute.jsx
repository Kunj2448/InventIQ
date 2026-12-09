import React from 'react';
import { Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth, resolveDefaultRouteForAccessState } from '@/context/AuthContext';
import { formatAccessStateLabel, formatRoleLabel } from '@/utils/accessLabels';
import { ShieldAlert, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';

export function ProtectedRoute({ allowedRoles, allowedAccessStates, requiredPermission }) {
  const { user, accessState, workspace, permissions, loading, isAuthenticated } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center space-y-3">
        <Loader2 className="h-7 w-7 animate-spin text-primary" aria-hidden="true" />
        <p className="text-muted-foreground text-xs font-medium">
          Verifying InventIQ session...
        </p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (allowedAccessStates && allowedAccessStates.length > 0 && accessState) {
    if (!allowedAccessStates.includes(accessState)) {
      const redirectTo =
        location.pathname === '/onboarding/company' && accessState === 'COMPANY_ADMIN_READY'
          ? '/workspace'
          : resolveDefaultRouteForAccessState(accessState);
      if (redirectTo !== location.pathname) {
        return <Navigate to={redirectTo} replace />;
      }
      return (
        <div className="min-h-[70vh] flex flex-col items-center justify-center p-6 text-center">
          <div className="h-12 w-12 rounded-[8px] bg-[var(--iq-destructive-bg)] border border-[var(--iq-destructive-border)] text-destructive flex items-center justify-center mb-4">
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="text-lg font-semibold text-foreground mb-1.5">Access Restricted</h2>
          <p className="text-xs sm:text-sm text-muted-foreground max-w-md mb-5 leading-relaxed">
            Your current account status ({formatAccessStateLabel(accessState)}) cannot access this page.
          </p>
        </div>
      );
    }
  }

  const effectiveRole =
    workspace?.companyRole === 'company_admin'
      ? 'admin'
      : workspace?.companyRole || user?.role;

  if (allowedRoles && allowedRoles.length > 0 && !allowedRoles.includes(effectiveRole) && !allowedRoles.includes(user?.role)) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center p-6 text-center">
        <div className="h-12 w-12 rounded-[8px] bg-[var(--iq-destructive-bg)] border border-[var(--iq-destructive-border)] text-destructive flex items-center justify-center mb-4">
          <ShieldAlert className="h-6 w-6" aria-hidden="true" />
        </div>
        <h2 className="text-lg font-semibold text-foreground mb-1.5">Access Restricted</h2>
        <p className="text-xs sm:text-sm text-muted-foreground max-w-md mb-5 leading-relaxed">
          Your account role (<span className="font-semibold text-foreground">{formatRoleLabel(effectiveRole)}</span>) does not have permission to access this module. Contact your Administrator if you believe this is an error.
        </p>
        <Button type="button" onClick={() => navigate('/dashboard', { replace: true })}>
          Return to Dashboard
        </Button>
      </div>
    );
  }

  if (requiredPermission && Array.isArray(permissions) && !permissions.includes(requiredPermission)) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center p-6 text-center">
        <div className="h-12 w-12 rounded-[8px] bg-[var(--iq-destructive-bg)] border border-[var(--iq-destructive-border)] text-destructive flex items-center justify-center mb-4">
          <ShieldAlert className="h-6 w-6" aria-hidden="true" />
        </div>
        <h2 className="text-lg font-semibold text-foreground mb-1.5">Permission Required</h2>
        <p className="text-xs sm:text-sm text-muted-foreground max-w-md mb-5 leading-relaxed">
          Missing required permission (<span className="font-mono">{requiredPermission}</span>).
        </p>
        <Button type="button" onClick={() => navigate('/dashboard', { replace: true })}>
          Return to Dashboard
        </Button>
      </div>
    );
  }

  return <Outlet />;
}
