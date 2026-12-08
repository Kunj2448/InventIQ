# InventIQ 3.0 — Authorization Middleware & API Access Policy Matrix

## 1. Reusable Authorization Middleware (`server/src/middleware/authMiddleware.js`)

| Middleware | Enforces | Failure Status & Code |
|---|---|---|
| `requireAuthentication` | HS256 JWT (`iss`, `aud`, `type=access`), revocable `Session`, `passwordChangedAt`, DB `resolveAuthContext` | `401 AUTH_TOKEN_MISSING / INVALID_TOKEN / SESSION_REVOKED_OR_EXPIRED` |
| `requireActiveAccount` | `user.isActive && user.accountStatus !== 'suspended'` | `403 ACCOUNT_DISABLED` |
| `requireVerifiedEmail` | `Boolean(user.emailVerifiedAt)` | `403 EMAIL_VERIFICATION_REQUIRED` |
| `requireCompletedMFA` | `super_admin` requires `mfaEnabled` and `session.mfaVerified` | `403 MFA_ENROLLMENT_REQUIRED / MFA_VERIFICATION_REQUIRED` |
| `requireSuperAdmin` | `platformRole === 'super_admin'` + `requireCompletedMFA` | `403 PLATFORM_ACCESS_DENIED` |
| `requireActiveMembership` | Active `Membership` (blocks unconnected, pending, suspended, revoked) | `403 <accessState>` |
| `requireActiveCompany` | `companyStatus === 'active'` (overrides active membership if suspended) | `403 COMPANY_SUSPENDED / COMPANY_CONTEXT_REQUIRED` |
| `requireCompanyAdmin` | `companyRole === 'company_admin'` | `403 COMPANY_ADMIN_REQUIRED` |
| `requirePermission(key)` | `PERMISSION_SET.has(key)` and `permissions.includes(key)` | `403 UNKNOWN_PERMISSION / PERMISSION_DENIED` |
| `requireTenantContext` | Composite: Auth → ActiveAccount → VerifiedEmail → ActiveMembership → ActiveCompany | `401 / 403` |
| `requireAccessState(...states)` | Exact `accessState` allowlist | `403 <accessState>` |

---

## 2. API Access Policy Matrix

| Route Group | Required Middleware Order | Allowed Access States |
|---|---|---|
| **Public Auth** (`/api/auth/login`, `/refresh`, `/logout`, `/csrf`) | Rate limiter + CSRF (state-changing) | Public / Cookie-authenticated |
| **Account Self-Service** (`/api/auth/me`, `/logout-all`, `/account/*`) | `requireAuthentication` → `requireActiveAccount` | All authenticated active states |
| **Email Verification** (Phases 7–8) | `requireAuthentication` → `requireActiveAccount` → `requireAccessState('EMAIL_VERIFICATION_REQUIRED')` | `EMAIL_VERIFICATION_REQUIRED` |
| **MFA Setup / Verify** (Phase 6) | `requireAuthentication` → `requireActiveAccount` | `MFA_ENROLLMENT_REQUIRED`, `MFA_VERIFICATION_REQUIRED` |
| **Platform Super Admin** (`/api/platform/*`) | `requireAuthentication` → `requireActiveAccount` → `requireSuperAdmin` | `PLATFORM_READY` |
| **Company Onboarding** (`/api/onboarding/*`, Phase 7) | `requireAuthentication` → `requireActiveAccount` → `requireVerifiedEmail` | `COMPANY_ONBOARDING_REQUIRED` |
| **Staff Connection** (`/api/connections/*`, Phase 9) | `requireAuthentication` → `requireActiveAccount` → `requireVerifiedEmail` | `COMPANY_CONNECTION_REQUIRED`, `CONNECTION_PENDING` |
| **Company Business Modules** (`/api/products`, `/sales`, `/purchases`, etc.) | `...requireTenantContext` → `requireCompanyAdmin` / `requirePermission(key)` | `COMPANY_ADMIN_READY`, `STAFF_READY` |

---

## 3. Frontend Route Architecture (`client/src/routes/AppRoutes.jsx`)

| Route | Allowed Access States | Role / Notes |
|---|---|---|
| `/login` | Public | Redirects post-login by `accessState` |
| `/verify-email` | `EMAIL_VERIFICATION_REQUIRED` | Placeholder ready for Phase 8 |
| `/mfa/setup`, `/mfa/verify` | `MFA_ENROLLMENT_REQUIRED`, `MFA_VERIFICATION_REQUIRED` | Placeholders ready for Phase 6 |
| `/platform` | `PLATFORM_READY` | Super Admin only |
| `/onboarding/company` | `COMPANY_ONBOARDING_REQUIRED` | Unconnected Company Admin |
| `/connect` | `COMPANY_CONNECTION_REQUIRED`, `CONNECTION_PENDING` | Unconnected / Pending Staff |
| `/workspace-status` | `COMPANY_SUSPENDED`, `MEMBERSHIP_SUSPENDED`, `ACCOUNT_DISABLED` | Safe suspension feedback + Sign Out |
| `/account/profile`, `/account/settings` | Any authenticated active state | Personal account self-service |
| `/workspace`, `/dashboard`, `/products`, `/pos`, `/sales`, `/notifications` | `COMPANY_ADMIN_READY`, `STAFF_READY` | Connected Staff & Company Admin |
| `/categories`, `/suppliers`, `/purchases`, `/reports`, `/staff`, `/settings`, `/activity-logs` | `COMPANY_ADMIN_READY` | `allowedRoles={['admin']}` |

---

## 4. Legacy Compatibility Guard & Removal Checklist (Phases 11–13)

- `protect` + `authorize` enforce strict v3.0 verification/membership/company checks for all v3-managed accounts and in non-test environments, and fail closed (`403 MULTI_TENANT_LEGACY_BLOCKED`) whenever `> 1` company exists.
- Legacy controllers/services still referencing `legacyTenantBridge.js` (`categoryController.js`, `productController.js`, `settingController.js`, `supplierController.js`, `inventoryService.js`, `purchaseService.js`, `saleService.js`) will be migrated to `requireTenantContext` + `tenantRepository` in Phase 11, and `legacyTenantBridge.js` will be removed in Phase 13.
