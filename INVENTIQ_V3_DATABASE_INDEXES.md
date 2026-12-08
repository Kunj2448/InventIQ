# InventIQ 3.0 — Multi-Tenant Database Indexes

All company-owned unique constraints are **company-scoped compound or partial unique indexes** prefixed with `companyId` so independent tenants can share identical SKUs, barcodes, category names, supplier GST numbers, invoice numbers, and employee IDs without collision.

## 1. Platform & Tenant Core Indexes

| Model | Key(s) | Options / Partial Filter | Purpose |
|---|---|---|---|
| `User` | `{ email: 1 }` | `unique: true` | Global unique user identity |
| `User` | `{ platformRole: 1, accountStatus: 1 }`, `{ accountType: 1, accountStatus: 1 }` | — | Platform & account filtering |
| `Company` | `{ publicCompanyId: 1 }` | `unique: true` | Public company identifier |
| `Company` | `{ status: 1, createdAt: -1 }`, `{ ownerUserId: 1, status: 1 }` | — | Super Admin & owner lookups |
| `Membership` | `{ companyId: 1, userId: 1 }` | `unique: true` | One row per user-company pair |
| `Membership` | `{ userId: 1 }` | `unique: true, partialFilterExpression: { status: 'active' }` | Enforces at most 1 active membership per user |
| `Membership` | `{ companyId: 1, employeeId: 1 }` | `unique: true, partialFilterExpression: { employeeId: { $gt: '' } }` | Company-scoped employee IDs |
| `CompanyInvite` | `{ codeDigest: 1 }` | `unique: true` | SHA-256 connection code lookup |
| `CompanyInvite` | `{ companyId: 1 }` | `unique: true, partialFilterExpression: { status: 'active' }` | At most 1 active invite per company |
| `ConnectionRequest` | `{ companyId: 1, requesterUserId: 1 }` | `unique: true, partialFilterExpression: { status: 'pending' }` | Prevents duplicate pending requests |
| `ConnectionRequest` | `{ companyId: 1, status: 1, createdAt: -1 }`, `{ requesterUserId: 1, status: 1, createdAt: -1 }`, `{ companyInviteId: 1, status: 1 }` | — | Admin queue, staff status, invite rotation |
| `PlatformSetting` | `{ singletonKey: 1 }` | `unique: true` | Singleton platform config |
| `PlatformAuditLog` | `{ createdAt: -1 }`, `{ companyId: 1, createdAt: -1 }`, `{ actorUserId: 1, createdAt: -1 }`, `{ action: 1, createdAt: -1 }` | — | Append-only platform audit queries |
| `Counter` | `{ companyId: 1, scope: 1 }` | `unique: true` | Atomic company-scoped sequences |
| `Setting` | `{ companyId: 1 }` | `unique: true` | 1:1 settings per company |

## 2. Operational Domain Indexes

| Model | Key(s) | Options / Partial Filter | Purpose |
|---|---|---|---|
| `Category` | `{ companyId: 1, categoryName: 1 }` | `unique: true` | Company-unique category names |
| `Category` | `{ companyId: 1, isActive: 1, categoryName: 1 }` | — | Filtered category listings |
| `Supplier` | `{ companyId: 1, gstNumber: 1 }` | `unique: true, partialFilterExpression: { gstNumber: { $type: 'string', $gt: '' } }` | Company-unique non-empty GSTIN |
| `Supplier` | `{ companyId: 1, isActive: 1, supplierName: 1 }`, `{ companyId: 1, email: 1 }` | — | Filtered supplier listings |
| `Product` | `{ companyId: 1, sku: 1 }` | `unique: true` | Company-unique SKU |
| `Product` | `{ companyId: 1, barcode: 1 }` | `unique: true, partialFilterExpression: { barcode: { $type: 'string', $gt: '' } }` | Company-unique non-empty barcode |
| `Product` | `{ companyId: 1, status: 1, category: 1, stockQuantity: 1 }`, `{ companyId: 1, isActive: 1, status: 1, stockQuantity: 1 }`, `{ companyId: 1, updatedAt: -1 }` | — | Tenant catalog filtering & stock sorting |
| `Product` | `{ companyId: 1, productName: 'text', description: 'text', sku: 'text' }` | — | Company-prefixed catalog text search |
| `Purchase` | `{ companyId: 1, invoiceNumber: 1 }` | `unique: true` | Company-unique purchase invoice |
| `Purchase` | `{ companyId: 1, status: 1, purchaseDate: -1 }`, `{ companyId: 1, supplier: 1, status: 1, purchaseDate: -1 }` | — | Purchase reporting & supplier history |
| `Sale` | `{ companyId: 1, invoiceNumber: 1 }` | `unique: true` | Company-unique sale invoice |
| `Sale` | `{ companyId: 1, status: 1, saleDate: -1 }`, `{ companyId: 1, soldBy: 1, saleDate: -1 }`, `{ companyId: 1, soldBy: 1, status: 1, saleDate: -1 }` | — | Sales reporting & staff ownership |
| `InventoryLog` | `{ companyId: 1, operationId: 1, product: 1, type: 1 }` | `unique: true` | Idempotent ledger writes per tenant |
| `InventoryLog` | `{ companyId: 1, product: 1, createdAt: -1 }`, `{ companyId: 1, type: 1, createdAt: -1 }`, `{ companyId: 1, createdAt: -1 }` | — | Tenant ledger queries |

## 3. Session, Idempotency, Notification & Activity Indexes

| Model | Key(s) | Options | Purpose |
|---|---|---|---|
| `Session` | `{ refreshTokenHash: 1 }`, `{ expiresAt: 1 }` (TTL), `{ user: 1, revokedAt: 1 }`, `{ activeCompanyId: 1, revokedAt: 1 }` | — | Revocable multi-tenant sessions |
| `IdempotencyRecord` | `{ scopeKey: 1, user: 1, scope: 1, key: 1 }` | `unique: true` | `global` vs `company:<id>` idempotency |
| `IdempotencyRecord` | `{ companyId: 1, expiresAt: 1 }`, `{ expiresAt: 1 }` (TTL) | — | Automatic expiry |
| `Notification` | `{ companyId: 1, isRead: 1, module: 1, createdAt: -1 }`, `{ companyId: 1, module: 1, createdAt: -1 }`, `{ recipientUserId: 1, isRead: 1, createdAt: -1 }` | — | Scoped company/account notifications |
| `ActivityLog` | `{ companyId: 1, createdAt: -1 }`, `{ companyId: 1, module: 1, createdAt: -1 }`, `{ companyId: 1, user: 1, createdAt: -1 }`, `{ user: 1, createdAt: -1 }` | — | Append-only company/auth audit trail |
