# InventIQ 3.0 — Accessibility Report (Phase 21)

## 1. Automated `@axe-core/playwright` Audit (Before vs. After)

| Page | Before (Violations) | After (Violations) | Issues Resolved |
| :--- | :--- | :--- | :--- |
| Login (`/login`) | `2` (`landmark-one-main`, `region`) | **`0`** | Added `<aside aria-label="InventIQ Overview">` and `<main>` landmarks in `AuthLayout.jsx`. |
| Super Admin Dashboard (`/platform/dashboard`) | `2` (`label-content-name-mismatch`) | **`0`** | Switched profile menu trigger to `title` in `PlatformLayout.jsx`; moved alert unread badge outside `<button>`. |
| Company Admin Dashboard (`/dashboard`) | `4` (`heading-order`, `label-content-name-mismatch`) | **`0`** | Switched dashboard card headings to `<h2>`; switched `DashboardDateFilter`, `TopNavbar`, `ProfileMenu` to `title`; moved notification badge outside `<button>` in `NotificationPanel.jsx`. |
| Products (`/products`) | `5` (`button-name` critical x2, `label-content-name-mismatch` x3) | **`0`** | Added fallback `aria-label` on `SearchableSelect.jsx` combobox trigger; fixed notification/topbar mismatches. |
| POS (`/pos`) | `3` (`button-name` critical x1, `label-content-name-mismatch` x1, `page-has-heading-one` x1) | **`0`** | Changed POS title `<p>` to `<h1>`; fixed `SearchableSelect.jsx` accessible name and POS card/button `aria-label`s. |

## 2. Responsive, Keyboard & Runtime Telemetry Verification

- **Horizontal Overflow**: `false` across Desktop (`1440×900`), Tablet (`768×1024`), and Mobile (`390×844`).
- **Keyboard Focus**: `Tab` focus movement verified on `/login`.
- **Console Errors / Page Errors / CSP Violations / HTTP 5xx**: **0** across all audited routes in Light and Dark themes.
- **Frontend A11y & UI Regression Tests**: 20 new tests in `client/src/tests/Phase21UiA11yPerf.test.jsx` (`20/20` passing).
