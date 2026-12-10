import React, { lazy, Suspense } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { AuthLayout } from '@/components/layout/AuthLayout';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { ProtectedRoute } from '@/routes/ProtectedRoute';
import { ACCESS_STATES } from '@/context/AuthContext';
import { AccessStatePlaceholderPage } from '@/pages/auth/AccessStatePlaceholderPage';
import { MfaSetupPage } from '@/pages/auth/MfaSetupPage';
import { MfaVerifyPage } from '@/pages/auth/MfaVerifyPage';
import { PlatformWorkspacePage } from '@/pages/platform/PlatformWorkspacePage';
import { RegisterPage } from '@/pages/auth/RegisterPage';
import { VerifyEmailPage } from '@/pages/auth/VerifyEmailPage';
import { CompanyOnboardingPage } from '@/pages/onboarding/CompanyOnboardingPage';
import { CompanyWorkspacePlaceholderPage } from '@/pages/company/CompanyWorkspacePlaceholderPage';
import { CompanyConnectionRequestsPage } from '@/pages/company/CompanyConnectionRequestsPage';
import { CompanyEmployeesPage } from '@/pages/company/CompanyEmployeesPage';
import { CompanyEmployeeDetailPage } from '@/pages/company/CompanyEmployeeDetailPage';
import { WorkspaceStatusPage } from '@/pages/auth/WorkspaceStatusPage';
import { StaffRestrictedLayout } from '@/components/layout/StaffRestrictedLayout';
import { StaffConnectPage } from '@/pages/staff/StaffConnectPage';
import { StaffWorkspacePlaceholderPage } from '@/pages/staff/StaffWorkspacePlaceholderPage';
import { StaffProfilePage } from '@/pages/staff/StaffProfilePage';
import { StaffSettingsPage } from '@/pages/staff/StaffSettingsPage';
import { NotFoundPage } from '@/components/common/NotFoundPage';
import { RouteLoader } from '@/components/common/RouteLoader';

// Lazily loaded page modules for route-level code splitting
const LoginPage = lazy(() =>
  import('@/pages/auth/LoginPage').then((m) => ({ default: m.LoginPage }))
);
const DashboardPage = lazy(() =>
  import('@/pages/dashboard/DashboardPage').then((m) => ({ default: m.DashboardPage }))
);
const ProductsPage = lazy(() =>
  import('@/pages/products/ProductsPage').then((m) => ({ default: m.ProductsPage }))
);
const ProductEditorPage = lazy(() =>
  import('@/pages/products/ProductEditorPage').then((m) => ({ default: m.ProductEditorPage }))
);
const CategoriesPage = lazy(() =>
  import('@/pages/categories/CategoriesPage').then((m) => ({ default: m.CategoriesPage }))
);
const SuppliersPage = lazy(() =>
  import('@/pages/suppliers/SuppliersPage').then((m) => ({ default: m.SuppliersPage }))
);
const PurchasesPage = lazy(() =>
  import('@/pages/purchases/PurchasesPage').then((m) => ({ default: m.PurchasesPage }))
);
const PurchaseEditorPage = lazy(() =>
  import('@/pages/purchases/PurchaseEditorPage').then((m) => ({ default: m.PurchaseEditorPage }))
);
const SalesPage = lazy(() =>
  import('@/pages/sales/SalesPage').then((m) => ({ default: m.SalesPage }))
);
const POSPage = lazy(() =>
  import('@/pages/pos/POSPage').then((m) => ({ default: m.POSPage }))
);
const ReportsPage = lazy(() =>
  import('@/pages/reports/ReportsPage').then((m) => ({ default: m.ReportsPage }))
);
const StaffPage = lazy(() =>
  import('@/pages/staff/StaffPage').then((m) => ({ default: m.StaffPage }))
);
const SettingsPage = lazy(() =>
  import('@/pages/settings/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);
const NotificationsPage = lazy(() =>
  import('@/pages/notifications/NotificationsPage').then((m) => ({ default: m.NotificationsPage }))
);
const ActivityLogsPage = lazy(() =>
  import('@/pages/activity-logs/ActivityLogsPage').then((m) => ({ default: m.ActivityLogsPage }))
);

const SHOW_DESIGN_SHOWCASE =
  import.meta.env.DEV || import.meta.env.VITE_ENABLE_DESIGN_SHOWCASE === 'true';

const DesignSystemPage = SHOW_DESIGN_SHOWCASE
  ? lazy(() =>
      import('@/pages/dev/DesignSystemPage').then((m) => ({ default: m.DesignSystemPage }))
    )
  : null;

export function AppRoutes() {
  return (
    <Routes>
      {/* Public Auth Routes */}
      <Route element={<AuthLayout />}>
        <Route
          path="/login"
          element={
            <Suspense fallback={<RouteLoader />}>
              <LoginPage />
            </Suspense>
          }
        />
        <Route
          path="/register"
          element={
            <Suspense fallback={<RouteLoader />}>
              <RegisterPage />
            </Suspense>
          }
        />
        <Route
          path="/register/company"
          element={
            <Suspense fallback={<RouteLoader />}>
              <RegisterPage />
            </Suspense>
          }
        />
        <Route
          path="/register/staff"
          element={
            <Suspense fallback={<RouteLoader />}>
              <RegisterPage />
            </Suspense>
          }
        />
      </Route>

      {/* Public or Authenticated Email Verification Route */}
      <Route path="/verify-email" element={<VerifyEmailPage />} />

      {/* Access-State & Account Routes (Phase 5-7 Foundation) */}

      <Route
        element={
          <ProtectedRoute
            allowedAccessStates={[ACCESS_STATES.MFA_ENROLLMENT_REQUIRED]}
          />
        }
      >
        <Route path="/mfa/setup" element={<MfaSetupPage />} />
      </Route>

      <Route
        element={
          <ProtectedRoute
            allowedAccessStates={[ACCESS_STATES.MFA_VERIFICATION_REQUIRED]}
          />
        }
      >
        <Route path="/mfa/verify" element={<MfaVerifyPage />} />
      </Route>

      <Route element={<ProtectedRoute allowedAccessStates={[ACCESS_STATES.PLATFORM_READY]} />}>
        <Route path="/platform" element={<PlatformWorkspacePage />} />
      </Route>

      <Route
        element={
          <ProtectedRoute allowedAccessStates={[ACCESS_STATES.COMPANY_ONBOARDING_REQUIRED]} />
        }
      >
        <Route path="/onboarding/company" element={<CompanyOnboardingPage />} />
      </Route>

      <Route
        element={
          <ProtectedRoute
            allowedAccessStates={[
              ACCESS_STATES.COMPANY_CONNECTION_REQUIRED,
              ACCESS_STATES.CONNECTION_PENDING,
              ACCESS_STATES.STAFF_READY,
              ACCESS_STATES.MEMBERSHIP_SUSPENDED,
              ACCESS_STATES.COMPANY_SUSPENDED,
            ]}
          />
        }
      >
        <Route path="/connect" element={<Navigate to="/staff/connect" replace />} />
        <Route element={<StaffRestrictedLayout />}>
          <Route path="/staff/connect" element={<StaffConnectPage />} />
        </Route>
      </Route>

      <Route
        element={
          <ProtectedRoute
            allowedAccessStates={[
              ACCESS_STATES.COMPANY_CONNECTION_REQUIRED,
              ACCESS_STATES.CONNECTION_PENDING,
              ACCESS_STATES.STAFF_READY,
              ACCESS_STATES.MEMBERSHIP_SUSPENDED,
              ACCESS_STATES.COMPANY_SUSPENDED,
            ]}
          />
        }
      >
        <Route element={<StaffRestrictedLayout />}>
          <Route path="/staff/profile" element={<StaffProfilePage />} />
          <Route path="/staff/settings" element={<StaffSettingsPage />} />
        </Route>
      </Route>

      <Route
        element={
          <ProtectedRoute allowedAccessStates={[ACCESS_STATES.STAFF_READY]} />
        }
      >
        <Route element={<StaffRestrictedLayout />}>
          <Route path="/staff/workspace" element={<StaffWorkspacePlaceholderPage />} />
        </Route>
      </Route>

      <Route
        element={
          <ProtectedRoute
            allowedAccessStates={[
              ACCESS_STATES.COMPANY_SUSPENDED,
              ACCESS_STATES.MEMBERSHIP_SUSPENDED,
              ACCESS_STATES.ACCOUNT_DISABLED,
            ]}
          />
        }
      >
        <Route
          path="/workspace-status"
          element={<WorkspaceStatusPage />}
        />
      </Route>

      <Route element={<ProtectedRoute />}>
        <Route
          path="/account/profile"
          element={
            <AccessStatePlaceholderPage
              title="Account Profile"
              description="Manage your personal InventIQ account profile."
            />
          }
        />
        <Route
          path="/account/settings"
          element={
            <AccessStatePlaceholderPage
              title="Account Settings"
              description="Manage your personal security and session preferences."
            />
          }
        />
      </Route>

      {/* Protected Workspace Routes */}
      <Route
        element={
          <ProtectedRoute
            allowedAccessStates={[
              ACCESS_STATES.COMPANY_ADMIN_READY,
              ACCESS_STATES.STAFF_READY,
            ]}
          />
        }
      >
        <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
          <Route path="/workspace" element={<CompanyWorkspacePlaceholderPage />} />
          <Route path="/company/requests" element={<CompanyConnectionRequestsPage />} />
          <Route path="/company/employees" element={<CompanyEmployeesPage />} />
          <Route path="/company/employees/:membershipId" element={<CompanyEmployeeDetailPage />} />
        </Route>
        <Route element={<DashboardLayout />}>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route element={<ProtectedRoute requiredPermission={['sales:read_own', 'sales:read_all', 'products:read', 'reports:read']} />}>
            <Route path="/dashboard" element={<DashboardPage />} />
          </Route>
          <Route element={<ProtectedRoute requiredPermission="products:read" />}>
            <Route path="/products" element={<ProductsPage />} />
          </Route>
          <Route element={<ProtectedRoute requiredPermission="products:write" />}>
            <Route path="/products/new" element={<ProductEditorPage />} />
            <Route path="/products/:id/edit" element={<ProductEditorPage />} />
          </Route>
          <Route element={<ProtectedRoute requiredPermission={['categories:read', 'categories:write']} />}>
            <Route path="/categories" element={<CategoriesPage />} />
          </Route>
          <Route element={<ProtectedRoute requiredPermission={['suppliers:read', 'suppliers:write']} />}>
            <Route path="/suppliers" element={<SuppliersPage />} />
          </Route>
          <Route element={<ProtectedRoute requiredPermission="pos:operate" />}>
            <Route path="/pos" element={<POSPage />} />
          </Route>
          <Route element={<ProtectedRoute requiredPermission={['sales:read_own', 'sales:read_all']} />}>
            <Route path="/sales" element={<SalesPage />} />
          </Route>
          <Route element={<ProtectedRoute requiredPermission={['purchases:read', 'purchases:write']} />}>
            <Route path="/purchases" element={<PurchasesPage />} />
            <Route path="/purchases/new" element={<PurchaseEditorPage />} />
          </Route>
          <Route element={<ProtectedRoute requiredPermission="reports:read" />}>
            <Route path="/reports" element={<ReportsPage />} />
          </Route>
          <Route element={<ProtectedRoute requiredPermission={['products:read', 'sales:read_own', 'sales:read_all']} />}>
            <Route path="/notifications" element={<NotificationsPage />} />
          </Route>
          <Route element={<ProtectedRoute requiredPermission="settings:manage" />}>
            <Route path="/settings" element={<SettingsPage />} />
          </Route>
          <Route element={<ProtectedRoute requiredPermission="activity_logs:read" />}>
            <Route path="/activity-logs" element={<ActivityLogsPage />} />
          </Route>

          {/* Legacy Staff Route */}
          <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
            <Route path="/staff" element={<StaffPage />} />
          </Route>
        </Route>
      </Route>

      {/* Development-only Design System Showcase */}
      {SHOW_DESIGN_SHOWCASE && DesignSystemPage && (
        <Route
          path="/dev/design-system"
          element={
            <Suspense fallback={<RouteLoader />}>
              <DesignSystemPage />
            </Suspense>
          }
        />
      )}

      {/* 404 Fallback */}
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
