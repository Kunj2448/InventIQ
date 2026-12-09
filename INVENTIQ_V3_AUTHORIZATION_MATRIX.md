# InventIQ 3.0 — Authorization & Security Verification Matrix

## 1. Role & Access-State Matrix

| Actor Category | `platformRole` | `accessState` | Allowed Endpoints | Explicitly Denied |
| :--- | :--- | :--- | :--- | :--- |
| **Super Admin** | `super_admin` | `PLATFORM_READY` | `/api/platform/*`, `/api/auth/mfa/recovery/regenerate`, `/api/auth/mfa/change-password`, `/api/auth/me`, `/api/auth/logout*` | `/api/company/*`, `/api/connections/*`, `/api/onboarding/*`, legacy business routes |
| **Company Admin** | `user` | `COMPANY_ADMIN_READY` | `/api/company/connection-id*`, `/api/company/connection-requests*`, `/api/account/*`, `/api/auth/me`, `/api/auth/logout*` | `/api/platform/*`, foreign company resources, unmigrated legacy business routes |
| **Connected Staff** | `user` | `STAFF_READY` | `/api/connections/requests` (list/detail own), `/api/account/*`, `/api/auth/me`, `/api/auth/logout*` | `/api/company/*`, `/api/platform/*`, `/workspace`, foreign Staff resources, unmigrated legacy business routes |
| **Unconnected / Pending Staff** | `user` | `COMPANY_CONNECTION_REQUIRED`, `CONNECTION_PENDING` | `/api/connections/lookup`, `/api/connections/requests*` (own), `/api/account/*`, `/api/auth/me` | `/staff/workspace`, `/api/company/*`, `/api/platform/*`, all business routes |
| **Suspended / Unverified / Disabled** | Any | `EMAIL_VERIFICATION_REQUIRED`, `MEMBERSHIP_SUSPENDED`, `COMPANY_SUSPENDED`, `ACCOUNT_DISABLED` | Only `/api/auth/email/verify`, `/api/auth/email/resend`, `/api/auth/me`, `/api/auth/logout*` (when active) | All tenant, connection, onboarding, and platform operations |

---

## 2. Verified Security Test Matrix (`v3.phase11.security.test.js` & `Phase11Authorization.test.jsx`)

| Category | Test Range | Key Scenarios Verified | Expected Outcome | Status |
| :--- | :--- | :--- | :--- | :--- |
| **Authentication & Session** | Backend #1–#8 | Missing/malformed/expired JWT, revoked session, `sid` user mismatch, deactivated account, unverified email, Super Admin without MFA | `401` / `403` fail closed | **PASS** |
| **Authorization & Permissions** | Backend #9–#19 | Unconnected Staff, suspended membership, suspended company, missing/unknown/malformed permission, stale JWT role, role/companyId escalation, cross-tier platform/company access | `403` fail closed | **PASS** |
| **Cross-Tenant IDOR & Isolation** | Backend #20–#32 | Foreign company request read/approve/reject (`404`), Staff B cancelling Staff A request (`404`), Product/Sale/Purchase/Setting isolation, cross-company `relationshipValidator`, Notification `dedupKey` isolation, Idempotency key isolation | Isolated / `404` / `403` | **PASS** |
| **Repository, Aggregation & Populate** | Backend #33–#45 | Missing `companyId`, filter `$or`/`$where`/`$function` override, update `$set`/`$unset`/`$rename`/array pipeline, `replaceOne` & `bulkWrite`, `$out`/`$merge`/`$unionWith`/`$graphLookup`/unscoped `$lookup`/`$facet`, string/sensitive `populate`, `User.toJSON`/`Session.toJSON`, invalid ObjectIds | `TenantIsolationError` / `400` / `403` | **PASS** |
| **Staff & Sensitive Fields** | Backend #46–#49 | Staff own-sale scoping, cost/profit field exclusion, immediate membership permission/revocation reflection, natural pending request expiry | Strictly scoped | **PASS** |
| **Concurrency & Freshness** | Backend #50–#55 | Atomic email verify, atomic MFA confirm, concurrent Staff approval vs Company suspension, password-change refresh invalidation, revoked-user idempotency block, strict rate limits | Atomic / Fail closed | **PASS** |
| **Legacy Route Protection** | Backend #56–#60 | Unmigrated `/api/products`, `/api/sales`, `/api/purchases`, `/api/reports/sales`, `/api/dashboard/summary`, `/api/settings`, `/api/notifications`, `/api/activity-logs` blocked for V3 users (even with 0/1 company) & alternate HTTP methods | `403 MULTI_TENANT_LEGACY_BLOCKED` | **PASS** |
| **Frontend Authorization** | Frontend #1–#8 | Consistent Staff approval across AuthContext/sidebar/header/main, live `permissions` display, locale-aware date formatting, `/workspace` blocked for Staff, `/company/requests` & `/platform` blocked for unauthorized roles, `user.role` override denied | `PASS` (8/8) | **PASS** |
