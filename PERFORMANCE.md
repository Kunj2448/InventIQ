# InventIQ 2.0 — Performance Engineering & Benchmarks

## 1. Bundle Optimization (Vite Production Build)
- **Before (Phase 12 baseline):**
  - Entry JS (`index`): `390.49 kB` (`123.71 kB` gzip)
  - `DashboardPage`: `56.75 kB` (`14.96 kB` gzip)
  - `CommandPalette` & `ReceiptModal`: eagerly bundled
- **After (Phase 13 optimization):**
  - Entry JS (`index`): `68.20 kB` (`18.62 kB` gzip)
  - Shared `react-vendor`: `228.56 kB` (`73.27 kB` gzip, long-term cacheable)
  - Shared `recharts-vendor`: `372.78 kB` (`106.52 kB` gzip, loaded only on `/dashboard` and `/reports`)
  - `DashboardPage`: `40.12 kB` (`9.69 kB` gzip)
  - `CommandPalette` (`5.56 kB`) & `ReceiptModal` (`8.16 kB`): lazy-loaded on demand
  - Build time: `981 ms`

## 2. Database Indexes & `explain("executionStats")`
- Added compound indexes covering active filter/sort patterns:
  - `Sale`: `{ soldBy: 1, status: 1, saleDate: -1 }`
  - `Product`: `{ isActive: 1, status: 1, stockQuantity: 1 }`
  - `Notification`: `{ isRead: 1, module: 1, createdAt: -1 }`, `{ module: 1, createdAt: -1 }`
  - `InventoryLog`: `{ createdAt: -1 }`
  - `ActivityLog`: `{ createdAt: -1 }`, `{ module: 1, createdAt: -1 }`, `{ user: 1, createdAt: -1 }`
  - `Purchase`: `{ supplier: 1, status: 1, purchaseDate: -1 }`
  - `User`: `{ role: 1, isActive: 1 }`
- Removed redundant single-field index on `Category.isActive` (covered by `{ isActive: 1, categoryName: 1 }`).
- Verified `8/8` representative queries against a 5,000-product / 25,000-sale / 5,000-purchase / 10,000-log isolated replica set (`127.0.0.1:27019`): `100%` `IXSCAN`/`IDHACK`, `0` `COLLSCAN`, `0–1 ms` execution time.

## 3. Isolated API Benchmarks (5k Products, 25k Sales)
- `GET /api/auth/me`: P50 `5.04 ms`, P95 `5.58 ms`
- `GET /api/categories/options`: P50 `3.35 ms`, P95 `4.76 ms`
- `GET /api/products`: P50 `19.22 ms`, P95 `23.64 ms`
- `POST /api/sales` (ACID POS checkout): P50 `30.55 ms`, P95 `44.96 ms`
- `GET /api/dashboard/summary`: P50 `340.63 ms`, P95 `472.60 ms`
- `GET /api/reports/export (xlsx)`: P50 `239.72 ms`, P95 `291.02 ms`
- Concurrency bursts (`1`, `5`, `10`, `20` concurrent requests): `0%` HTTP 500 error rate (`20` concurrent in `599 ms`, P95 `528.82 ms`).

## 4. Network & React Optimizations
- Added `AbortController` cleanup to `NotificationPanel.jsx` and `ReportsPage.jsx`.
- Cached empty-query `SearchableSelect` dropdown options for 30s.
- Switched `ReportsPage.jsx` category/supplier dropdowns to lightweight `/options` endpoints.
