import React, { lazy, Suspense } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { AuthLayout } from '@/components/layout/AuthLayout';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { ProtectedRoute } from '@/routes/ProtectedRoute';
import { ACCESS_STATES } from '@/context/AuthContext';
import { AccessStatePlaceholderPage } from '@/pages/auth/AccessStatePlaceholderPage';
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
      </Route>

      {/* Access-State & Account Routes (Phase 5 Foundation) */}
      <Route
        element={
          <ProtectedRoute allowedAccessStates={[ACCESS_STATES.EMAIL_VERIFICATION_REQUIRED]} />
        }
      >
        <Route
          path="/verify-email"
          element={
            <AccessStatePlaceholderPage
              title="Email Verification Required"
              description="Please verify your email address before accessing your InventIQ workspace."
            />
          }
        />
      </Route>

      <Route
        element={
          <ProtectedRoute
            allowedAccessStates={[ACCESS_STATES.MFA_ENROLLMENT_REQUIRED]}
          />
        }
      >
        <Route
          path="/mfa/setup"
          element={
            <AccessStatePlaceholderPage
              title="MFA Enrollment Required"
              description="Platform administration requires TOTP multi-factor authentication setup."
            />
          }
        />
      </Route>

      <Route
        element={
          <ProtectedRoute
            allowedAccessStates={[ACCESS_STATES.MFA_VERIFICATION_REQUIRED]}
          />
        }
      >
        <Route
          path="/mfa/verify"
          element={
            <AccessStatePlaceholderPage
              title="MFA Verification Required"
              description="Enter your TOTP verification code to access the platform console."
            />
          }
        />
      </Route>

      <Route element={<ProtectedRoute allowedAccessStates={[ACCESS_STATES.PLATFORM_READY]} />}>
        <Route
          path="/platform"
          element={
            <AccessStatePlaceholderPage
              title="Super Admin Platform Console"
              description="Platform administration workspace is authenticated and MFA-verified."
            />
          }
        />
      </Route>

      <Route
        element={
          <ProtectedRoute allowedAccessStates={[ACCESS_STATES.COMPANY_ONBOARDING_REQUIRED]} />
        }
      >
        <Route
          path="/onboarding/company"
          element={
            <AccessStatePlaceholderPage
              title="Company Onboarding Required"
              description="Complete your company setup to launch your InventIQ business workspace."
            />
          }
        />
      </Route>

      <Route
        element={
          <ProtectedRoute
            allowedAccessStates={[
              ACCESS_STATES.COMPANY_CONNECTION_REQUIRED,
              ACCESS_STATES.CONNECTION_PENDING,
            ]}
          />
        }
      >
        <Route
          path="/connect"
          element={
            <AccessStatePlaceholderPage
              title="Connect to a Company"
              description="Enter a Company Connection ID or wait for your Company Admin to approve your request."
            />
          }
        />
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
          element={
            <AccessStatePlaceholderPage
              title="Workspace Access Unavailable"
              description="Your company workspace or membership is currently suspended."
            />
          }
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
        <Route path="/workspace" element={<Navigate to="/dashboard" replace />} />
        <Route element={<DashboardLayout />}>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/products" element={<ProductsPage />} />
          <Route path="/pos" element={<POSPage />} />
          <Route path="/sales" element={<SalesPage />} />
          <Route path="/notifications" element={<NotificationsPage />} />

          {/* Admin Only Routes */}
          <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
            <Route path="/products/new" element={<ProductEditorPage />} />
            <Route path="/products/:id/edit" element={<ProductEditorPage />} />
            <Route path="/categories" element={<CategoriesPage />} />
            <Route path="/suppliers" element={<SuppliersPage />} />
            <Route path="/purchases" element={<PurchasesPage />} />
            <Route path="/purchases/new" element={<PurchaseEditorPage />} />
            <Route path="/reports" element={<ReportsPage />} />
            <Route path="/staff" element={<StaffPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/activity-logs" element={<ActivityLogsPage />} />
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
