# InventIQ 3.0 — Platform Permissions & Access Matrix

## 1. Access Boundary Matrix

| Capability / Route Group | Unauthenticated | Company Admin | Connected Staff | Unconnected Staff | Super Admin (Pre-MFA) | Super Admin (MFA Verified) |
| --- | --- | --- | --- | --- | --- | --- |
| Public Auth (`/login`, `/register/*`, `/verify-email`) | Allowed | Redirected | Redirected | Redirected | Allowed | Redirected |
| MFA Setup / Verify (`/mfa/setup`, `/mfa/verify`) | Denied (401) | Denied (403) | Denied (403) | Denied (403) | Allowed | Redirected to `/platform/dashboard` |
| Platform Console (`/platform/*`, `/api/platform/*`) | Denied (401) | Denied (403) | Denied (403) | Denied (403) | Denied (403) | **Allowed** |
| Company Business APIs (`/api/products`, `/api/sales`, etc.) | Denied (401) | Allowed (Tenant-Scoped) | Allowed (Permission-Scoped) | Denied (403) | Denied (403) | Denied (`403 TENANT_CONTEXT_REQUIRED`) |
| Company Onboarding (`/api/onboarding/company`) | Denied (401) | Pre-onboarding only | Denied (403) | Denied (403) | Denied (403) | Denied (403) |
| Staff Connection (`/api/connections/*`) | Denied (401) | Denied (403) | Denied (403) | Allowed | Denied (403) | Denied (403) |

## 2. Sensitive Data & Safety Protections

- **No Secret Leakage:** `passwordHash`, `mfaSecretEncrypted`, `mfaPendingSecretEncrypted`, `recoveryCodeHashes`, `JWT_SECRET`, and `MONGODB_URI` are never returned in `/api/platform/*` responses.
- **No Tenant Business Leakage:** `/api/platform/companies/:id` does not read `Product`, `Category`, `Supplier`, `Purchase`, `Sale`, or `InventoryLog` documents.
- **PlatformSetting Registration Enforcement:** `registrationService.js` checks `PlatformSetting` (`maintenanceMode`, `allowCompanyRegistration`, `allowStaffRegistration`) before accepting public registrations.
