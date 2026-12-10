# InventIQ 3.0 — Platform Administration API (`/api/platform/*`)

All endpoints require:
- Valid authenticated session (`requireAuthentication`)
- Active account (`requireActiveAccount`)
- Super Admin role with completed MFA (`requireSuperAdmin`)
- CSRF header (`x-csrf-token`) for cookie-based mutations

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/platform/me` | Fetch authenticated Super Admin profile summary |
| `PUT` | `/api/platform/profile` | Update Super Admin `fullName` and optional `phone` |
| `GET` | `/api/platform/security/status` | Fetch MFA status, auth level, remaining recovery codes, active sessions count |
| `GET` | `/api/platform/dashboard` | Fetch database-backed KPIs, registration trends, recent companies, recent audit activity, attention items, and health summary (`?range=7d\|30d\|90d\|all`) |
| `GET` | `/api/platform/analytics` | Fetch verification rate, staff adoption, average memberships, request approval rate, and distributions (`?range=7d\|30d\|90d\|all`) |
| `GET` | `/api/platform/system-health` | Live MongoDB ping + latency, API uptime/version, and sanitized email provider status |
| `GET` | `/api/platform/companies` | Paginated, searchable, filterable company metadata list (`?search=&status=&page=&limit=`) |
| `GET` | `/api/platform/companies/:id` | Company profile, owner metadata, membership counts, and platform audit history |
| `POST` | `/api/platform/companies/:id/suspend` | Suspend active company workspace (`{ reason }`), clear active tenant sessions, preserve records |
| `POST` | `/api/platform/companies/:id/reactivate` | Reactivate suspended company workspace (`{ reason? }`) |
| `GET` | `/api/platform/users` | Paginated, searchable, filterable global users list (excludes `super_admin`, `passwordHash`, `mfaSecret`) |
| `GET` | `/api/platform/users/:id` | User identity details, active/historical memberships, recent sessions, and security events |
| `POST` | `/api/platform/users/:id/suspend` | Suspend user (`{ reason }`) and revoke active sessions (`403 OWNER_PROTECTED` on Super Admin) |
| `POST` | `/api/platform/users/:id/reactivate` | Reactivate suspended user (`{ reason? }`) |
| `POST` | `/api/platform/users/:id/revoke-sessions` | Revoke all active sessions for a target user |
| `GET` | `/api/platform/memberships` | Paginated platform-wide membership directory (`?search=&status=&companyRole=&companyId=`) |
| `GET` | `/api/platform/security-events` | Paginated security events from `ActivityLog` (`LOGIN_FAILED`, `ACCOUNT_LOCKED`, `MFA_VERIFICATION_FAILED`, `REFRESH_TOKEN_REUSE_DETECTED`, etc.) |
| `GET` | `/api/platform/sessions` | Paginated session monitor (`?status=active\|revoked\|all&search=`) with `isCurrentSession` marker |
| `POST` | `/api/platform/sessions/:id/revoke` | Revoke a single session (`confirmCurrentSession: true` required for own current session) |
| `POST` | `/api/platform/sessions/revoke-bulk` | Revoke multiple sessions (`confirmCurrentSession` guard enforced) |
| `GET` | `/api/platform/audit-logs` | Paginated append-only `PlatformAuditLog` viewer (`?search=&targetType=&status=&action=`) |
| `GET` | `/api/platform/settings` | Fetch singleton `PlatformSetting` configuration |
| `PUT` | `/api/platform/settings` | Update `platformName`, `allowCompanyRegistration`, `allowStaffRegistration`, `requireEmailVerification`, `connectionRequestExpiryHours`, `maintenanceMode` |
