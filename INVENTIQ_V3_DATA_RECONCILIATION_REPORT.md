# InventIQ 3.0 — Data & Financial Reconciliation Report (Phase 22)

**Dataset Classification:** Synthetic legacy InventIQ 2.0 rehearsal dataset (`inventiq_v3_rehearsal_source` -> `inventiq_v3_staging`). *Not* live production Atlas data.

## 1. Collection Reconciliation

| Collection | Source Count | Migrated Target Count | Status |
| :--- | :---: | :---: | :--- |
| `users` | 3 | 3 | Exact match (`_id` & bcrypt hashes preserved; `emailVerifiedAt: null`) |
| `categories` | 3 | 3 | Exact match (`companyId` + `isActive: true` assigned) |
| `suppliers` | 2 | 2 | Exact match (`companyId` + `isActive: true` assigned) |
| `products` | 4 | 4 | Exact match (`3` active `isActive: true`, `1` archived `isActive: false`) |
| `purchases` | 2 | 2 | Exact match |
| `sales` | 2 | 2 | Exact match (`INV-2026-00001`, `INV-2026-00002` preserved) |
| `inventorylogs` | 2 | 2 | Exact match |
| `notifications` | 1 | 1 | Exact match (`scope: 'company'`) |
| `activitylogs` | 1 | 1 | Exact match (metadata sanitized) |
| `settings` | 1 | 1 | Exact match (`companyId` assigned) |
| `sessions` | 1 | 0 | Intentionally excluded (legacy sessions invalidated) |
| `memberships` | N/A | 3 | Derived (`1` `company_admin` active, `1` `staff` active, `1` `staff` suspended) |

## 2. Financial Reconciliation (Rupees)

| Metric | Source | Migrated Target | Difference |
| :--- | :---: | :---: | :---: |
| Total Stock Units | `43` | `43` | `0` |
| Inventory Cost Value | `₹3,85,500.00` | `₹3,85,500.00` | `₹0.00` |
| Inventory Retail Value | `₹5,31,965.00` | `₹5,31,965.00` | `₹0.00` |
| Gross Sales | `₹1,09,999.00` | `₹1,09,999.00` | `₹0.00` |
| Net Sales (Excl. Tax) | `₹1,09,900.00` | `₹1,09,900.00` | `₹0.00` |
| Tax Collected | `₹0.00` | `₹0.00` | `₹0.00` |
| Total Purchases | `₹4,42,500.00` | `₹4,42,500.00` | `₹0.00` |
| Verified Paid Purchases | `₹4,05,000.00` | `₹4,05,000.00` | `₹0.00` |
| Verified Outstanding Purchases | `₹37,500.00` | `₹37,500.00` | `₹0.00` |
| Unverified Sale Cost Flag | `true` | `true` | Exact match |
