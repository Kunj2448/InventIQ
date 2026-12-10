# InventIQ 3.0 — Legacy Endpoint Migration Status

## 1. Migrated to Multi-Tenant V3 (Active)
All 11 operational business route groups now enforce `requireOperationalAccess(...)`, `companyId` isolation, permission checks, and Super Admin blocking (`403 TENANT_CONTEXT_REQUIRED`):
- `/api/products` & `/api/products/*`
- `/api/categories` & `/api/categories/*`
- `/api/suppliers` & `/api/suppliers/*`
- `/api/purchases` & `/api/purchases/*`
- `/api/sales` & `/api/sales/*`
- `/api/inventory/ledger`
- `/api/reports/*`
- `/api/dashboard/summary`
- `/api/settings` & `/api/settings/*`
- `/api/notifications` & `/api/notifications/*`
- `/api/activity-logs`

## 2. Intentionally Retained as Blocked in V3 (`403 MULTI_TENANT_LEGACY_BLOCKED`)
- `/api/staff` & `/api/staff/*` (replaced by `/api/company/members/*` and `/api/company/connection-requests/*`)
- `POST /api/auth/register` (replaced by `/api/auth/register/company-admin` and `/api/auth/register/staff`)

## 3. Isolated Legacy Regression Compatibility
When `NODE_ENV=test` (non-staging, non-production, `INVENTIQ_RUNTIME_ARCHITECTURE !== 'v3'`) and `<= 1` company exists for non-V3 test users, `requireOperationalAccess` attaches the single test company ID so all InventIQ 2.0 regression suites continue verifying financial, concurrency, and export invariants. In `development`, `staging`, `production`, or `INVENTIQ_RUNTIME_ARCHITECTURE=v3`, unscoped legacy access always fails closed.
