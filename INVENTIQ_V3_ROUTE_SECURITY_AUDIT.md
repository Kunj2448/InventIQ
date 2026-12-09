# InventIQ 3.0 — Complete Backend Route Security Audit

## 1. Classification Legend

1. **Public** — Unauthenticated entrypoints (CSRF, login, public registration, email verification, refresh, logout).
2. **Personal account** — Authenticated user personal profile, settings, and password management (requires verified email, no company required).
3. **Platform administration** — Super Admin platform security & status (requires `super_admin` + completed MFA).
4. **Company onboarding** — Verified Company Admin initial workspace creation.
5. **Unconnected Staff** — Verified Staff Connection ID lookup and own connection request lifecycle.
6. **Company administration** — Active Company Admin tenant management (`requireTenantContext`, `requireCompanyAdmin`).
7. **Connected Staff** — Connected Staff workspace actions (`STAFF_READY`).
8. **Disabled legacy business endpoint** — Unmigrated v2.0 business endpoints blocked (`403 MULTI_TENANT_LEGACY_BLOCKED`) in V3 runtime regardless of company count; scheduled for Phase 13 migration.
9. **Operational health endpoint** — Liveness/readiness probes.

---

## 2. Complete Backend Route Inventory

| Prefix / Route | Methods | Category | Middleware / Guard | V3 Status |
| :--- | :--- | :--- | :--- | :--- |
| `/api/health`, `/api/health/ready`, `/api/health/live` | `GET` | 9. Operational health | Public | Operational |
| `/api/auth/csrf` | `GET` | 1. Public | Public | Operational |
| `/api/auth/register/company-admin`, `/api/auth/register/staff` | `POST` | 1. Public | `registrationLimiter`, strict Zod `.strict()` | Operational |
| `/api/auth/email/verify`, `/api/auth/email/resend` | `POST` | 1. Public | `authLimiter` / `registrationLimiter`, Zod | Operational |
| `/api/auth/login`, `/api/auth/refresh`, `/api/auth/logout` | `POST` | 1. Public | `authLimiter`, CSRF / Origin | Operational |
| `/api/auth/logout-all`, `/api/auth/me` | `POST`, `GET` | 2. Personal account | `requireAuthentication`, `requireActiveAccount` | Operational |
| `/api/auth/mfa/setup`, `/api/auth/mfa/setup/confirm`, `/api/auth/mfa/verify`, `/api/auth/mfa/recovery` | `POST` | 3. Platform administration (pre-MFA) | `mfaLimiter`, `requireAuthentication`, `requireActiveAccount` | Operational |
| `/api/auth/mfa/recovery/regenerate`, `/api/auth/mfa/change-password` | `POST` | 3. Platform administration | `mfaLimiter`, `requireAuthentication`, `requireActiveAccount`, `requireSuperAdmin` | Operational |
| `/api/platform/me`, `/api/platform/security/status` | `GET` | 3. Platform administration | `requireAuthentication`, `requireActiveAccount`, `requireSuperAdmin` | Operational |
| `/api/account/profile`, `/api/account/settings`, `/api/account/change-password` | `GET`, `PATCH`, `POST` | 2. Personal account | `requireAuthentication`, `requireActiveAccount`, `requireVerifiedEmail`, Zod | Operational |
| `/api/onboarding/company` | `POST` | 4. Company onboarding | `onboardingLimiter`, `requireAuthentication`, `requireActiveAccount`, `requireVerifiedEmail`, `requireAccessState` | Operational |
| `/api/connections/lookup` | `POST` | 5. Unconnected Staff | `connectionLookupLimiter`, `requireAuthentication`, `requireActiveAccount`, `requireVerifiedEmail`, `requireAccessState(COMPANY_CONNECTION_REQUIRED)` | Operational |
| `/api/connections/requests`, `/api/connections/requests/:requestId`, `/api/connections/requests/:requestId/cancel` | `GET`, `POST` | 5. Unconnected Staff (and `STAFF_READY` read) | `requireAuthentication`, `requireActiveAccount`, `requireVerifiedEmail`, `validateObjectIdParam`, `requireAccessState` | Operational |
| `/api/company/connection-id`, `/generate`, `/rotate`, `/revoke` | `GET`, `POST` | 6. Company administration | `requireTenantContext`, `requireCompanyAdmin` | Operational |
| `/api/company/connection-requests`, `/:requestId`, `/:requestId/approve`, `/:requestId/reject` | `GET`, `POST` | 6. Company administration | `requireTenantContext`, `requireCompanyAdmin`, `validateObjectIdParam`, Zod | Operational |
| `/api/auth/register` | `POST` | 8. Disabled legacy endpoint | `protect`, `authorize('admin')` -> blocked in V3 runtime | Intentionally disabled in V3 |
| `/api/products*` | `GET`, `POST`, `PUT`, `PATCH`, `DELETE` | 8. Disabled legacy endpoint | `protect` -> `enforceWorkspaceOrLegacyGuard` | Intentionally disabled in V3 (Phase 13) |
| `/api/categories*` | `GET`, `POST`, `PUT`, `DELETE` | 8. Disabled legacy endpoint | `protect` -> `enforceWorkspaceOrLegacyGuard` | Intentionally disabled in V3 (Phase 13) |
| `/api/suppliers*` | `GET`, `POST`, `PUT`, `DELETE` | 8. Disabled legacy endpoint | `protect` -> `enforceWorkspaceOrLegacyGuard` | Intentionally disabled in V3 (Phase 13) |
| `/api/purchases*` | `GET`, `POST`, `PUT`, `DELETE` | 8. Disabled legacy endpoint | `protect` -> `enforceWorkspaceOrLegacyGuard` | Intentionally disabled in V3 (Phase 13) |
| `/api/sales*` | `GET`, `POST`, `PUT`, `DELETE` | 8. Disabled legacy endpoint | `protect` -> `enforceWorkspaceOrLegacyGuard` | Intentionally disabled in V3 (Phase 13) |
| `/api/inventory/ledger` | `GET` | 8. Disabled legacy endpoint | `protect` -> `enforceWorkspaceOrLegacyGuard` | Intentionally disabled in V3 (Phase 13) |
| `/api/reports/*` | `GET` | 8. Disabled legacy endpoint | `protect` -> `enforceWorkspaceOrLegacyGuard` | Intentionally disabled in V3 (Phase 13) |
| `/api/dashboard/summary` | `GET` | 8. Disabled legacy endpoint | `protect` -> `enforceWorkspaceOrLegacyGuard` | Intentionally disabled in V3 (Phase 13) |
| `/api/staff*` | `GET`, `POST`, `PUT`, `DELETE` | 8. Disabled legacy endpoint | `protect` -> `enforceWorkspaceOrLegacyGuard` | Intentionally disabled in V3 (Phase 12/13) |
| `/api/settings*` | `GET`, `PUT` | 8. Disabled legacy endpoint | `protect` -> `enforceWorkspaceOrLegacyGuard` | Intentionally disabled in V3 (Phase 13) |
| `/api/notifications*` | `GET`, `PUT`, `DELETE` | 8. Disabled legacy endpoint | `protect` -> `enforceWorkspaceOrLegacyGuard` | Intentionally disabled in V3 (Phase 13) |
| `/api/activity-logs` | `GET` | 8. Disabled legacy endpoint | `protect` -> `enforceWorkspaceOrLegacyGuard` | Intentionally disabled in V3 (Phase 13) |
