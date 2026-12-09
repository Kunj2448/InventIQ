# InventIQ 3.0 — Staff Membership Architecture

## 1. Overview
Phase 12 separates **personal global identity (`User`)** from **company employment & authorization (`Membership`)**, while recording immutable lifecycle events in **`MembershipHistory`**. Removing or suspending an employee revokes company access immediately without deleting their personal InventIQ account or historical business records.

---

## 2. Database Schema & Index Changes

### `Membership` (`server/src/models/Membership.js`)
- **Added Fields:** `designation` (max 80), `department` (max 80), `suspendedBy` (`User` ref), `suspensionReason` (max 300), `removedAt` (`Date`), `removedBy` (`User` ref), `removalReason` (max 300), `removalType` (`'' | 'admin_removed' | 'voluntary_departure'`).
- **Added Indexes:** `{ companyId: 1, designation: 1 }`, `{ companyId: 1, joinedAt: -1 }`.
- **Preserved Unique Indexes:** `{ companyId: 1, userId: 1 }` (unique), `{ userId: 1 }` (unique active partial), `{ companyId: 1, employeeId: 1 }` (unique non-empty partial).

### `MembershipHistory` (`server/src/models/MembershipHistory.js`)
- Append-only, tenant-scoped audit collection with pre-hooks blocking `updateOne`, `updateMany`, `findOneAndUpdate`, `deleteOne`, `deleteMany`, and `findOneAndDelete`.
- **Event Types:** `membership_approved`, `designation_updated`, `permissions_updated`, `membership_suspended`, `membership_reactivated`, `membership_removed`, `staff_departed`, `membership_rejoined`.
- **Indexes:** `{ companyId: 1, membershipId: 1, createdAt: -1 }`, `{ companyId: 1, createdAt: -1 }`.

---

## 3. API Contracts

### Company Admin Endpoints (`/api/company/members`, `requireTenantContext`, `requireCompanyAdmin`)
- `GET /api/company/members` — Paginated directory (`search`, `status`, `designation`, `sortBy`, `sortOrder`, `page`, `limit`) + summary counts (`totalMembers` includes owner and excludes removed; `activeStaff` excludes owner).
- `GET /api/company/members/:membershipId` — Employee details + `MembershipHistory` timeline.
- `PATCH /api/company/members/:membershipId/profile` — Update `designation` & `department` (descriptive labels only; never grants admin roles).
- `PUT /api/company/members/:membershipId/permissions` — Replace Staff permissions (rejects owner/admin edits, admin-only keys, unknown keys, and missing dependencies).
- `POST /api/company/members/:membershipId/suspend` — Transition `active -> suspended` with required reason; clears `Session.activeCompanyId`/`activeMembershipId`.
- `POST /api/company/members/:membershipId/reactivate` — Transition `suspended -> active` after verifying company, account, and active-membership constraints.
- `POST /api/company/members/:membershipId/remove` — Transition `active | suspended -> revoked` with required reason; preserves `User`, `employeeId`, and historical business records.
- `GET /api/company/members/:membershipId/history` — Tenant-scoped history events.

### Staff Self-Service Endpoints (`/api/staff/membership`, `requireAuthentication`, `requireActiveAccount`, `requireVerifiedEmail`)
- `GET /api/staff/membership` — Current or most recent membership summary.
- `POST /api/staff/membership/leave` — Voluntary departure (`active -> revoked`, `removalType: 'voluntary_departure'`) requiring `currentPassword` verification; blocks company owners and final admins.

---

## 4. Tenant Isolation, Session Invalidation & Phase 13 Integration
- **Tenant Isolation:** Every `Membership` and `MembershipHistory` query runs through `createTenantRepository(Model, companyId)`. Cross-company requests fail closed (`404`).
- **Session Invalidation:** Suspension, removal, and voluntary departure clear `activeCompanyId` and `activeMembershipId` on active `Session` records inside the transaction, and `resolveAuthContext` evaluates live DB `Membership` on every request so stale JWTs/tabs converge immediately.
- **Phase 13 Integration:** When operational business endpoints (Products, POS, Sales, Purchases, Reports) migrate in Phase 13, each endpoint will gate on `requireTenantContext` + `requirePermission(key)` and enforce Staff own-resource ownership inside transactions.
