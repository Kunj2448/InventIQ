# InventIQ 3.0 — Platform Security & Administrative Governance

**Phase:** 19  
**Branch:** `feat/inventiq-3.0-saas`  
**Status:** Implemented & Verified

---

## 1. Platform Ownership Protection

InventIQ enforces a single designated Super Admin (`platformRole: 'super_admin'`) controlled exclusively by the platform creator:
- **Database Singleton Index:** MongoDB partial unique index ensures at most one `User` with `platformRole === 'super_admin'` can exist.
- **Provisioning CLI Only:** Provisioning is restricted to `server/src/scripts/seedSuperAdmin.js` (`npm run db:seed:super-admin`). No public registration or promotion endpoint can assign `super_admin`.
- **Mandatory MFA:** `requireSuperAdmin` enforces `requireCompletedMFA` on every `/api/platform/*` route. `PlatformSetting.requireSuperAdminMfa` and `PlatformSetting.requireEmailVerification` are permanently locked `true` (HTTP `400` if disabled).
- **Owner Account Protection:** `suspendUserAccount` and `reactivateUserAccount` reject `platformRole === 'super_admin'` or self-targeting (`403 OWNER_PROTECTED`).
- **Tenant Data Isolation:** Super Admin has zero automatic access to tenant business records (`/api/products`, `/api/sales`, `/api/purchases`, etc. return `403 TENANT_CONTEXT_REQUIRED`).

---

## 2. Global Account Restrictions & Company Owner Protection

- **Super Admin User Management:** `POST /api/platform/users/:id/suspend` and `POST /api/platform/users/:id/reactivate` allow restricting and restoring eligible ordinary accounts (`company_admin`, `staff`) while revoking all active `Session` records (`revokedReason: 'account_suspended'`) and writing `PlatformAuditLog` entries.
- **Company Owner Protection:** Restricting a Company Admin's global account blocks their login, token refresh, and API access while **preserving all company business data** (`Category`, `Product`, `Sale`, `Purchase`, etc.) and **never** auto-transferring ownership or auto-promoting Staff. Recovery requires manual platform-owner review.

---

## 3. Registration Controls, Maintenance Mode & Announcements

- **Registration Availability (`GET /api/auth/registration-status`, `PlatformSetting`):**
  - `allowCompanyRegistration` and `allowStaffRegistration` can be toggled independently in `PlatformSettingsPage` and are enforced in `registrationService.js`. Disabling registration never disables existing user logins.
- **Maintenance Mode (`PlatformSetting.maintenanceMode` & `maintenanceMessage`):**
  - Enforced in `requireActiveCompany` and `requireOperationalAccess` (`server/src/middleware/authMiddleware.js`), returning HTTP `503` (`MAINTENANCE_MODE`) with the configured message for company operational endpoints and public registration.
  - Preserves `/api/health`, `/api/account/*` personal endpoints, and `/api/platform/*` for MFA-verified Super Admin so the platform owner cannot be locked out.
- **Platform Announcements (`POST /api/platform/announcements`):**
  - Allows MFA-verified Super Admin to publish sanitized plain-text platform announcements (`createPlatformNotification` + `PLATFORM_ANNOUNCEMENT_PUBLISHED` audit log) without arbitrary HTML/script injection or unbounded fan-out.

