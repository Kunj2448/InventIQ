# InventIQ 3.0 — Phase 16.1 Implementation Report
## Staff Workspace Corrections and Final Validation

**Branch:** `feat/inventiq-3.0-saas`  
**Previous Baseline:** `adf22fb` (GitHub Actions run `48536308412` — `success`; 401 backend + 165 frontend = 566 tests)  
**Production Branch (`main`) & Live Website:** `be79c3a` (`https://inventiq-5gk1.onrender.com`) — **Untouched**  
**Database Isolation:** Verified against isolated local replica sets (`inventiq_v3_test` on `127.0.0.1:27018`, `inventiq_v3_dev` on `127.0.0.1:27019`). Production Atlas `inventiq` was never accessed or modified.

---

## 1. Initial Issues Discovered & Root Causes

| Issue | Root Cause | Resolution |
| :--- | :--- | :--- |
| **1. HTTP 403 & business UI on `/staff/notifications`** | `/staff/notifications` rendered the business `NotificationsPage`, which called `GET /api/notifications` guarded by `requireOperationalAccess(null)` (requires active company membership). | Added recipient-scoped personal notification endpoints on `accountRoutes.js` (`accountAuth`) and built `StaffNotificationsPage.jsx` (`Personal Inbox`). |
| **2. Generic `"Company"` label on `/staff/requests`** | `connectionRequestService.js` (`formatStaffRequest`) returned `company: { companyName, ... }` without `publicCompanyId`, top-level `companyName`, or snapshot fields, while `StaffRequestsPage.jsx` read `reqItem.companyName \|\| 'Company'`. | Added `companyNameSnapshot` and `publicCompanyIdSnapshot` to `ConnectionRequest.js`, populated `publicCompanyId` & `decisionAt` in `formatStaffRequest`, and updated `StaffRequestsPage.jsx` with `View Pending Request` CTA when pending. |
| **3. Duplicate connected Staff navigation links** | `navigation.js` leaked `account-profile` (`/account/profile`) to Staff when `permissions` matched, and `Sidebar.jsx` appended a duplicate `Staff Account` section. | Added `adminOnly: true` on `account-profile`, unified Staff `Account` links (`My Company`, `My Profile`, `Personal Settings`, `Help & Support`) in `navigation.js` (with `includeStaffAccount: true` for UI callers), renamed Staff `Sales` to `My Sales`, enabled `Categories` when permitted, and removed the duplicate section from `Sidebar.jsx`. |
| **4. `₹89,900.00` price on USB-C Fast Charger** | `Product.purchasePrice` and `Product.sellingPrice` store **Rupees** (converted to integer paise internally via `toPaise`), whereas the Phase 16 Playwright fixture passed `89900` assuming paise. | Confirmed `server/src/utils/money.js` and `client/src/utils/money.js` convert once at the boundary; fixed the Playwright fixture to `purchasePrice: 450, sellingPrice: 899` (`₹899.00`) and added regression tests for `1 paise`, `₹1.00`, `₹899.00`, and `₹89,900.00`. |
| **5. `Export CSV` visible without `products:export`** | `ProductsPage.jsx` rendered `Export CSV` and `Export Selected` unconditionally regardless of `products:export`. | Gated both buttons on `canExportProducts = isAdmin \|\| permissions.includes('products:export')`. |
| **6. Connection confirmation modal scroll lock & preview invalidation** | `StaffConnectPage.jsx` did not clear `preview` when `connectionCode` changed, and adding a second `overflow: hidden` effect conflicted with `useFocusTrap`. | Delegated focus trap, Escape handling, and body scroll lock cleanly to `useFocusTrap`, and cleared `preview`/`lookupError` on `connectionCode` change. |
| **7. Large empty dashboard chart height & Inventory Health gating** | `RevenueTrendChart.jsx` used `h-56` for empty periods without contextual CTA, and `DashboardPage.jsx` rendered `InventoryHealthCard` even without `products:read` or `inventory:read`. | Compacted empty state (`min-h-[140px]`) with contextual `Open POS` CTA when permitted and gated `InventoryHealthCard` on `canViewInventory`. |
| **8. CI Vitest instability** | 2-vCPU CI runners caused `@testing-library/dom`'s default `1000ms` `asyncUtilTimeout` and `5000ms` `testTimeout` to flake under 22-worker contention. | Configured `asyncUtilTimeout: 5000` in `client/src/tests/setup.js` and `maxWorkers: 2`, `testTimeout: 20000` in `client/vitest.config.js`. |

---

## 2. Files Changed

- **Backend:**
  - `server/src/controllers/notificationController.js` (added `getPersonalNotifications`, `markPersonalNotificationAsRead`, `markAllPersonalNotificationsAsRead`; scoped operational `getNotifications` to `scope: 'company'`)
  - `server/src/routes/accountRoutes.js` (mounted `/api/account/notifications`, `/api/account/notifications/read-all`, `/api/account/notifications/:id/read` under `accountAuth`)
  - `server/src/models/ConnectionRequest.js` (added `companyNameSnapshot`, `publicCompanyIdSnapshot`)
  - `server/src/services/connectionRequestService.js` (persisted snapshots, populated `publicCompanyId`, returned `companyName`, `publicCompanyId`, `decisionAt`)
  - `server/tests/v3.phase16_1.staff.test.js` (4 new backend tests)
- **Frontend:**
  - `client/src/services/notificationService.js` (`getPersonalNotifications`, `markPersonalAsRead`, `markAllPersonalAsRead`)
  - `client/src/pages/staff/StaffNotificationsPage.jsx` (Personal Inbox UI)
  - `client/src/routes/AppRoutes.jsx` (wired `/staff/notifications` to `StaffNotificationsPage`)
  - `client/src/pages/staff/StaffRequestsPage.jsx` (company name, public ID, decision date, `View Pending Request` CTA)
  - `client/src/config/navigation.js`, `client/src/components/common/Sidebar.jsx`, `client/src/components/layout/MobileNavigation.jsx`, `client/src/components/layout/CommandPalette.jsx`
  - `client/src/pages/products/ProductsPage.jsx` (gated `Export CSV` / `Export Selected` on `products:export`)
  - `client/src/pages/dashboard/DashboardPage.jsx` & `client/src/components/dashboard/RevenueTrendChart.jsx`
  - `client/src/pages/staff/StaffConnectPage.jsx` (modal `useFocusTrap`, preview invalidation on input change)
  - `client/src/tests/AppShell.test.jsx`, `client/src/tests/Phase16_1Workspace.test.jsx` (6 new frontend tests)

---

## 3. Personal Notification Architecture

- **Personal Notifications (`/api/account/notifications*`):** Protected by `accountAuth` (`requireAuthentication`, `requireActiveAccount`, `requireVerifiedEmail`). Strictly filtered to `{ recipientUserId: req.user._id, scope: { $in: ['account', 'membership'] } }`. Available to unconnected, pending, suspended, and removed Staff without exposing company operational data.
- **Company Operational Notifications (`/api/notifications*`):** Protected by `requireOperationalAccess(null)`. Strictly filtered to `{ companyId, scope: 'company' }`. Unconnected, pending, suspended, and removed Staff receive `403`. Comprehensive notification lifecycle expansion remains deferred to Phase 18.

---

## 4. Automated Tests, Build & Audits

| Check | Command | Result |
| :--- | :--- | :--- |
| **Backend Test Suite** | `npm --prefix server test` | **28 files, 405/405 passed** |
| **Frontend Test Suite (`CI=true TZ=UTC`)** | `npm --prefix client test` | **23 files, 171/171 passed** |
| **Total Automated Tests** | — | **576 / 576 passed** |
| **Production Frontend Build** | `npm --prefix client run build` | **Passed** (`vite build` succeeded in 1.16s) |
| **Production Dependency Audit** | `npm --prefix server audit --omit=dev; npm --prefix client audit --omit=dev` | **0 vulnerabilities** (server & client) |

---

## 5. Browser Verification & Screenshot Inventory

Verified in Playwright Chromium against `inventiq_v3_dev` (`27019`), backend (`5000`), and Vite (`3000`):
- **Diagnostics:** 0 page errors, 0 HTTP 5xx responses, 0 horizontal overflow across `1920×1080`, `1440×900`, `768×1024`, `390×844`, and `360×800`. Only expected `401` responses occurred on the initial unauthenticated `/login` session check (`/api/auth/me` and `/api/auth/refresh`).
- **Screenshots (`screenshots/inventiq-3.0/phase-16.1/`):**
  1. `01-unconnected-staff-overview.png`
  2. `02-personal-notifications-inbox.png`
  3. `03-personal-notifications-empty.png`
  4. `04-connection-request-history.png`
  5. `05-connection-confirmation-modal.png`
  6. `06-connected-staff-dashboard.png`
  7. `07-corrected-staff-sidebar.png`
  8. `08-product-catalog-verified-prices.png`
  9. `09-pos-cart-verified-prices.png`
  10. `10-connected-staff-restricted-permissions.png`
  11. `11-personal-settings.png`
  12. `12-suspended-membership.png`
  13. `13-mobile-personal-notifications.png`
  14. `14-mobile-connected-dashboard.png`
  15. `15-mobile-membership-info.png`
