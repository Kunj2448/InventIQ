# InventIQ 3.0 — Tenant Isolation & Backend Authorization Architecture

## 1. Architecture Overview

InventIQ 3.0 enforces **multi-tenant isolation** across a shared MongoDB database by strictly separating:
1. **Global Identity (`User`, `Session`)** — Who the user is, whether credentials/MFA/email verification are valid, and whether the session is active.
2. **Authoritative Tenant Context (`Membership`, `Company`)** — Which active company the user belongs to, their `companyRole`, and their effective `permissions` resolved live from MongoDB on every request.
3. **Tenant-Scoped Data Access (`createTenantRepository`, `relationshipValidator`)** — Mandatory `companyId` enforcement, filter/update/bulk/pipeline validation, safe `populate` projections, and cross-company reference rejection.

---

## 2. Authentication & Authorization Pipeline

```mermaid
sequenceDiagram
    autonumber
    participant Client as Browser / API Client
    participant Auth as requireAuthentication
    participant DB as MongoDB (Session / User / Membership / Company)
    participant Guard as Access State / Role / Permission Guard
    participant Repo as createTenantRepository

    Client->>Auth: Request (HttpOnly Access Cookie or Bearer JWT)
    Auth->>Auth: Verify HS256 JWT (issuer, audience, type=access)
    Auth->>DB: Verify Session (user ownership, not revoked, not expired, challengeExpiresAt)
    Auth->>DB: Load User & validate passwordChangedAt
    Auth->>DB: resolveAuthContext -> Live Membership + Company + ConnectionRequest
    Auth-->>Client: 401/403 on missing/invalid/expired/revoked/disabled

    Auth->>Guard: req.authContext (companyId, companyRole, permissions, accessState)
    Guard->>Guard: Enforce accessState, companyRole, & requirePermission(key)
    Guard-->>Client: 403 if state/role/permission denied

    Guard->>Repo: createTenantRepository(Model, req.authContext.companyId)
    Repo->>Repo: Validate filter, update, bulkWrite, aggregate, populate
    Repo->>DB: Execute query scoped with trusted companyId
```

---

## 3. Trusted Tenant Context (`req.authContext`)

- Derived exclusively server-side in `resolveAuthContext` (`server/src/services/authService.js`) and attached by `requireAuthentication` (`server/src/middleware/authMiddleware.js`).
- Contains: `userId`, `sessionId`, `platformRole`, `accountType`, `accountStatus`, `emailVerified`, `mfaVerified`, `companyId`, `membershipId`, `companyRole`, `employeeId`, `membershipStatus`, `companyStatus`, `permissions`, and `accessState`.
- **Untrusted Inputs Rejected:** Request body `companyId`, query-string `companyId`, URL parameters alone, custom headers, `localStorage`, and stale JWT role claims are never used as authorization truth.

---

## 4. Tenant Repository (`server/src/utils/tenantRepository.js`)

All tenant-scoped repository calls enforce:
- **Mandatory `companyId`:** `createTenantRepository(Model, companyId)` throws `TenantIsolationError` (`400`) if missing or invalid.
- **Filter Hardening (`assertSafeFilter`, `scopedFilter`):** Rejects `$where`, `$function`, `$accumulator`, operator queries on `companyId`, and nested `$or`/`$and`/`$nor` cross-tenant `companyId` overrides.
- **Mutation & BulkWrite Hardening (`assertNoCompanyIdMutation`, `bulkWrite`, `replaceOne`):** Rejects aggregation-pipeline array updates, `$set`/`$unset`/`$rename`/`$inc`/etc. targeting `companyId`, blocks `replaceOne` (standalone and inside `bulkWrite`), and enforces `companyId` on every `insertOne`, `updateOne`, `updateMany`, `deleteOne`, and `deleteMany` operation.
- **Aggregation Security (`validateSafePipeline`):** Prepends `{ $match: { companyId: oid } }`, blocks `$out`, `$merge`, `$unionWith`, and `$graphLookup`, validates `$facet` subpipelines recursively, requires `$lookup` on tenant collections to use a scoped subpipeline starting with `$match: { companyId: oid }`, and requires `$lookup` on `users` to include an explicit `$project` stage.
- **Populate Security (`sanitizePopulateItem`):** Rejects string populate and unprojected populate, blocks sensitive fields (`password`, `mfaSecretEncrypted`, `refreshTokenHash`, etc.), and injects `match: { companyId: oid }` on tenant-owned populated references.

---

## 5. Cross-Tenant Relationship Validation (`server/src/utils/relationshipValidator.js`)

Validates inside transactions before writes that referenced `Category`, `Supplier`, `Product`, `Purchase`, `Sale`, `CompanyInvite`, and `Membership` records belong to the authenticated `companyId`, throwing `CrossTenantReferenceError` (`403`) on mismatch.

---

## 6. Session Freshness, Notifications, Idempotency & Legacy Protection

- **Session Freshness:** `requireAuthentication` enforces `Session.user === decoded.id`, `revokedAt`, `expiresAt`, `maxExpiresAt`, `challengeExpiresAt`, and `passwordChangedAt`. `rotateRefreshSession` also rejects refresh rotation if `session.createdAt < user.passwordChangedAt`.
- **Sensitive Field Stripping:** `User.toJSON` strips password, MFA secrets, recovery hashes, and `mfaEnrollmentTokenHash`/`mfaEnrollmentTokenExpiresAt`; `Session.toJSON` strips `refreshTokenHash` and `previousRefreshTokenHash`.
- **Notification Isolation:** `Notification` dedup index is scoped by `{ companyId: 1, scope: 1, dedupKey: 1 }` so identical dedup keys never collide across companies.
- **Idempotency Scoping:** `executeIdempotent` scopes keys by `{ user, companyId, scopeKey, scope, key }` and validates caller authorization before replay.
- **Legacy Route Protection:** `enforceWorkspaceOrLegacyGuard` fails closed (`403 MULTI_TENANT_LEGACY_BLOCKED`) on all unmigrated business endpoints in non-test environments, explicit V3 runtimes, and for any V3-managed user regardless of whether 0, 1, or multiple companies exist.
