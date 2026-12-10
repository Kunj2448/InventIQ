# InventIQ 3.0 — Multi-Tenant Business API Architecture

## 1. Overview
InventIQ 3.0 migrates all 11 operational inventory management modules from single-tenant InventIQ 2.0 into a strict `companyId`-isolated multi-tenant SaaS architecture over a shared MongoDB database.

## 2. Migrated Operational Modules
| Module | Route File | Controller | Service(s) |
|---|---|---|---|
| Products | `server/src/routes/productRoutes.js` | `productController.js` | `inventoryService.js` |
| Categories | `server/src/routes/categoryRoutes.js` | `categoryController.js` | — |
| Suppliers | `server/src/routes/supplierRoutes.js` | `supplierController.js` | — |
| Purchases | `server/src/routes/purchaseRoutes.js` | `purchaseController.js` | `purchaseService.js`, `inventoryService.js` |
| Sales & POS | `server/src/routes/saleRoutes.js` | `saleController.js` | `saleService.js`, `inventoryService.js` |
| Inventory Ledger | `server/src/routes/inventoryRoutes.js` | `inventoryRoutes.js` | `inventoryService.js` |
| Reports & Exports | `server/src/routes/reportRoutes.js` | `reportController.js` | `xlsxExport.js` |
| Dashboard Analytics | `server/src/routes/dashboardRoutes.js` | `dashboardController.js` | — |
| Company Settings | `server/src/routes/settingRoutes.js` | `settingController.js` | `securityPolicy.js` |
| Notifications | `server/src/routes/notificationRoutes.js` | `notificationController.js` | `inventoryService.js` |
| Activity Logs | `server/src/routes/activityLogRoutes.js` | `activityLogController.js` | `inventoryService.js` |

## 3. Tenant Authorization & Isolation Layers
1. **Route Entry Guard (`requireOperationalAccess`)**:
   - Validates JWT access token, active `Session`, active `User`, verified email, active `Company`, active `Membership`, and required membership permission(s).
   - Always blocks `platformRole === 'super_admin'` with `403 TENANT_CONTEXT_REQUIRED`.
   - Attaches server-verified `req.companyId` and `req.membershipId` from database-backed `req.authContext` (never trusting client headers/query/body `companyId`).
2. **Controller & Aggregation Scoping**:
   - Every `find`, `findOne`, `countDocuments`, `findOneAndUpdate`, `findOneAndDelete`, and `aggregate` pipeline includes `companyId` (`toObjectId(companyId)` as the first `$match` stage and inside `$lookup` subpipelines).
3. **Cross-Company Foreign-Key Protection**:
   - `Category`, `Supplier`, and `Product` references in product/purchase/sale mutations are verified against `companyId`; cross-company references fail with `403`.
4. **In-Transaction Authorization Fence (`assertActiveTenantAuthorization`)**:
   - Inside `runInTransaction` in `purchaseService.js` and `saleService.js`, `Company`, `User`, `Membership`, and required permissions are re-checked within the MongoDB transaction session.
5. **Staff Financial & Record Isolation**:
   - Staff cannot override `sellingPrice` on `POST /api/sales`.
   - Staff responses and CSV exports strip `purchasePrice`, `inventoryCostValue`, `totalCogs`, `totalGrossProfit`, and `items[].costPrice`.
   - Staff without `sales:read_all` can view only their own sales (`soldBy: req.user._id`).
