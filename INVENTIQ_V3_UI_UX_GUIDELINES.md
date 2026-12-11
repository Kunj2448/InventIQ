# InventIQ 3.0 — UI/UX Guidelines (Phase 21)

## 1. Design Philosophy

InventIQ 3.0 is designed as an operational SaaS console for inventory, POS, and multi-tenant retail administration:
- **Crisp, high-contrast operational surfaces** in both Light and Dark themes.
- **No decorative clutter**: every card, badge, and chart conveys real company-scoped or platform-scoped state.
- **Consistent workspace separation**:
  - **Super Admin** (`/platform/*`): `PlatformLayout` with platform-level metrics, company governance, audit logs, and security controls.
  - **Company Admin** (`/dashboard`, `/products`, `/pos`, `/sales`, `/purchases`, `/company/*`): `DashboardLayout` with full business KPIs, financial charts, inventory health, and team management.
  - **Connected Staff** (`/dashboard`, `/pos`, permitted modules): permission-filtered `DashboardLayout` hiding admin-only cost/profit margins.
  - **Unconnected Staff** (`/staff/*`): dedicated restricted workspace for connection requests, personal notifications, and profile settings.

## 2. Color & Theme Tokens

- **Primary Brand Accent**: Emerald green (`--primary`), used for primary CTAs (`Open POS`, `+ New Sale`, `Save`), active sidebar indicators, and positive margin/collection bars.
- **Surfaces & Borders**: Subtle 1px `--border` dividers, `--surface` cards on `--background` canvas, `--surface-elevated` for popovers/modals.
- **Semantic Status Colors**:
  - Success / Paid / In Stock: Green
  - Warning / Partial / Low Stock: Amber
  - Destructive / Out of Stock / Suspended: Red
  - Info / Neutral: Slate / Muted foreground

## 3. Typography & Numeric Formatting

- **Font Family**: `Inter` (self-hosted variable `.woff2` subsets).
- **Tabular Numerals**: All KPIs, table monetary columns, quantities, and invoice numbers use `tabular-nums` for vertical alignment.
- **Indian Currency Formatting** (`client/src/utils/money.js`):
  - Standard display: `₹1,08,000.00` (en-IN grouping, 2 decimal places).
  - Compact chart axis labels: `₹30.0K`, `₹1.20L`, `₹2.50Cr`.
  - Full precision remains visible in KPI cards, tables, invoices, and chart tooltips.

## 4. Layout & Responsive Standards

- **Viewports Supported**: Desktop (`1440×900`), Laptop (`1280×800`), Tablet (`768×1024`), Mobile (`390×844`).
- **Zero Horizontal Overflow**: `document.documentElement.scrollWidth <= clientWidth` verified across all tested viewports.
- **Mobile Navigation**: Collapsible slide-out drawer on `< lg` breakpoints; stacked KPI cards and responsive tables on `390px`.

## 5. Accessibility & Interactive Standards

- Semantic landmarks (`<header>`, `<nav>`, `<main>`, `<aside>`) on all public/auth and authenticated layouts.
- Single `<h1>` per page with sequential `<h2>` section headings.
- Icon-only buttons require `aria-label` or `title`; buttons with visible text keep `aria-label` aligned or omitted to prevent `label-content-name-mismatch`.
- Keyboard navigation (`Tab`, `Shift+Tab`, `Escape` for modals/command palette) and visible `:focus-visible` focus rings.
