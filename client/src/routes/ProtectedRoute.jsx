import React from 'react';
import { Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { formatAccessStateLabel, formatRoleLabel } from '@/utils/accessLabels';
import { ShieldAlert, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';

export function ProtectedRoute({ allowedRoles, allowedAccessStates, requiredPermission }) {
  const { user, accessState, workspace, defaultRoute, hasPermission, loading, isAuthenticated } = useAuth();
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

  if (allowedAccessStates && allowedAccessStates.length > 0) {
    if (!accessState || !allowedAccessStates.includes(accessState)) {
      const redirectTo =
        location.pathname === '/onboarding/company' && accessState === 'COMPANY_ADMIN_READY'
          ? '/workspace'
          : defaultRoute || '/dashboard';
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
    user?.platformRole === 'super_admin'
      ? 'super_admin'
      : workspace?.companyRole === 'company_admin'
        ? 'admin'
        : workspace?.companyRole || (!workspace && !user?.accountType ? user?.role : 'staff');

  const hasAllowedRole =
    allowedRoles &&
    allowedRoles.length > 0 &&
    (allowedRoles.includes(effectiveRole) ||
      (workspace?.companyRole && allowedRoles.includes(workspace.companyRole)));

  if (allowedRoles && allowedRoles.length > 0 && !hasAllowedRole) {
    const fallbackRoute = defaultRoute || '/dashboard';
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center p-6 text-center">
        <div className="h-12 w-12 rounded-[8px] bg-[var(--iq-destructive-bg)] border border-[var(--iq-destructive-border)] text-destructive flex items-center justify-center mb-4">
          <ShieldAlert className="h-6 w-6" aria-hidden="true" />
        </div>
        <h2 className="text-lg font-semibold text-foreground mb-1.5">Access Restricted</h2>
        <p className="text-xs sm:text-sm text-muted-foreground max-w-md mb-5 leading-relaxed">
          Your account role (<span className="font-semibold text-foreground">{formatRoleLabel(effectiveRole)}</span>) does not have permission to access this module. Contact your Administrator if you believe this is an error.
        </p>
        <Button type="button" onClick={() => navigate(fallbackRoute, { replace: true })}>
          Return to Workspace
        </Button>
      </div>
    );
  }

  if (requiredPermission) {
    const requiredList = Array.isArray(requiredPermission)
      ? requiredPermission
      : [requiredPermission];
    const hasRequired = requiredList.some((p) => hasPermission(p));
    if (!hasRequired) {
      const fallbackRoute = defaultRoute || '/dashboard';
      return (
        <div className="min-h-[70vh] flex flex-col items-center justify-center p-6 text-center">
          <div className="h-12 w-12 rounded-[8px] bg-[var(--iq-destructive-bg)] border border-[var(--iq-destructive-border)] text-destructive flex items-center justify-center mb-4">
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="text-lg font-semibold text-foreground mb-1.5">Access Restricted</h2>
          <p className="text-xs sm:text-sm text-muted-foreground max-w-md mb-5 leading-relaxed">
            Missing required permission (<span className="font-mono">{requiredList.join(' or ')}</span>).
          </p>
          <Button type="button" onClick={() => navigate(fallbackRoute, { replace: true })}>
            Return to Workspace
          </Button>
        </div>
      );
    }
  }

  return <Outlet />;
}
