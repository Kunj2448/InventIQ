# InventIQ 3.0 — Company Admin Architecture

## 1. Access & Routing Flow

```
Login -> Account Verification -> Company Membership Validation -> Company Status Validation -> /dashboard
```

- `resolveDefaultRouteForAccessState(ACCESS_STATES.COMPANY_ADMIN_READY)` in `client/src/context/AuthContext.jsx` routes directly to `/dashboard` (replacing the intermediate `/workspace` landing page).
- Restricted states (`EMAIL_VERIFICATION_REQUIRED`, `COMPANY_ONBOARDING_REQUIRED`, `COMPANY_SUSPENDED`, `MEMBERSHIP_SUSPENDED`, `ACCOUNT_DISABLED`) remain enforced via `ProtectedRoute` and `WorkspaceStatusPage`.
- Every Company Admin operational and team-management page (`/dashboard`, `/products`, `/categories`, `/inventory/ledger`, `/pos`, `/sales`, `/purchases`, `/suppliers`, `/reports`, `/company/employees`, `/company/employees/:membershipId`, `/company/requests`, `/company/connection-id`, `/notifications`, `/activity-logs`, `/settings`, `/account/profile`) renders inside `DashboardLayout` (`Sidebar`, `TopNavbar`, `MobileNavigation`, `CommandPalette`, `ErrorBoundary`).

## 2. Tenant Isolation & Security Boundaries

- **Server-Derived Context:** All `/api/dashboard/*`, `/api/products/*`, `/api/categories/*`, `/api/suppliers/*`, `/api/purchases/*`, `/api/sales/*`, `/api/inventory/*`, `/api/reports/*`, `/api/settings/*`, `/api/notifications/*`, `/api/activity-logs/*`, and `/api/company/*` endpoints derive `companyId` exclusively from verified server-side session and `Membership` records (`requireOperationalAccess` / `requireCompanyAdmin`).
- **Cross-Company & Role Isolation:** Client-supplied `companyId` in query, body, or headers is ignored; cross-company resource references return `403`/`404`; Company Admins cannot access `/platform/*` or `/api/platform/*`; suspended companies and revoked memberships are blocked immediately.
