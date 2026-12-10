# InventIQ 3.0 — Operational Permission Matrix

Every operational endpoint is guarded by `requireOperationalAccess(...)` in `server/src/middleware/authMiddleware.js`. Company Admins (`companyRole === 'company_admin'`) hold all company operational permissions. Super Admins (`platformRole === 'super_admin'`) are unconditionally denied (`403 TENANT_CONTEXT_REQUIRED`).

| Endpoint | Method | Required Permission(s) | Staff Financial / Scope Rules |
|---|---|---|---|
| `/api/products` | GET | `products:read` | `purchasePrice` & `inventoryCostValue` stripped for Staff |
| `/api/products/export` | GET | `products:export` | `purchasePrice` excluded for Staff; IDs scoped to `companyId` |
| `/api/products/:id` | GET | `products:read` | `purchasePrice` & `recentMovements` stripped for Staff |
| `/api/products` | POST | `products:write` | Cross-company `category`/`supplier` blocked (`403`) |
| `/api/products/:id` | PUT/DELETE | `products:write` | Scoped to `companyId` |
| `/api/products/:id/archive` | PATCH | `products:write` | Scoped to `companyId` |
| `/api/products/:id/restore` | PATCH | `products:write` | Scoped to `companyId` |
| `/api/products/bulk` | POST | `products:write` | Product & target category scoped to `companyId` |
| `/api/products/:id/adjust-stock` | POST | `inventory:adjust` | Atomic `InventoryLog` with `companyId` |
| `/api/inventory/ledger` | GET | `inventory:read` | Scoped to `companyId` |
| `/api/categories`, `/options`, `/:id` | GET | `categories:read` or `categories:write` | `inventoryCostValue` & `purchasePrice` stripped for Staff |
| `/api/categories`, `/:id` | POST/PUT/DELETE | `categories:write` | Scoped to `companyId` |
| `/api/suppliers`, `/options`, `/:id` | GET | `suppliers:read` or `suppliers:write` | Scoped to `companyId` |
| `/api/suppliers`, `/:id` | POST/PUT/DELETE | `suppliers:write` | Scoped to `companyId` |
| `/api/purchases`, `/export`, `/:id` | GET | `purchases:read` or `purchases:write` | Scoped to `companyId` |
| `/api/purchases`, `/:id`, `/cancel`, `/payments` | POST/PUT/DELETE | `purchases:write` | In-transaction `assertActiveTenantAuthorization` + `Counter` PO sequence |
| `/api/sales`, `/export`, `/:id` | GET | `sales:read_own` or `sales:read_all` | Staff without `sales:read_all` restricted to `soldBy: req.user._id`; COGS/profit stripped |
| `/api/sales` | POST | `pos:operate` | Staff uses catalog `sellingPrice`; COGS/profit stripped in response |
| `/api/sales/:id`, `/cancel`, `/payments` | PUT/DELETE/POST | `sales:manage` | In-transaction `assertActiveTenantAuthorization` + `Counter` INV sequence |
| `/api/reports/sales`, `/purchases`, `/inventory`, `/profit`, `/product-performance`, `/supplier-performance` | GET | `reports:read` | Scoped to `companyId` |
| `/api/reports/export` | GET | `reports:export` | CSV & XLSX bounded & formula-neutralized, scoped to `companyId` |
| `/api/dashboard/summary` | GET | `sales:read_own` \| `sales:read_all` \| `products:read` \| `reports:read` | Staff receives operational-only metrics (no `financial` or `recentPurchases`) |
| `/api/settings`, `/business-profile`, `/invoice`, `/preferences`, `/security-policies`, `/change-password` | GET/PUT | `settings:manage` | Company-scoped `Setting` document |
| `/api/notifications`, `/low-stock`, `/:id/read`, `/read-all`, `/:id`, `/clear-all` | GET/PUT/DELETE | `products:read` \| `sales:read_own` \| `sales:read_all` | Non-admin Staff restricted to `['products', 'sales']` modules |
| `/api/activity-logs` | GET | `activity_logs:read` | Scoped to `companyId` |
