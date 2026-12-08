# InventIQ 3.0 — Phase 1: System Audit & Multi-Tenant SaaS Architecture Plan

**Document Status:** Phase 1 Audit & Architecture Blueprint (Read-Only Planning — Zero Code/DB Changes Executed)  
**Target Upgrade:** InventIQ 2.0 (Single-Tenant Retail System) → InventIQ 3.0 (Multi-Tenant SaaS Platform)  
**Repository:** `https://github.com/Kunj2448/InventIQ` (`main` @ `be79c3a`, working tree clean)  
**Live v2.0 Production URL:** `https://inventiq-5gk1.onrender.com` (`/api/health/ready` → `200 Connected`; currently serving `Mon, 07 Dec 2026 18:07:22 GMT` build prior to `be79c3a`)

---

## 1. Executive Summary

InventIQ 2.0 is a production-hardened, single-tenant retail operations, POS billing, procurement, and financial analytics system built with React 19, Vite 8, Tailwind CSS v4, Express 5, and MongoDB Atlas 8.0 (`inventiq` database). It already implements strong foundational controls: `HttpOnly` cookie sessions (`inventiq_access` 15m HS256 JWT + rotating SHA-256 `inventiq_refresh`), double-submit CSRF (`X-CSRF-Token` + `Origin`), Helmet security headers, multi-document MongoDB ACID transactions, append-only `InventoryLog`, Zod validation, and 100 automated Vitest tests (62 backend, 38 frontend) plus Playwright E2E.

Upgrading to **InventIQ 3.0 (Multi-Tenant SaaS)** introduces three distinct experiences (**Super Admin**, **Company Admin**, **Staff**) and two self-service onboarding pipelines (including **Company Connection IDs** and an atomic **Staff Connection Request** approval workflow).

**Key Audit Finding:** Zero models, routes, controllers, services, or frontend contexts currently carry a `companyId` / `tenantId` discriminator. Every operational collection (`Product`, `Category`, `Supplier`, `Purchase`, `Sale`, `InventoryLog`, `Notification`, `ActivityLog`, `Setting`) is queried globally or gated only by binary `User.role` (`admin` | `staff`), and `Setting` operates as a singleton shared across the entire database.

**Recommended Strategy:** Shared MongoDB Atlas database (`inventiq`) with mandatory `companyId` row-level tenant isolation, separation of global identity (`User`) from workspace authorization (`Membership`), compound company-scoped unique indexes, fail-closed server-side authorization middleware (`protect` → `requirePlatformRole` / `requireCompanyContext`), atomic connection-request state transitions, and zero-downtime migration of existing InventIQ 2.0 records into Company #1.

---

## 2. Current InventIQ 2.0 Architecture (Verified)

```mermaid
flowchart LR
  Browser["React 19 + Vite 8 SPA<br/>(ThemeContext, AuthContext, Axios /api)"]
  Express["Express 5 Server<br/>(Helmet, CORS, RateLimit, CSRF, protect/authorize)"]
  Services["Domain Services<br/>(saleService, purchaseService, inventoryService)"]
  Atlas[("MongoDB Atlas RS<br/>(Single-Tenant DB: inventiq)")]

  Browser -->|"HTTPS + HttpOnly Cookies + X-CSRF-Token"| Express
  Express --> Services
  Services -->|"Multi-Doc ACID Transactions"| Atlas
```

- **Same-Origin Hosting:** Express (`server/src/app.js`) serves `client/dist/` static assets, handles `/api/*` with JSON 404 fallback, and routes React Router deep links via Express 5 `/{*splat}`.
- **Environment & Deployment:** `render.yaml` (`inventiq-web`, Singapore, Free plan) + `.github/workflows/ci.yml` (`ubuntu-latest`, Node 22, isolated MongoDB 8.0 `rs0` on port `27018`).
- **Database Safety:** `server/src/config/db.js` enforces `dbName: 'inventiq'`, connection pooling (`maxPoolSize: 20, minPoolSize: 2`), and Windows SRV DNS fallback. `server/src/config/env.js` rejects localhost in production and `mongodb+srv://` in tests.

---

## 3. Current Repository Structure (Verified)

| Layer | Key Paths | Reuse / Modification Assessment |
| :--- | :--- | :--- |
| **Root & CI/CD** | `package.json`, `render.yaml`, `.github/workflows/ci.yml`, `DEPLOYMENT.md`, `DATABASE.md`, `BACKUP_AND_RESTORE.md`, `OPERATIONS.md` | **Reuse** CI & Render pipeline; add v3.0 migration/staging scripts |
| **Backend Config & Scripts** | `server/src/server.js`, `app.js`, `config/db.js`, `config/env.js`, `scripts/initProductionDb.js`, `scripts/rotatePasswords.js`, `scripts/seedAdmin.js`, `seedDatabase.js` | **Modify** `initProductionDb.js` (new models), `seedAdmin.js` → Super Admin provisioning; add v3.0 migration script |
| **Models (12)** | `server/src/models/{User,Session,Category,Supplier,Product,Purchase,Sale,InventoryLog,Notification,ActivityLog,IdempotencyRecord,Setting}.js` | **Modify** to add `companyId` & compound indexes + **Add** 5 SaaS models |
| **Middleware (5)** | `server/src/middleware/{authMiddleware,csrfMiddleware,errorMiddleware,securityMiddleware,validateMiddleware}.js` | **Extend** `authMiddleware.js` with `requirePlatformRole` & `requireCompanyMembership` |
| **Services & Utils** | `server/src/services/{inventoryService,purchaseService,saleService}.js`, `utils/{cookies,generateToken,idempotency,money,queryHelpers,securityLogger,securityPolicy,transaction,xlsxExport}.js` | **Modify** all services & utils to enforce explicit `companyId` scoping |
| **Controllers & Routes (14)** | `server/src/routes/*.js`, `server/src/controllers/*.js`, `server/src/validators/*.js` | **Modify** all 11 tenant modules + **Add** auth/onboarding/SuperAdmin/membership routes |
| **Frontend Shell & UI** | `client/src/App.jsx`, `routes/{AppRoutes,ProtectedRoute}.jsx`, `context/{AuthContext,SidebarContext,ThemeContext,ToastContext}.jsx`, `components/{ui/*,common/*,layout/*}` | **Reuse** all 42 `ui/` + `common/` primitives & layouts; **Modify** `AuthContext`, `ProtectedRoute`, `navigation.js`, `useBusinessIdentity.js`; **Add** SuperAdmin & Staff Onboarding workspaces |
| **Tests (22 files)** | `server/tests/*.test.js` (12 files, 62 tests), `client/src/tests/*.test.jsx` (9 files, 38 tests), `e2e/inventiq-e2e.spec.mjs` (2 tests) | **Preserve** all 100 tests; **Add** multi-tenant isolation & onboarding suites |

---

## 4. Current Database Architecture (Verified Across All 12 Collections)

| Collection | Model File | Key Refs | Current Unique / Critical Indexes | Tenant / Single-Company Assumption |
| :--- | :--- | :--- | :--- | :--- |
| `users` | `User.js` | `createdBy -> User` | `email` (unique); `role`, `isActive` | Global `email`; `employeeId` unindexed; binary `role: 'admin'|'staff'` lives directly on `User` |
| `sessions` | `Session.js` | `user -> User` | `refreshTokenHash` (unique), `expiresAt` (TTL `0`) | Scoped to `user` only; no active `companyId` context |
| `categories` | `Category.js` | None | `categoryName` (unique) | **Global uniqueness** prevents two companies from having `"Audio"` |
| `suppliers` | `Supplier.js` | None | `email` (non-unique), `supplierName` | Duplicate check in `supplierController.js` is global |
| `products` | `Product.js` | `category`, `supplier`, `archivedBy` | `sku` (unique), `barcode` (unique, sparse), text index | **Global `sku` & `barcode` uniqueness** blocks multi-company catalogs |
| `purchases` | `Purchase.js` | `supplier`, `purchasedBy`, `items.product`, `cancelledBy` | `invoiceNumber` (unique) | **Global `invoiceNumber` uniqueness** (`PUR-2026-1001`) |
| `sales` | `Sale.js` | `soldBy`, `items.product`, `cancelledBy` | `invoiceNumber` (unique) | **Global `invoiceNumber` uniqueness** (`INV-2026-1001`) |
| `inventorylogs` | `InventoryLog.js` | `product`, `performedBy` | `{ operationId, product, type }` (unique compound) | Append-only hooks present; no `companyId` |
| `notifications` | `Notification.js` | `createdBy` | `{ isRead, module, createdAt }` | Global `isRead`; shared across entire DB |
| `activitylogs` | `ActivityLog.js` | `user` (req) | `{ module, createdAt }`, `{ user, createdAt }` | No `companyId`; `securityLogger.js` extra fields stripped by strict mode |
| `idempotencyrecords` | `IdempotencyRecord.js` | `user` | `{ user, scope, key }` (unique), `expiresAt` (TTL `0`) | Scoped by `user` only; lacks `companyId` & new onboarding scopes |
| `settings` | `Setting.js` | None | `_id` only | **Singleton assumption** (`Setting.findOne()` / `countDocuments()`); mixes company profile/invoice settings with global security policies |

---

## 5. Existing Authentication & Authorization Architecture (Verified)

- **Cookies (`server/src/utils/cookies.js`):**
  - `inventiq_access`: HS256 JWT (`15m`, payload `{ id, role, sid }`), `httpOnly: true`, `secure: isProduction`, `sameSite: 'lax'`, `path: '/api'`.
  - `inventiq_refresh`: Opaque 48-byte hex token stored as SHA-256 `refreshTokenHash` in `Session`, `httpOnly: true`, `secure: isProduction`, `sameSite: 'strict'`, `path: '/api/auth'`.
  - `inventiq_csrf`: 32-byte opaque token (`httpOnly: false`, `sameSite: 'lax'`, `path: '/'`), paired with `X-CSRF-Token` header (`csrfMiddleware.js`).
- **Session Lifecycle (`authController.js`):** Atomic `Session.findOneAndUpdate` rotation with a 15-second `previousRefreshTokenHash` grace window for concurrent tabs, replay detection that revokes all user sessions (`refresh_reuse_detected`), and `logout` revocation.
- **Protection Middleware (`authMiddleware.js`):** `protect` verifies HS256 signature, checks `Session` (`revokedAt`, `expiresAt`, `maxExpiresAt`), checks `User.isActive`, and invalidates tokens issued before `User.passwordChangedAt`. `authorize(...roles)` checks `req.user.role` directly.
- **Gap for 3.0:** `protect` has no concept of `platformRole`, `activeCompanyId`, `Membership`, company suspension (`Company.status`), or fine-grained permissions.

---

## 6. Existing API Audit (76 Endpoints Verified Across 14 Route Files)

| Route Group | File (`server/src/routes/`) | Endpoints | Current Auth & Ownership Filter | Multi-Tenant Risk & Required v3.0 Change |
| :--- | :--- | :---: | :--- | :--- |
| **Health** | `healthRoutes.js` | 3 (`GET /health`, `/live`, `/ready`) | Public; checks `mongoose.connection.readyState` | **None.** Keep unscoped system health probes. |
| **Auth** | `authRoutes.js` | 6 (`/csrf`, `/register`, `/login`, `/refresh`, `/logout`, `/me`) | `register` is `admin`-only; `login`/`refresh` read global `Setting.findOne()` | **CRITICAL.** Separate public registration (`/register/company-admin`, `/register/staff`), add email verification & recovery, return `platformRole` + `membership` + `company` on `/me`, `/login`, `/refresh`. |
| **Products** | `productRoutes.js` | 10 (CRUD, bulk, export, adjust-stock, archive, restore) | `protect` + `authorize('admin')` on writes; unscoped `Product` / `InventoryLog` queries | **CRITICAL (IDOR).** Cross-tenant read/export/stock-mutation. Inject `companyId: req.companyId` on all queries & ref checks (`category`, `supplier`). |
| **Categories** | `categoryRoutes.js` | 6 (options, list, create, detail, update, delete) | `protect` + `authorize('admin')` on writes; global `categoryName` check | **CRITICAL (IDOR).** Scope all queries & aggregations by `companyId`. |
| **Suppliers** | `supplierRoutes.js` | 6 (options, list, create, detail, update, delete) | `protect` + `authorize('admin')`; unscoped aggregations | **CRITICAL (IDOR).** Scope all queries, duplicate checks, and `$lookup` pipelines by `companyId`. |
| **Purchases** | `purchaseRoutes.js` | 8 (list, export, create, detail, update, delete/cancel, payments) | `protect` + `authorize('admin')`; unscoped `Purchase`, `Supplier`, `Product` | **CRITICAL (IDOR).** Cross-tenant supplier/product linking & stock mutation. Enforce `companyId` inside `purchaseService` transactions. |
| **Sales** | `saleRoutes.js` | 8 (list, export, create, detail, update, delete/cancel, payments) | `protect`; Staff filtered to `soldBy: req.user._id`, Admin unscoped | **CRITICAL (Admin IDOR / Staff cross-tenant SKU).** Staff can sell Tenant B's `productId`! Scope `Product`, `Sale`, `InventoryLog` by `companyId` in `saleService`. |
| **Reports** | `reportRoutes.js` | 7 (`sales`, `purchases`, `inventory`, `profit`, `product-performance`, `supplier-performance`, `export`) | `protect` + `authorize('admin')`; unscoped queries | **CRITICAL.** Scope every report query & aggregation by `companyId`. |
| **Staff** | `staffRoutes.js` | 7 (list, create, detail, update, delete, reset-password, toggle-status) | `protect` + `authorize('admin')`; global `User` queries & `activeAdminCount` | **CRITICAL (IDOR).** Migrate from mutating global `User` to managing `Membership` for `req.companyId` (keep `User` credentials personal; use `Membership.status` / `permissions`!). |
| **Settings** | `settingRoutes.js` | 6 (`GET`, `business-profile`, `invoice`, `preferences`, `security-policies`, `change-password`) | `protect` + `authorize('admin')`; `Setting.findOne()` singleton | **CRITICAL.** Scope `Setting` per `companyId` (move global platform security defaults to `PlatformSetting` & move `/change-password` to personal `/api/account/password`). |
| **Notifications** | `notificationRoutes.js` | 6 (list, low-stock, read-all, clear-all, mark read, delete) | `protect`; Staff filtered to `module IN ['products','sales']` | **CRITICAL (IDOR).** Add `companyId` + optional `targetUserId` (for staff connection notifications). |
| **Activity Logs** | `activityLogRoutes.js` | 1 (`GET /`) | `protect` + `authorize('admin')`; unscoped `ActivityLog.find` | **CRITICAL.** Add `companyId: req.companyId` filter; create separate `PlatformAuditLog` for Super Admin. |
| **Inventory** | `inventoryRoutes.js` | 1 (`GET /ledger`) | `protect` + `authorize('admin')`; unscoped `InventoryLog` | **CRITICAL.** Pass `companyId: req.companyId` to `getInventoryLedger`. |
| **Dashboard** | `dashboardRoutes.js` | 1 (`GET /summary`) | `protect`; Staff filters `Sale`/`ActivityLog` by `user._id`, but `Product` & `Setting` are global! | **CRITICAL.** Even Staff dashboard leaks global `Product` catalog counts! Scope every query/pipeline by `companyId`. |

---

## 7. Existing Frontend Audit (Verified)

- **State & API Client:** `client/src/services/api.js` uses `withCredentials: true`, `baseURL: '/api'`, in-memory `X-CSRF-Token`, single-flight `refreshPromise` on `401`, and dispatches `inventiq:auth-expired`. Zero auth tokens in `localStorage`/`sessionStorage`.
- **Single-Company Assumptions Found:**
  - `client/src/hooks/useBusinessIdentity.js`: Fetches `GET /settings` only if `isAdmin` (`Staff` sees hardcoded `'InventIQ'` / `'₹'`). In v3.0, `/api/auth/me` should return lightweight `company` branding (`companyName`, `currencySymbol`, `logo`) for all approved company members!
  - `client/src/context/AuthContext.jsx`: Exposes binary `isAdmin` / `isStaff`. Must evolve to expose `platformRole`, `accountStatus`, `company`, `membership`, `permissions`, `pendingRequest`, and workspace helpers (`isSuperAdmin`, `isCompanyAdmin`, `isConnectedStaff`, `isUnconnectedStaff`, `hasPermission(perm)`).
  - `client/src/routes/ProtectedRoute.jsx` & `client/src/config/navigation.js`: Hardcode `roles: ['admin', 'staff']`. Must support workspace gating (`platform`, `company_admin`, `staff_unconnected`, `staff_connected`) plus permission-filtered navigation.

---

## 8. Single-Company Assumptions Summary

1. **No Tenant Discriminator:** Zero collections store `companyId`.
2. **Global Uniqueness Collisions:** `Product.sku`, `Product.barcode`, `Category.categoryName`, `Sale.invoiceNumber`, `Purchase.invoiceNumber` are globally unique.
3. **Role Lives on `User`:** `User.role` assumes every user is permanently a single company's Admin or Staff.
4. **Singleton `Setting`:** `Setting.findOne()` stores one business profile and one set of security policies for the whole database.
5. **Global Notifications & Logs:** `Notification.isRead` and `ActivityLog` have no company boundary; `User` has no `emailVerified` or Super Admin platform role.
6. **Binary Frontend Shell:** `AuthContext`, `ProtectedRoute`, `navigation.js`, and `useBusinessIdentity.js` assume every authenticated user belongs to one store.

---

## 9. Proposed Multi-Tenant SaaS Architecture

### Shared Database vs. Separate Database per Company
| Criterion | Shared Atlas DB + Strict `companyId` Isolation (**Recommended**) | Database-per-Company |
| :--- | :--- | :--- |
| **Render Free / Atlas M0 Compatibility** | Single connection pool (`maxPoolSize: 20`); works seamlessly on Atlas M0 Free (`500` max connections, `100` DB limit avoided) | Quickly hits Atlas M0 connection & database limits as tenants grow |
| **Schema & Index Management** | One `syncIndexes()` deployment across 17 collections | Must migrate/sync indexes across $N$ databases |
| **Cross-Tenant Risk** | Relies on mandatory `companyId` middleware + query scoping + automated cross-tenant tests | Physical namespace separation |
| **Platform Analytics (Super Admin)** | Fast metadata aggregations over `companies` & `memberships` | Requires iterating across $N$ DB connections |

**Decision:** Use **Shared MongoDB Atlas Database (`inventiq`) with mandatory `companyId` row-level isolation**, enforced via central auth/tenant context middleware, service-layer `companyId` guards, and automated cross-tenant isolation tests.

```mermaid
flowchart TB
  User["User Identity (Global)<br/>email, passwordHash, emailVerified, platformRole"]
  Membership["Membership (Source of Truth)<br/>companyId, userId, companyRole, permissions[], status"]
  Company["Company Workspace<br/>companyName, slug, status, connectionIdHash/code"]
  Data[("Tenant-Scoped Business Collections<br/>products, categories, suppliers, purchases, sales,<br/>inventorylogs, notifications, activitylogs, settings")]

  User -->|"1 : N (v3.0 enforces 1 active)"| Membership
  Membership -->|"N : 1"| Company
  Company -->|"1 : N (companyId required)"| Data
```

### Source of Truth Matrix
| Concept | Authoritative Source of Truth |
| :--- | :--- |
| **Platform Role** (`super_admin` \| `user`) | `User.platformRole` (never writable via public APIs) |
| **Account Status & Email Verification** | `User.status` (`active` \| `suspended`) + `User.emailVerified` |
| **Company Ownership** | `Company.ownerUserId` + `Membership` (`companyRole: 'company_admin'`) |
| **Company Membership & Role** | `Membership` (`companyId`, `userId`, `companyRole: 'company_admin' \| 'staff'`, `status: 'active' \| 'suspended' \| 'removed'`) |
| **Staff Permissions** | `Membership.permissions[]` (fine-grained keys, e.g., `pos:create`, `sales:read_own`, `products:read`, `inventory:adjust`) |
| **Company Workspace Status** | `Company.status` (`pending_setup` \| `active` \| `suspended`) |
| **Active Workspace Context** | Resolved server-side in `protect` from DB `Membership` + `Company` (never trusted from request body/headers) |

---

## 10. Proposed Database Schemas & Relationships (17 Collections)

```mermaid
erDiagram
  USERS ||--o{ SESSIONS : "owns"
  USERS ||--o{ MEMBERSHIPS : "holds"
  USERS ||--o{ CONNECTIONREQUESTS : "submits"
  COMPANIES ||--o{ MEMBERSHIPS : "has"
  COMPANIES ||--o{ CONNECTIONREQUESTS : "receives"
  COMPANIES ||--o{ COMPANYINVITES : "issues"
  COMPANIES ||--|| SETTINGS : "configures"
  COMPANIES ||--o{ CATEGORIES : "owns"
  COMPANIES ||--o{ SUPPLIERS : "owns"
  COMPANIES ||--o{ PRODUCTS : "owns"
  COMPANIES ||--o{ PURCHASES : "owns"
  COMPANIES ||--o{ SALES : "owns"
  COMPANIES ||--o{ INVENTORYLOGS : "records"
  COMPANIES ||--o{ NOTIFICATIONS : "emits"
  COMPANIES ||--o{ ACTIVITYLOGS : "audits"
  USERS ||--o{ PLATFORMAUDITLOGS : "platform_actor"
```

### New SaaS Collections
1. **`companies` (`Company.js`)**: `companyName`, `slug` (unique), `ownerUserId` (`User`), `status` (`'active'|'suspended'`), `connectionCode` (or HMAC/normalized lookup token — see Section 15), `connectionCodeRotatedAt`, `connectionCodeExpiresAt` (optional), `onboardingCompletedAt`, `suspendedReason`, `suspendedAt`, `timestamps`.
2. **`memberships` (`Membership.js`)**: `userId` (`User`, req), `companyId` (`Company`, req), `companyRole` (`'company_admin'|'staff'`), `employeeId`, `permissions` (`[String]`), `status` (`'active'|'suspended'|'removed'`), `joinedAt`, `approvedBy` (`User`), `suspendedAt`, `removedAt`, `timestamps`.
3. **`connectionrequests` (`ConnectionRequest.js`)**: `userId` (`User`), `companyId` (`Company`), `connectionCodeUsed`, `status` (`'pending'|'approved'|'rejected'|'cancelled'|'expired'`), `message`, `reviewedBy` (`User`), `reviewedAt`, `rejectionReason`, `expiresAt`, `timestamps`.
4. **`companyinvites` (`CompanyInvite.js`)** *(extensible Phase 2+/3+ invite flow)*: `companyId`, `email`, `invitedBy`, `companyRole`, `permissions`, `tokenHash`, `status` (`'pending'|'accepted'|'revoked'|'expired'`), `expiresAt`.
5. **`platformauditlogs` (`PlatformAuditLog.js`)**: `actorUserId` (`User`), `action`, `targetType` (`'company'|'user'|'platform_setting'`), `targetId`, `description`, `metadata` (sanitized), `ipAddress`, `timestamps`. *(Strictly platform metadata — zero confidential company inventory/sales snapshots.)*

### Modified Existing Collections
- **`users`**: Add `platformRole` (`'super_admin'|'user'`, default `'user'`), `intendedAccountType` (`'company_admin'|'staff'`, used during unverified/onboarding UX only), `emailVerified` (`Boolean`, default `false`), `emailVerificationTokenHash` (`select: false`), `emailVerificationExpiresAt`, `passwordResetTokenHash` (`select: false`), `passwordResetExpiresAt`. Remove `role` and `employeeId` as authorization sources after migration (moved to `Membership`).
- **`sessions`**: Add optional `activeCompanyId` (`Company`, null for `super_admin` or unconnected staff), `platformRole`.
- **`settings`**: Add `companyId` (`Company`, unique 1:1 per company for business profile, invoice prefixes, preferences, company session timeout). Separate platform-wide defaults (e.g., global min password length, max login attempts, email verification TTL) into `PlatformSetting` or `env` + `PlatformSetting`.
- **`products`, `categories`, `suppliers`, `purchases`, `sales`, `inventorylogs`, `activitylogs`, `notifications`, `idempotencyrecords`**: Add `companyId` (`Company`, `required: true`, `index: true`). Add optional `targetUserId` on `notifications` for staff-specific alerts (connection request approved/rejected).

---

## 11. Proposed Indexes & Constraints

| Collection | Keep Globally Unique | Convert / Create Company-Scoped Compound Indexes |
| :--- | :--- | :--- |
| `users` | `email` (unique), `emailVerificationTokenHash` (sparse), `passwordResetTokenHash` (sparse) | `{ platformRole: 1, isActive: 1 }` |
| `companies` | `slug` (unique), `connectionCode` (unique) | `{ status: 1, createdAt: -1 }`, `{ ownerUserId: 1 }` |
| `memberships` | Partial unique active membership per user (single-company v3.0): `{ userId: 1 }` where `status: 'active'` (easily relaxed later by dropping this partial index!) | `{ companyId: 1, userId: 1 }` (unique), `{ companyId: 1, employeeId: 1 }` (unique, sparse), `{ companyId: 1, status: 1, companyRole: 1 }` |
| `connectionrequests` | None | `{ companyId: 1, userId: 1 }` partial unique where `status: 'pending'`; `{ userId: 1, status: 1, createdAt: -1 }`; `{ companyId: 1, status: 1, createdAt: -1 }` |
| `categories` | None | `{ companyId: 1, categoryName: 1 }` (unique), `{ companyId: 1, isActive: 1, categoryName: 1 }` |
| `products` | None | `{ companyId: 1, sku: 1 }` (unique), `{ companyId: 1, barcode: 1 }` (unique, sparse), `{ companyId: 1, status: 1, category: 1, stockQuantity: 1 }` |
| `suppliers` | None | `{ companyId: 1, email: 1 }`, `{ companyId: 1, isActive: 1, supplierName: 1 }` |
| `sales` | None | `{ companyId: 1, invoiceNumber: 1 }` (unique), `{ companyId: 1, status: 1, saleDate: -1 }`, `{ companyId: 1, soldBy: 1, status: 1, saleDate: -1 }` |
| `purchases` | None | `{ companyId: 1, invoiceNumber: 1 }` (unique), `{ companyId: 1, status: 1, purchaseDate: -1 }`, `{ companyId: 1, supplier: 1, status: 1, purchaseDate: -1 }` |
| `inventorylogs` | None | `{ companyId: 1, operationId: 1, product: 1, type: 1 }` (unique), `{ companyId: 1, product: 1, createdAt: -1 }` |
| `notifications` | None | `{ companyId: 1, isRead: 1, module: 1, createdAt: -1 }`, `{ targetUserId: 1, isRead: 1, createdAt: -1 }` |
| `activitylogs` | None | `{ companyId: 1, createdAt: -1 }`, `{ companyId: 1, module: 1, createdAt: -1 }` |
| `settings` | None | `{ companyId: 1 }` (unique) |
| `idempotencyrecords` | None | `{ companyId: 1, user: 1, scope: 1, key: 1 }` (unique), `{ expiresAt: 1 }` (TTL `0`) |

---

## 12. Super Admin Architecture

- **Zero Self-Registration:** Public registration endpoints only permit `intendedAccountType` `'company_admin'` or `'staff'`. `User.platformRole` defaults to `'user'` and is stripped by Zod validators on all public/company endpoints.
- **Provisioning:** Dedicated CLI script (`server/src/scripts/seedSuperAdmin.js`, invoked only locally/administratively via `INITIAL_SUPER_ADMIN_*` env vars, never via web API).
- **Authentication & Planned MFA:** Dedicated Super Admin login flow (or `/login` recognizing `platformRole === 'super_admin'`), strict rate-limiting, `ActivityLog`/`PlatformAuditLog` recording, and **mandatory TOTP MFA** (`speakeasy` / WebAuthn TOTP secret encrypted at rest + recovery codes) scheduled in the auth hardening phase before exposing Super Admin publicly.
- **Data Privacy Boundary:** Super Admin routes (`/api/super-admin/*`) query **only** `Company`, `User` metadata, `Membership` counts, `PlatformAuditLog`, and health metrics. Super Admin has **no** default read/write endpoints for tenant `products`, `sales`, `purchases`, `customers`, or `reports`. Any future support impersonation must require explicit tenant opt-in, time-bounded token (`<= 15m`), and immutable audit logging.

---

## 13. Company Admin Onboarding Pipeline

```mermaid
flowchart LR
  A["Public Register<br/>(POST /api/auth/register/company-admin)"] --> B["Email Verification<br/>(POST /api/auth/verify-email)"]
  B --> C["Login / Session<br/>(un-onboarded state)"]
  C --> D["Company Setup Form<br/>(POST /api/onboarding/company<br/>+ Idempotency-Key)"]
  D --> E["MongoDB ACID Tx:<br/>Create Company + Setting +<br/>Membership(company_admin) +<br/>Generate Connection ID"]
  E --> F["Company Admin Dashboard"]
```

- **Duplicate Prevention & Atomicity:** Onboarding (`POST /api/onboarding/company`) requires `emailVerified: true`, checks that the user does not already own/belong to an active company, enforces `Idempotency-Key` (`scope: 'company_onboarding'`), and wraps `Company.create` + `Setting.create` + `Membership.create({ companyRole: 'company_admin', status: 'active' })` in `runInTransaction` so partial companies or orphaned memberships cannot occur.

---

## 14. Staff Onboarding Pipeline

```mermaid
flowchart LR
  A["Public Register<br/>(POST /api/auth/register/staff)"] --> B["Email Verification"]
  B --> C["Unconnected Staff Dashboard"]
  C --> D["Lookup Company ID<br/>(POST /api/staff/onboarding/lookup-company)"]
  D --> E["Limited Preview:<br/>companyName + city/country only"]
  E --> F["Submit Request<br/>(POST /api/staff/onboarding/requests)"]
  F --> G{"Company Admin Review"}
  G -->|"Approve (ACID Tx)"| H["Membership Active +<br/>Notification + Staff Dashboard"]
  G -->|"Reject / Cancel / Expire"| I["Request Closed +<br/>Notification + Retry Allowed"]
```

- **Affordable Email Verification & Recovery:** Use **Resend** (free tier: 3,000 emails/month) or **Brevo** (free tier: 300 emails/day) via HTTPS API (prefer HTTPS API over raw SMTP ports, which Render free-tier or outbound filters can throttle), storing only SHA-256 hashes of 32-byte random verification/reset tokens with short TTLs (`24h` verify, `30m` reset) and returning generic `200` responses on forgot-password/resend to prevent email enumeration.

---

## 15. Company Connection ID Architecture

- **Format & Entropy:** Non-sequential, human-typeable cryptographically random token such as `IQ-XXXX-XXXX-XXXX` (using 12 base32/Crockford characters = 60 bits of entropy, or 16 chars = 80 bits via `crypto.randomBytes`), completely independent of MongoDB `Company._id`.
- **Normalization & Indexing:** Trim whitespace, uppercase, strip optional hyphens (`IQXXXXXXXXXXXX` canonicalized or hyphen-normalized) before lookup against a unique index on `Company.connectionCode`.
- **Brute-Force & Enumeration Protection:**
  - Dedicated strict rate limiter on lookup & request submission (e.g., `5` attempts / 15m per IP + per `userId` lockout backoff).
  - Lookup (`POST /api/staff/onboarding/lookup-company`) discloses **only** minimal identity (`companyName`, `city`, `country`, `logoUrl`) — never owner email, GSTIN, phone, or staff counts.
  - Possession of a Connection ID **never** grants workspace access; it only allows submitting a `ConnectionRequest`.
- **Rotation & Pending Requests:** Company Admins can rotate `connectionCode` (`POST /api/company/connection-id/rotate`) atomically:
  - Previously submitted `pending` requests remain valid for review (audited with `connectionCodeUsed`) OR can optionally be bulk-expired if the admin selects `"Invalidate pending requests"`.
  - Unsubmitted lookups using the old code immediately fail (`404`/`400` generic message).

---

## 16. Connection Request State Machine

```mermaid
stateDiagram-v2
  [*] --> pending : Staff submits valid Connection ID
  pending --> approved : Company Admin approves (ACID Tx + Membership created)
  pending --> rejected : Company Admin rejects
  pending --> cancelled : Staff cancels own request
  pending --> expired : TTL / Admin bulk-expire on code rotation
  approved --> [*]
  rejected --> [*]
  cancelled --> [*]
  expired --> [*]
```

- **Atomic Concurrency & Transition Rules:**
  - **Duplicate Pending Guard:** Partial unique index `{ companyId: 1, userId: 1 }` where `status: 'pending'` prevents concurrent duplicate pending requests.
  - **Approval Atomicity:** `ConnectionRequest.findOneAndUpdate({ _id, companyId: req.companyId, status: 'pending' }, { $set: { status: 'approved', reviewedBy: req.user._id, reviewedAt: now } }, { session, new: true })` inside `runInTransaction` guarantees **approved vs rejected** race safety and prevents duplicate memberships.
  - **Eligibility Guards:** Verify `Company.status === 'active'`, target `User.isActive === true && User.emailVerified === true`, `req.user._id !== request.userId` (cannot self-approve), and user has no other active `Membership` (partial unique index `{ userId: 1 }` where `status: 'active'`).
  - **Membership Removal / Suspension:** Immediately sets `Membership.status = 'suspended' | 'removed'`, revokes active `Session`s for `(userId, companyId)`, denies workspace access on the next request via `requireCompanyMembership`, and **preserves** historical `Sale.soldBy`, `Purchase.purchasedBy`, and `InventoryLog.performedBy` references.

---

## 17. Membership & Permission Architecture

Standard granular permission keys assigned to `Membership.permissions[]` (with `company_admin` implicitly granted full company permissions):
- **Catalog:** `products:read`, `products:write`, `products:export`, `categories:read`, `categories:write`, `suppliers:read`, `suppliers:write`
- **Commerce & Ledger:** `pos:operate`, `sales:read_own`, `sales:read_all`, `sales:manage`, `purchases:read`, `purchases:write`, `inventory:read`, `inventory:adjust`
- **Analytics & Admin:** `reports:read`, `reports:export`, `staff:manage`, `requests:manage`, `settings:manage`, `activity_logs:read`

Default Staff preset on approval: `['products:read', 'categories:read', 'pos:operate', 'sales:read_own']`.

---

## 18. Proposed API Architecture

- **Public Auth & Onboarding:** `POST /api/auth/register/company-admin`, `POST /api/auth/register/staff`, `POST /api/auth/verify-email`, `POST /api/auth/resend-verification`, `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`, `POST /api/auth/login`, `POST /api/auth/refresh`, `POST /api/auth/logout`, `GET /api/auth/me` (returns `{ user, company, membership, pendingRequest, csrfToken }`).
- **Company Onboarding:** `POST /api/onboarding/company` (verified Company Admin creates workspace).
- **Staff Onboarding:** `POST /api/staff/onboarding/lookup-company`, `POST /api/staff/onboarding/requests`, `GET /api/staff/onboarding/requests`, `DELETE /api/staff/onboarding/requests/:id` (cancel pending).
- **Company & Membership Management (Company Admin):** `GET/PUT /api/company`, `GET /api/company/connection-id`, `POST /api/company/connection-id/rotate`, `GET /api/company/connection-requests`, `POST /api/company/connection-requests/:id/approve`, `POST /api/company/connection-requests/:id/reject`, `GET/PUT/DELETE /api/staff/:membershipId`, `PUT /api/staff/:membershipId/permissions`, `PUT /api/staff/:membershipId/status`.
- **Personal Account (All Authenticated):** `GET/PUT /api/account/profile`, `PUT /api/account/password`.
- **Tenant Operational Modules (`/api/products`, `/api/categories`, `/api/suppliers`, `/api/purchases`, `/api/sales`, `/api/inventory/ledger`, `/api/reports`, `/api/dashboard`, `/api/notifications`, `/api/activity-logs`, `/api/settings`):** Preserve existing v2.0 routes for backward UI compatibility, strictly guarded by `protect` → `requireCompanyMembership` → `requirePermission(...)` and scoped by `req.companyId`.
- **Super Admin (`/api/super-admin/*`):** `GET /overview`, `GET/PATCH /companies`, `GET /companies/:id` *(metadata + counts only)*, `GET/PATCH /users`, `GET /audit-logs`, `GET /security-events`, `GET/PUT /platform-settings`.

---

## 19. Proposed Frontend Route Architecture

- **Public (`AuthLayout`):** `/`, `/login`, `/register` (Account Type Selector), `/register/company-admin`, `/register/staff`, `/verify-email`, `/forgot-password`, `/reset-password`.
- **Super Admin (`SuperAdminLayout`, `platformRole === 'super_admin'`):** `/super-admin`, `/super-admin/companies`, `/super-admin/companies/:id`, `/super-admin/users`, `/super-admin/analytics`, `/super-admin/security-events`, `/super-admin/audit-logs`, `/super-admin/settings`, `/super-admin/profile`.
- **Company Onboarding (`company_admin` without company):** `/onboarding/company`.
- **Company Admin (`DashboardLayout`):** Existing `/dashboard`, `/products`, `/categories`, `/suppliers`, `/purchases`, `/sales`, `/pos`, `/reports`, `/notifications`, `/activity-logs`, `/settings` + `/inventory`, `/staff`, `/connection-requests`, `/company-connection`, `/profile`.
- **Unconnected Staff (`StaffOnboardingLayout`):** `/staff/onboarding`, `/staff/requests`, `/staff/notifications`, `/profile`, `/account-settings`.
- **Connected Staff (`DashboardLayout`, permission-filtered):** `/dashboard`, authorized modules (`/products`, `/pos`, `/sales`), `/notifications`, `/membership`, `/profile`, `/account-settings`.

---

## 20. Tenant Isolation Strategy

10-Stage Mandatory Request Pipeline (`authMiddleware.js` + Service Layer):
```
1. protect (HS256 JWT + Session active)
2. Active User (user.isActive && user.emailVerified for tenant routes)
3. Session validity (Session.revokedAt == null && not expired)
4. Platform Role check (requirePlatformRole('super_admin') vs tenant 'user')
5. Active Membership lookup (Membership.findOne({ userId, status: 'active' }))
6. Active Company check (Company.status === 'active')
7. Company Role check (requireCompanyRole(...))
8. Permission check (requirePermission(...))
9. Resource Ownership (e.g., sales:read_own -> soldBy === user._id)
10. Tenant-Scoped DB Operation (companyId: req.companyId on EVERY query/tx/agg)
```
- **Immediate Invalidation Without Shortening Access JWT Further:** Because `protect` + `requireCompanyMembership` checks live `Membership.status` and `Company.status` on MongoDB (indexed `{ userId: 1 }` partial unique / `_id` lookup, `< 2ms`), suspending a company or revoking a staff membership blocks API access **immediately on the very next request**, even before the 15m JWT expires.
- **Anti-Injection Rule:** Reject or ignore any `companyId`/`tenantId` sent in `req.body` or `req.query`; `req.companyId` comes **exclusively** from the verified server-side `Membership`.

---

## 21. Security Threat Assessment

| Severity | Threat / Vulnerability | Affected Components (v2.0) | Impact & Mitigation |
| :---: | :--- | :--- | :--- |
| **CRITICAL** | Cross-tenant IDOR & data leakage | All 11 domain controllers (`productController`, `saleController`, etc.) | Unscoped `findById(id)` / `find({})`. **Mitigation:** Mandatory `companyId: req.companyId` on every query & `findOne({ _id, companyId })`. |
| **CRITICAL** | Cross-tenant stock mutation via `Sale`/`Purchase` items | `saleService.js`, `purchaseService.js`, `inventoryService.js` | `Product.find({ _id: { $in } })` without `companyId` allows selling/restocking another company's SKU. **Mitigation:** Scope `Product`, `Supplier`, `InventoryLog` inside ACID tx by `companyId`. |
| **CRITICAL** | Global `Setting` overwrite & policy tampering | `settingController.js`, `securityPolicy.js` | `Setting.findOne()` shared globally. **Mitigation:** Per-company `Setting` (`companyId` unique) + isolated `PlatformSetting`. |
| **CRITICAL** | Privilege escalation to `super_admin` or `company_admin` | `authController.js`, `staffController.js`, Zod validators | Mass assignment of `platformRole` / `companyRole`. **Mitigation:** Strip privilege fields in Zod; provision Super Admin via CLI only. |
| **HIGH** | Connection ID brute-force & company enumeration | New Connection ID endpoints | Guessing `connectionCode`. **Mitigation:** 60–80 bit random codes, strict IP + user rate limiting, minimal disclosure (`companyName`, `city` only). |
| **HIGH** | Duplicate / concurrent approval race creating double memberships | New Connection Request approval handler | Concurrent clicks creating 2 memberships. **Mitigation:** Partial unique index + atomic `findOneAndUpdate({ status: 'pending' })` inside `runInTransaction`. |
| **HIGH** | Stale permissions / suspended company access via active JWT | `authMiddleware.js` | Old 15m JWT remaining valid after suspension. **Mitigation:** Check live `Membership.status` and `Company.status` per request in `requireCompanyMembership`. |
| **HIGH** | Self-approval or cross-company approval of `ConnectionRequest` | Connection Request controller | Staff approving own request or Admin approving Tenant B. **Mitigation:** Enforce `request.companyId.equals(req.companyId)` and `request.userId !== req.user._id`. |
| **HIGH** | Super Admin account compromise | New Super Admin workspace | Platform-wide impact. **Mitigation:** CLI-only provisioning, mandatory TOTP MFA, strict audit logging, zero default tenant business-data access. |
| **HIGH** | Migration corruption / partial company onboarding | Migration & onboarding scripts | Partial company without settings/membership. **Mitigation:** Wrap onboarding in `runInTransaction` + idempotency; rehearsal + backup before migration. |
| **MEDIUM** | Cross-tenant export / report / notification / cache leakage | `reportController.js`, `notificationController.js`, `activityLogController.js` | Unscoped aggregations & global `Notification.isRead`. **Mitigation:** `companyId` `$match` first in all pipelines; `targetUserId` for staff alerts. |
| **MEDIUM** | Unverified email account abuse or enumeration | Registration / forgot-password | Enumerating registered emails. **Mitigation:** Generic `200` responses on forgot/resend; block company onboarding & connection requests until `emailVerified === true`. |
| **LOW** | NoSQL injection via nested keys in new filters | `securityMiddleware.js` | Already mitigated by `sanitizeRequest` + Zod validation; ensure new routes apply both. |

---

## 22. Data Migration Strategy (InventIQ 2.0 → 3.0)

1. **Pre-Migration Backup:** Export compressed EJSON/BSON archive of Atlas `inventiq` (`users: 3`, `categories: 5`, `suppliers: 5`, `products: 15`, `purchases: 15`, `sales: 34`, `inventorylogs: 4`, `notifications: 3`, `activitylogs: 20`, `settings: 1`).
2. **Idempotent Migration Script (`server/src/scripts/migrateV2ToV3.js` with `--dry-run` & `--execute`):**
   - Create Company #1 (`"Shree Electronics & Mobile Accessories"`, `status: 'active'`, generated `connectionCode`) from existing singleton `Setting` + `admin@inventiq.com` (`_id: 6b13e4cf06a4b224808e14a3`).
   - Update existing `users` (`emailVerified: true`, `platformRole: 'user'`), preserving `_id`s and bcrypt hashes.
   - Create `Membership` docs preserving `employeeId` (`EMP-1001` → `company_admin`; `EMP-1002`, `EMP-1003` → `staff` with default permissions).
   - Backfill `companyId` onto all `Setting`, `Category`, `Supplier`, `Product`, `Purchase`, `Sale`, `InventoryLog`, `Notification`, and `ActivityLog` documents without altering any `_id`, financial amount, `paidAmount: null` legacy partial payment, or existing `InventoryLog` history.
   - Drop legacy global single-field unique indexes (`sku_1`, `barcode_1`, `categoryName_1`, `invoiceNumber_1`) and run `syncIndexes()` for compound `{ companyId, ... }` unique indexes.
   - Revoke active `Session`s and clear `IdempotencyRecord`s so users log into fresh v3.0 workspace sessions cleanly.
3. **Verification & Rollback:** Run staging rehearsal on `inventiq_staging`, reconcile `294` stock units, `₹2,35,950` cost valuation, `₹3,68,606` retail valuation, `₹81,986` net sales, `₹29,126` gross profit, and `₹1,90,650` purchases; restore from backup archive if any check fails.

---

## 23. Testing Strategy

- **Unit Tests:** Connection ID generator/normalizer, permission resolver, connection request transition validator, password/token hashers.
- **Multi-Tenant Integration & Security Tests (2+ Companies: Company A & Company B):**
  - Cross-tenant isolation across all 76+ endpoints (IDOR `GET/PUT/DELETE`, bulk actions, CSV/XLSX exports, reports, dashboard, ledger, notifications).
  - Unconnected staff blocked from company APIs; Staff cannot approve own request; Company A Admin cannot approve Company B request; duplicate pending request blocked; concurrent approvals create exactly 1 active membership; invalid state transitions fail; revoked membership & suspended company block access immediately; `POST /register` cannot create `super_admin` or escalate permissions; company-scoped SKU/invoice uniqueness allows matching SKUs across Company A & Company B while rejecting duplicates within the same company; cross-company `Product`/`Supplier`/`Category` refs rejected in `Sale`/`Purchase` transactions.
- **Migration & E2E Tests:** Dry-run + idempotent re-run migration tests on isolated `rs0` DB; Playwright multi-role E2E (Super Admin, Company Admin onboarding, Staff Connection ID onboarding, responsive + WCAG `axe-core`).

---

## 24. Deployment & Development Strategy

- **Zero Disruption to Live v2.0:** Keep `main` / `https://inventiq-5gk1.onrender.com` untouched on Atlas `inventiq` during v3.0 development.
- **Branch & Environments:** Create `feat/inventiq-3.0-saas` branch; use local `inventiq_v3_dev` (`127.0.0.1:27019`), `inventiq_test` (`127.0.0.1:27018`), and an isolated Atlas `inventiq_v3_staging` database before touching production `inventiq`.
- **Free-Tier Constraints:** Render Free web service (`512 MB` RAM, 15m idle cold start) and Atlas M0 Free (`512 MB` storage, `500` connections) fit the shared-DB multi-tenant model; use HTTPS email API (Resend/Brevo free tier) rather than SMTP.

---

## 25. Phase-Wise Implementation Roadmap

1. **Phase 2 — Core Multi-Tenant Data Layer & Auth Context:** Add `Company`, `Membership`, `ConnectionRequest`, `CompanyInvite`, `PlatformAuditLog`; add `companyId` & compound indexes to existing models; upgrade `protect` + `requireCompanyMembership` + `requirePermission`; update `AuthContext` & `ProtectedRoute`.
2. **Phase 3 — Tenant-Isolated Backend Services & Controllers:** Scope all 11 operational modules (`services/*`, `controllers/*`, `reports`, `dashboard`, `notifications`, `settings`) strictly by `req.companyId`.
3. **Phase 4 — Registration, Email Verification & Onboarding Pipelines:** Public Company Admin & Staff registration, email verification/recovery, Company Setup tx, Connection ID lookup/rotation, and Connection Request state machine.
4. **Phase 5 — Super Admin Workspace & Frontend Workspaces:** Build Super Admin UI/APIs, Company Admin Connection Request/Membership UI, Unconnected Staff Onboarding UI, and permission-filtered Connected Staff UI.
5. **Phase 6 — Migration Rehearsal, Security/Concurrency Test Suite & Cutover:** Run `migrateV2ToV3.js` rehearsal on staging, pass full multi-tenant & Playwright E2E suites, backup production, execute cutover, and verify live.

---

## 26. Open Architectural Decisions (Confirm Before Phase 2)

1. **Email Provider for Verification & Password Reset:** Confirm **Resend** vs **Brevo** free-tier API key provisioning (`RESEND_API_KEY` / `BREVO_API_KEY`).
2. **Super Admin MFA Enforcement Timeline:** Confirm whether TOTP MFA (`speakeasy` QR enrollment) should be implemented directly in Phase 2/5 before any Super Admin production login.
3. **Connection Code Rotation Default:** Confirm whether rotating a Company Connection ID should leave existing `pending` requests reviewable by default or auto-expire all `pending` requests.
4. **Single vs. Multi-Company Staff Switching:** Phase 1 recommends enforcing **one active `Membership` per Staff user** via a partial unique index while keeping `Membership` `N:M`-ready in schema for future workspace switching.

---

## 27. Critical Blockers & Dependencies

- **Production Secret Provisioning:** Email API key (`RESEND_API_KEY`/`BREVO_API_KEY`) and `SUPER_ADMIN_TOTP_ENCRYPTION_KEY` will be needed for v3.0 staging/production.
- **Index Drop Sequence on Live Migration:** Existing global unique indexes (`sku_1`, `barcode_1`, `categoryName_1`, `invoiceNumber_1`) must be dropped before creating `{ companyId, ... }` compound unique indexes if zero-downtime migration runs on `inventiq`.
- **v2.0 CSP Follow-up:** Note that commit `be79c3a` (external `/theme-init.js`) is pushed to `main` on GitHub and ready whenever you trigger a Render deploy on v2.0.

---

## 28. Final Audit Verdict

**Audit Verdict: PASS (Ready for Phase 2 upon Approval)**

The InventIQ 2.0 codebase is clean, modular, transaction-safe, and well-tested (`100` passing Vitest tests + Playwright E2E), providing a solid foundation for InventIQ 3.0. All single-company assumptions across schemas, 76 API endpoints, services, and React state have been mapped with concrete, low-risk multi-tenant replacements. No source code, database records, or live deployments were modified during Phase 1.
