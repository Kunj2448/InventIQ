# InventIQ 3.0 — Company Admin Dashboard & Metrics

## 1. Dashboard Layout & Quick Actions

- **Header:** Displays `Business Overview`, active `workspace.companyName` + `workspace.publicCompanyId`, cost-verification status (`DataQualityIndicator`), date presets (`Today`, `Last 7 Days`, `Last 30 Days`, `This Month`, custom range), Refresh, and `Open POS`.
- **Quick Actions Bar:** Direct links to `New Sale` (`/pos`), `Add Product` (`/products/new`), `Record Purchase` (`/purchases/new`), `Add Supplier` (`/suppliers`), and `Review Staff Requests` (`/company/requests`) with live pending request count.

## 2. Metric Definitions & Reconciliation Rules

- **Net Sales (Excl. Tax) (`periodNetSalesExclTax`):** `periodGrossSales - periodDiscounts` over non-cancelled sales in the selected period, stored in integer paise and formatted in INR.
- **Gross Profit (`periodGrossProfit`):** Sum of verified item-level `(sellingPrice - costSnapshot) * quantity` minus discounts. Returns `null` with an explicit data quality warning if unverified historical cost items exist; never uses current `purchasePrice` to retroactively compute historical profit.
- **Gross Profit Margin (`periodGrossMarginPct`):** `(periodGrossProfit / periodNetSalesExclTax) * 100`.
- **Live Inventory Snapshot (`inventoryCostValue`, `inventoryRetailValue`, `totalActiveProducts`, `inStockCount`, `lowStockCount`, `outOfStockCount`):** Computed from current active products (`isActive: true`, excluding archived products); clearly separated from period-based sales/purchase flows.
- **Empty Company Behavior:** Newly onboarded companies with zero transactions display `₹0.00` and `0` counts without fabricated data or artificial growth percentages.
