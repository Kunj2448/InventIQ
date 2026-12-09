# InventIQ 3.0 — Staff Access Policy & Restricted Workspace

## 1. Access State Resolution (`accessStates.js`)

Verified Staff accounts without an active company membership resolve deterministically to:
- `COMPANY_CONNECTION_REQUIRED` (or `CONNECTION_PENDING` once connection requests are introduced in Phase 10)
- `workspace: null`
- `permissions: []`

Unverified Staff resolve to `EMAIL_VERIFICATION_REQUIRED`. Disabled/suspended global accounts resolve to `ACCOUNT_DISABLED`.

## 2. Account-Level vs. Tenant Authorization

| Endpoint Group | Required Middleware | Unconnected Staff Access |
| :--- | :--- | :--- |
| `/api/account/profile`, `/api/account/settings`, `/api/account/change-password` | `requireAuthentication`, `requireActiveAccount`, `requireVerifiedEmail` | **Allowed** (strictly scoped to `req.user._id`; Super Admin blocked from `/api/account/change-password`) |
| `/api/dashboard`, `/api/products`, `/api/categories`, `/api/suppliers`, `/api/purchases`, `/api/sales`, `/api/reports`, `/api/staff`, `/api/settings`, `/api/notifications`, `/api/activity-logs` | `protect` / `requireTenantContext` | **Denied (403)** — logged as `UNAUTHORIZED_COMPANY_ACCESS_ATTEMPT` |
| `/api/platform/*` | `requireSuperAdmin` | **Denied (403)** |

## 3. V3 Runtime Fail-Closed Legacy Guard

In [authMiddleware.js](file:///c:/Users/Kunj%20Vaghani/OneDrive/Desktop/InventIQ/server/src/middleware/authMiddleware.js), `enforceWorkspaceOrLegacyGuard` never treats `Company` count (`0` or `1`) as authorization in V3 runtime (`INVENTIQ_RUNTIME_ARCHITECTURE=v3`, `INVENTIQ_STRICT_V3_AUTH=true`, or non-test environments). Unscoped legacy endpoints always fail closed without verified email, active membership, and active company.

## 4. Restricted Frontend Workspace

Routes under `StaffRestrictedLayout` (`COMPANY_CONNECTION_REQUIRED`, `CONNECTION_PENDING`):
- `/staff/connect` (and `/connect` -> `/staff/connect` redirect): displays connection status (`Not connected`) and an honest inactive layout for future Company Connection ID entry.
- `/staff/profile`: view/edit `fullName` and `phone` (read-only verified email; no `employeeId`).
- `/staff/settings`: personal appearance preferences (`light`/`dark`/`system`, `compactView`) stored on `User.personalPreferences`, plus self-service password change (`POST /api/account/change-password`) that revokes all active sessions.

**Future Phases:** Company Connection ID generation/lookup belongs to Phase 9; connection request submission and Company Admin approval belong to Phase 10.
