# InventIQ 3.0 — Multi-Tenant Database Architecture

## 1. Overview & Tenant Isolation Model

InventIQ 3.0 upgrades the single-company InventIQ 2.0 MongoDB database into a strict **shared-database, `companyId`-isolated multi-tenant SaaS architecture** on branch `feat/inventiq-3.0-saas`.

Core architectural invariants enforced at the schema and repository layers:

1. **Global Identity vs. Company Membership Separation:**
   - `User` stores global identity (`email`, `password` hash, `platformRole`, `accountType`, `emailVerifiedAt`, `accountStatus`, MFA fields).
   - `Membership` links a `User` to a `Company` (`companyId`, `userId`, `companyRole`, `employeeId`, `permissions[]`, `status`).
   - A `User` may hold **at most one `active` `Membership`** initially (enforced by a partial unique index on `{ userId: 1 }` where `status: 'active'`).
2. **Strict `companyId` Ownership & Immutability:**
   - Every company-owned collection (`Category`, `Supplier`, `Product`, `Purchase`, `Sale`, `InventoryLog`, `Setting`, `Counter`) requires `companyId` (`required: true, immutable: true`).
   - `Membership`, `CompanyInvite`, and `ConnectionRequest` also enforce `companyId` (`required: true, immutable: true`).
   - `Notification` supports `scope: 'company' | 'membership' | 'account'` (requiring `companyId` for `company`/`membership` and `recipientUserId` for `account`).
   - `ActivityLog` and `PlatformAuditLog` are **append-only** and sanitize sensitive metadata keys and MongoDB URIs before validation/persistence.
3. **Tenant-Safe Repository & Cross-Company Reference Validation:**
   - `server/src/utils/tenantRepository.js` (`createTenantRepository(Model, companyId)`) prefixes every query, update, count, and aggregation pipeline with `companyId` and rejects missing `companyId` or cross-tenant overrides (`TenantIsolationError`).
   - `server/src/utils/relationshipValidator.js` validates same-company ownership across `Product`, `Purchase`, `Sale`, `InventoryLog`, `Membership`, and `ConnectionRequest` (`CrossTenantReferenceError`).
   - `server/src/utils/legacyTenantBridge.js` preserves single-company compatibility for legacy v2.0 endpoints during Phase 3 and **fails closed** (`403 MULTI_TENANT_LEGACY_BLOCKED`) whenever `Company.countDocuments() > 1`.

---

## 2. Entity Relationship Diagram

```mermaid
erDiagram
    User ||--o{ Membership : "holds"
    Company ||--o{ Membership : "employs"
    Company ||--o{ CompanyInvite : "issues"
    Company ||--o{ ConnectionRequest : "receives"
    CompanyInvite ||--o{ ConnectionRequest : "referenced_by"
    User ||--o{ ConnectionRequest : "submits"
    Company ||--|| Setting : "configures"
    Company ||--o{ Counter : "sequences"
    Company ||--o{ Category : "owns"
    Company ||--o{ Supplier : "owns"
    Company ||--o{ Product : "owns"
    Category ||--o{ Product : "categorizes"
    Supplier ||--o{ Product : "supplies"
    Company ||--o{ Purchase : "records"
    Supplier ||--o{ Purchase : "fulfills"
    Company ||--o{ Sale : "records"
    Company ||--o{ InventoryLog : "audits"
    Product ||--o{ InventoryLog : "tracks"
    Company ||--o{ Notification : "notifies"
    Company ||--o{ ActivityLog : "logs"
    User ||--o{ Session : "authenticates"
    User ||--o{ PlatformAuditLog : "triggers"
```

---

## 3. Connection Request & Invite Lifecycle

```mermaid
stateDiagram-v2
    [*] --> pending : "Staff submits valid CompanyInvite code"
    pending --> approved : "Company Admin approves (creates Membership)"
    pending --> rejected : "Company Admin rejects"
    pending --> cancelled : "Staff cancels request"
    pending --> expired : "Invite rotated/revoked or TTL reached"
    approved --> [*]
    rejected --> [*]
    cancelled --> [*]
    expired --> [*]
```

- **Connection Code Security:** `CompanyInvite` generates a cryptographic 80-bit Base32 code (`IQ-XXXX-XXXX-XXXX-XXXX`), stores only its SHA-256 `codeDigest` and masked `codeHint`, and enforces at most one `active` invite per company via a partial unique index.
- **Rotation Safety:** Rotating an invite marks the previous `active` invite as `rotated` and expires all `pending` `ConnectionRequest` records tied to that `companyInviteId`.

---

## 4. Schema Inventory (19 Models)

| Category | Models |
|---|---|
| **Platform & Identity** | `User`, `Session`, `PlatformSetting`, `PlatformAuditLog` |
| **Multi-Tenant Core** | `Company`, `Membership`, `CompanyInvite`, `ConnectionRequest`, `Counter`, `Setting` |
| **Operational Domain** | `Category`, `Supplier`, `Product`, `Purchase`, `Sale`, `InventoryLog` |
| **Reliability & Audit** | `IdempotencyRecord`, `Notification`, `ActivityLog` |
