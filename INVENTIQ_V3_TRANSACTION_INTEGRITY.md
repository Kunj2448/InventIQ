# InventIQ 3.0 — Multi-Tenant Transaction Integrity

## 1. ACID Transaction Boundaries
All stock-mutating and financial operations execute inside MongoDB replica-set transactions (`runInTransaction`):
- `createSaleTransaction`, `updateSaleTransaction`, `cancelSaleTransaction`, `recordSalePaymentTransaction` (`server/src/services/saleService.js`)
- `createPurchaseTransaction`, `updatePurchaseTransaction`, `cancelPurchaseTransaction`, `recordPurchasePaymentTransaction` (`server/src/services/purchaseService.js`)
- `createProduct`, `updateProduct`, `adjustProductStockEndpoint`, `archiveProduct`, `restoreProduct`, `bulkProductAction` (`server/src/controllers/productController.js`)

## 2. In-Transaction Authorization Fence
Both `purchaseService.js` and `saleService.js` invoke `assertActiveTenantAuthorization({ companyId, userId, membershipId, requiredPermissions, session })` inside `runInTransaction(...)`.
If a Staff membership is suspended, removed, or has permissions revoked—or if the Company is suspended—concurrently with a checkout or purchase mutation, the transaction aborts cleanly with `403` before any stock or financial document commits.

## 3. Company-Scoped Sequences & Idempotency
- **Sequences**: `Counter.nextSequence(companyId, 'purchase_order' | 'sale_invoice', session)` generates independent, collision-free invoice numbers per company (`Setting.purchasePrefix` / `Setting.invoicePrefix`).
- **Idempotency**: `executeIdempotent({ userId, companyId, scope, idempotencyKey, payload, workFn })` scopes records by `scopeKey = company:\${companyId}\` so two companies or users never collide or replay each other's operations.

## 4. Stock & Ledger Consistency
- `adjustProductStock` filters `Product.findOneAndUpdate({ _id: productId, companyId, ... })` with conditional `$gte` stock check for deductions, preventing overselling (`409`).
- Every stock mutation appends an immutable `InventoryLog` record with `companyId` and unique `(companyId, operationId)`.
