# InventIQ 3.0 — Company Lifecycle & Suspension Architecture

**Phase:** 19  
**Branch:** `feat/inventiq-3.0-saas`  
**Status:** Implemented & Verified

---

## 1. Company Lifecycle Transition Matrix

| Current Status | Requested Status | Authorized Actor | Preconditions | Session & Invite Impact | Notification & Audit Impact |
|---|---|---|---|---|---|
| `active` | `suspended` | MFA-verified Super Admin | Valid `companyId`, user-safe `reason` (3–300 chars), optional `reasonCategory` & `internalNote` | Clears `activeCompanyId`/`activeMembershipId` on live sessions; revokes active `CompanyInvite` codes; expires pending `ConnectionRequest`s; increments `authVersion` | Notifies active members via `createPersonalNotification` (user-safe `reason` only, never `internalNote`); writes `COMPANY_SUSPENDED` `PlatformAuditLog` & platform notification |
| `suspended` | `active` | MFA-verified Super Admin | Valid `companyId`, `status === 'suspended'` | Does **not** restore revoked sessions, revoked `CompanyInvite` codes, expired `ConnectionRequest`s, individually suspended/removed Staff, or globally disabled users | Notifies eligible active members (`accountStatus === 'active'`); writes `COMPANY_REACTIVATED` `PlatformAuditLog` & platform notification |
| `suspended` | `suspended` | — | Invalid (rejected `409`) | No change | Zero duplicate audits or notifications |
| `active` | `active` | — | Invalid (rejected `409`) | No change | Zero duplicate audits or notifications |
| `archived` | `suspended` / `active` | — | Invalid (rejected `409`) | Preserved read-only archive | Rejected |

---

## 2. Suspension Policy & Data Preservation

- **Structured Reasons:** Supports `security_investigation`, `policy_violation`, `suspicious_activity`, `administrative_restriction`, `company_requested`, and `other`, separating user-safe `suspendedReason` from platform-only `internalSuspensionNote`.
- **Operational Blocking:** `requireActiveCompany` and `requireOperationalAccess` block all company business endpoints (`403 COMPANY_SUSPENDED`), including dashboard, products, categories, suppliers, sales, purchases, POS, stock movements, reports, settings, staff management, connection IDs, and company operational notifications (`/api/notifications`).
- **Personal Account Preservation:** Company Admins and Staff retain access to `/api/account/profile`, `/api/account/settings`, `/api/account/sessions`, `/api/account/notifications`, and `/workspace-status` (`WorkspaceStatusPage.jsx`).
- **Zero Data Loss:** All company inventory, sales, purchases, and accounting history remain intact.

---

## 3. Concurrent Operation Guarantees (Write-Fencing)

- `assertActiveTenantAuthorization` (`server/src/utils/tenantAuthorization.js`) and `approveCompanyConnectionRequest` (`server/src/services/connectionRequestService.js`) perform a transactional `Company.findOneAndUpdate({ _id: companyId, status: 'active' }, { $set: { lastActivityAt: new Date() } }, { session })` write-fence inside MongoDB replica-set transactions.
- Because `suspendCompany` also writes to the same `Company` document inside `runInTransaction`, MongoDB WiredTiger document-level locking serializes concurrent sales, purchases, and membership approvals against suspension: operations that commit before suspension remain valid, while operations racing behind suspension fail with `403 COMPANY_SUSPENDED`.
- **Limitation:** Single-node/replica-set MongoDB transactions guarantee serializability on `Company` writes; read-only GET endpoints rely on fresh DB state checks per request in `requireAuthentication` / `resolveAuthContext`.

