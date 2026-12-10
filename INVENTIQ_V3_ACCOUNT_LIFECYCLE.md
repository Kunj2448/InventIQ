# InventIQ 3.0 — Account Lifecycle, Preferences & Audit Security

**Phase:** 18  
**Branch:** `feat/inventiq-3.0-saas`  
**Status:** Implemented & Verified

---

## 1. Notification Preferences

Stored on `User.personalPreferences.notificationPreferences` (`server/src/models/User.js`) and managed via `PATCH /api/account/settings` (`server/src/validators/accountValidators.js` + `server/src/controllers/accountController.js`):

| Preference Key | Default | Mutability |
|---|---|---|
| `emailSecurityAlerts` | `true` | **Locked `true`** — cannot be disabled via API or UI |
| `emailConnectionUpdates` | `true` | User-configurable boolean |
| `emailOperationalAlerts` | `false` | User-configurable boolean |
| `inAppOperationalAlerts` | `true` | User-configurable boolean |
| `inAppAnnouncements` | `true` | User-configurable boolean |

Frontend UI in `client/src/pages/staff/StaffSettingsPage.jsx` displays `emailSecurityAlerts` with an `Always On` badge and persists optional toggles immediately.

---

## 2. Active Session Management & Security Activity

Authenticated users can inspect and manage their own active sessions and view their personal security activity without tenant privileges:

- `GET /api/account/sessions` — Lists active sessions (`_id`, `userAgent`, `ip`, `lastUsedAt`, `createdAt`, `expiresAt`, `isCurrent`) without exposing raw refresh tokens or hashes.
- `POST /api/account/sessions/:id/revoke` — Revokes a single session owned by `req.user._id` (IDOR attempts against another user's session return `404`).
- `POST /api/account/sessions/revoke-others` — Revokes all other active sessions for `req.user._id` while keeping the current session intact.
- `GET /api/account/security-activity` — Returns paginated personal security events (`PlatformAuditLog` entries scoped to `actorUserId` or `targetUserId` equal to `req.user._id`).

Password changes (`POST /api/account/change-password`) and password resets (`resetPasswordWithToken` in `authService.js`) revoke active sessions and emit personal security notifications.

---

## 3. Audit Log Immutability & Recursive Metadata Redaction

- **Append-Only Enforcement:** `ActivityLog` (`server/src/models/ActivityLog.js`) and `PlatformAuditLog` (`server/src/models/PlatformAuditLog.js`) reject `updateOne`, `updateMany`, `findOneAndUpdate`, `deleteOne`, and `deleteMany` mutations.
- **Recursive Sanitization:** `PlatformAuditLog.SENSITIVE_KEY_PATTERN` and `PlatformAuditLog.sanitizeAuditValue()` recursively redact sensitive keys (`password`, `token`, `secret`, `mfa`, `recovery`, `cookie`, `authorization`, `connectionid`, `resettoken`, `verificationtoken`, `csrf`, `sessionhash`) across nested objects and arrays.
- `server/src/utils/securityLogger.js` delegates metadata sanitization to `PlatformAuditLog.sanitizeAuditValue(metadata || {})`.

---

## 4. Membership Removal vs. Global Identity Preservation

Removing a Staff member from a company revokes their `Membership` (`removed`) and company access, while preserving their global `User` identity, personal preferences, personal notifications, and personal security history so they remain an independent InventIQ account holder.
