# InventIQ 3.0 — Super Admin Architecture

## 1. Purpose & Separation of Concerns

The InventIQ 3.0 Super Admin Console provides a dedicated platform administration plane for the single authorized platform owner (`platformRole === 'super_admin'`). It is structurally separated from tenant-level business operations:

- **Dedicated Route Namespace:** All Super Admin routes live under `/platform/*` (`/platform/dashboard`, `/platform/companies`, `/platform/companies/:companyId`, `/platform/users`, `/platform/users/:userId`, `/platform/memberships`, `/platform/analytics`, `/platform/system-health`, `/platform/security`, `/platform/sessions`, `/platform/audit-logs`, `/platform/settings`, `/platform/profile`).
- **Dedicated Layout Shell:** `client/src/components/platform/PlatformLayout.jsx` renders grouped platform navigation (OVERVIEW, MANAGEMENT, MONITORING, SECURITY, CONFIGURATION, ACCOUNT) with zero company operational links (`Products`, `Suppliers`, `Purchases`, `Sales`, `POS`).
- **Tenant Privacy Boundary:** Super Admin views expose only company profile metadata, ownership details, membership counts, and platform audit events. Confidential tenant business data (products, stock costs, sales, purchases, inventory ledgers, customer invoices) is never queried or returned by `/api/platform/*` endpoints, and the Super Admin is blocked from operational business routes (`403 TENANT_CONTEXT_REQUIRED`).

## 2. Authentication & Session Security

1. **Singleton Owner:** `User` enforces at most one `platformRole: 'super_admin'` account via MongoDB partial unique index. No public registration or promotion endpoint can create or elevate a Super Admin.
2. **Mandatory MFA Gate:** `requireSuperAdmin` middleware (`server/src/middleware/authMiddleware.js`) enforces `req.user.platformRole === 'super_admin'` AND completed MFA verification on the active `Session`.
3. **Immutable Platform Policy:** `PlatformSetting.requireSuperAdminMfa` is permanently `true`; attempts to set it to `false` via `PUT /api/platform/settings` are rejected (`400`).
4. **Owner Protection:** `suspendUserAccount` and `revokeUserSessions` reject actions targeting the Super Admin account (`403 OWNER_PROTECTED`), and `revokeSessionById` / `revokeSessionsBulk` require explicit `confirmCurrentSession: true` before invalidating the owner's own active session (`400 CURRENT_SESSION_CONFIRMATION_REQUIRED`).

## 3. Lifecycle Governance & Audit Trail

- **Company Suspension / Reactivation:** Transactional updates in `server/src/services/platformService.js` update `Company.status` (`active` ↔ `suspended`), clear `activeCompanyId` / `activeMembershipId` on active tenant sessions when suspending, preserve all historical business records, and append an entry to `PlatformAuditLog`.
- **User Suspension / Reactivation:** Transactional updates set `User.accountStatus` (`suspended` / `active`), `isActive`, and revoke all active `Session` documents for the user on suspension.
- **Append-Only Audit Logging:** Every administrative mutation records a `PlatformAuditLog` entry (`actorUserId`, `actorRole: 'super_admin'`, `action`, `targetType`, `targetId`, `companyId`, `status`, `ipAddress`, `userAgent`, `metadata`).
