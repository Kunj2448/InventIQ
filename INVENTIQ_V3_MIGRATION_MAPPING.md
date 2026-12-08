# InventIQ 3.0 — Migration Collection, Field & Index Mapping

## 1. Collection Mapping

| Legacy v2.0 Collection | Target v3.0 Collection | Transformation & Preservation |
|---|---|---|
| *(Derived from `settings` + owner)* | `companies` | Creates 1 legacy company (`CMP-LEGACY-001`), preserves contact/address/GSTIN/logo, assigns single active admin as `ownerUserId`. |
| `users` | `users` | Preserves `_id`, normalized `email`, exact `password` hash, `passwordChangedAt`, `createdAt`, `updatedAt`. Sets `platformRole: 'user'`, `accountType`, `emailVerifiedAt: null`, `accountStatus`. |
| *(Derived from `users`)* | `memberships` | 1:1 membership per user (`admin` → `company_admin`, `staff` → `staff`, inactive → `suspended`), preserves `employeeId`. |
| `settings` | `settings` + `platformsettings` | Legacy business settings → company-scoped `settings` (`companyId`); separate safe defaults → `platformsettings`. |
| `categories`, `suppliers`, `products`, `purchases`, `sales`, `inventorylogs` | Same | Preserves `_id`, timestamps, SKUs, barcodes, stock, prices, financial/payment/cancellation snapshots; adds `companyId`. |
| `notifications` | `notifications` | Preserves `title`, `message`, `isRead`, `createdBy`, timestamps; sets `companyId` and `scope: 'company'`. |
| `activitylogs` | `activitylogs` | Preserves `user`, `action`, `module`, `description`, timestamps; adds `companyId` and sanitizes `metadata`. |
| `idempotencyrecords` | `idempotencyrecords` | Migrates unexpired records only with `companyId` and `scopeKey: 'company:<id>'` to block replays. |
| `sessions` | *(Excluded)* | `0` sessions migrated; users re-authenticate after cutover. |
| *(Initialized)* | `counters` | Initializes `sale_invoice`, `purchase_order`, `employee_seq` via `$max` from historical prefixes. |

---

## 2. User Role & Permission Mapping

| Legacy `User.role` | Legacy `User.isActive` | Target `User.platformRole` | Target `User.accountType` | Target `Membership.companyRole` | Target `Membership.status` | Target Permissions |
|---|---|---|---|---|---|---|
| `admin` | `true` | `user` | `company_admin` | `company_admin` | `active` | Full `PERMISSION_VOCABULARY` (21 keys) |
| `admin` | `false` | `user` | `company_admin` | `company_admin` | `suspended` | Full `PERMISSION_VOCABULARY` (inactive) |
| `staff` | `true` | `user` | `staff` | `staff` | `active` | `DEFAULT_STAFF_PERMISSIONS` (`products:read`, `categories:read`, `pos:operate`, `sales:read_own`) |
| `staff` | `false` | `user` | `staff` | `staff` | `suspended` | `DEFAULT_STAFF_PERMISSIONS` (inactive) |

---

## 3. Legacy Global Index → Multi-Tenant Index Migration Plan

| Collection | Legacy v2.0 Index | Target v3.0 Index |
|---|---|---|
| `products` | `sku_1` (`unique`), `barcode_1` (`unique, sparse`) | `{ companyId: 1, sku: 1 }` (`unique`), `{ companyId: 1, barcode: 1 }` (`unique`, `barcode: { $type: 'string', $gt: '' }`) |
| `categories` | `categoryName_1` (`unique`) | `{ companyId: 1, categoryName: 1 }` (`unique`) |
| `suppliers` | `email_1` | `{ companyId: 1, email: 1 }`, `{ companyId: 1, gstNumber: 1 }` (`unique`, partial) |
| `purchases` | `invoiceNumber_1` (`unique`) | `{ companyId: 1, invoiceNumber: 1 }` (`unique`) |
| `sales` | `invoiceNumber_1` (`unique`) | `{ companyId: 1, invoiceNumber: 1 }` (`unique`) |
| `inventorylogs` | `{ operationId: 1, product: 1, type: 1 }` (`unique`) | `{ companyId: 1, operationId: 1, product: 1, type: 1 }` (`unique`) |
| `idempotencyrecords` | `{ user: 1, scope: 1, key: 1 }` (`unique`) | `{ scopeKey: 1, user: 1, scope: 1, key: 1 }` (`unique`) |
| `settings` | *(singleton)* | `{ companyId: 1 }` (`unique`) |
| `users` | `email_1` (`unique`) | Preserved `{ email: 1 }` (`unique`) + `{ platformRole: 1, accountStatus: 1 }` |

**Safe In-Place Ordering (if ever needed):** 1) Backup & verify → 2) Backfill `companyId` on all docs → 3) Create new `companyId`-prefixed indexes → 4) Validate 100% `companyId` coverage → 5) Drop legacy global unique indexes last. (Separate-DB cutover avoids touching legacy indexes altogether.)
