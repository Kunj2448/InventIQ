# InventIQ 2.0 — Smart Inventory Management & Retail Operations System

InventIQ 2.0 is a full-stack internal retail operations, Point-of-Sale (POS) billing, procurement, and financial analytics platform designed for electronics, mobile accessory, and multi-category retail stores.

> **Deployment Status:** Configured and verified against MongoDB Atlas (`inventiq`) for same-origin production hosting; public Render web deployment is pending final credential rotation and environment provisioning.

---

## Key Features

- **POS Billing Terminal:** Barcode/SKU lookup, server-authoritative pricing, GST tax calculation, cash tendered & change calculation, idempotent checkout (`Idempotency-Key`), and thermal/A4 receipt preview & print.
- **Transactional Inventory Ledger:** Multi-document MongoDB ACID transactions for sales, purchases, adjustments, and stock-safe cancellations with append-only `InventoryLog` audit entries.
- **Procurement & Supplier Tracking:** Purchase order management, supplier lifetime spend metrics, verified `paid` / `partial` / `pending` payment tracking, and low-stock auto-resolution on restock.
- **Financial & Operational Analytics:** Real-time KPI dashboards, category performance charts, revenue vs. profit trends, and paginated sales/inventory/purchase reports with CSV (formula-injection sanitized) and OOXML `.xlsx` exports.
- **Notifications & Activity Auditing:** Automated low-stock and out-of-stock alerts plus chronological security and business activity logs.
- **Enterprise UI/UX:** Deep Pine Green design system with Light & Dark themes, keyboard-first command palette (`Ctrl+K` / `Cmd+K`), and responsive desktop/mobile layouts.

---

## Admin & Staff Roles

| Capability | Admin | Staff |
| :--- | :---: | :---: |
| Dashboard KPIs & Financial Margins | Full store analytics | Personal shift sales & stock counts only |
| Point of Sale (POS) & Sales History | All sales + cancellations | Create sales + view own sales only |
| Products, Categories & Suppliers | Full CRUD, archive/restore, exports | Read-only active catalog (cost prices hidden) |
| Purchases & Supplier Payments | Full CRUD + payment recording | Restricted |
| Financial Reports & CSV/XLSX Exports | Full access | Restricted |
| Staff, Activity Logs & Store Settings | Full access (final-admin safeguard) | Restricted |

---

## Technology Stack

- **Frontend:** React 19, Vite 8, Tailwind CSS v4, Lucide Icons, Recharts
- **Backend:** Node.js 22 LTS, Express 5, Mongoose 9, Zod/express-validator, Helmet, ExcelJS
- **Database:** MongoDB 8.0 / MongoDB Atlas (Replica Set for multi-document ACID transactions)
- **Testing & QA:** Vitest, Testing Library, Supertest, Playwright, `@axe-core/playwright`

---

## System Architecture

- **Same-Origin Production Hosting:** Express serves the compiled Vite React bundle (`client/dist/`) and exposes `/api/*` endpoints from the same origin, eliminating cross-origin cookie friction.
- **Relative API Client:** Frontend requests target `VITE_API_BASE_URL=/api` with `credentials: 'include'`.
- **Health Checks:** `GET /api/health/live` (process liveness) and `GET /api/health/ready` (MongoDB connectivity readiness).

---

## Database Architecture

InventIQ uses **12 Mongoose models** in MongoDB (`inventiq` in production):

- **Core Commerce & Catalog:** `Product`, `Category`, `Supplier`, `Sale`, `Purchase`
- **Immutable Ledger & Auditing:** `InventoryLog` (append-only stock movements), `ActivityLog`, `Notification`
- **Identity, Security & Configuration:** `User`, `Session` (hashed refresh tokens + TTL), `IdempotencyRecord` (TTL), `Setting` (singleton store profile)

See [DATABASE.md](DATABASE.md) for indexing details, connection pooling, and Windows SRV DNS handling.

---

## Local Installation

### Prerequisites
- Node.js `>= 22.0.0 < 23.0.0` and npm `>= 10.0.0`
- MongoDB 8.0+ running as a replica set (or MongoDB Atlas cluster)

### Setup
```powershell
# 1. Install root, server, and client dependencies
npm run install:all

# 2. Create environment files from templates
Copy-Item server/.env.example server/.env
Copy-Item client/.env.example client/.env

# 3. Initialize database indexes and singleton settings
node --env-file=server/.env server/src/scripts/initProductionDb.js

# 4. Run development servers (Express :5000 + Vite :5173 with /api proxy)
npm run dev
```

---

## Environment Variable Configuration

### Backend (`server/.env`)
| Variable | Required | Description |
| :--- | :---: | :--- |
| `MONGODB_URI` | Yes | MongoDB Atlas SRV URI targeting `/inventiq` (localhost rejected in production) |
| `MONGODB_DB_NAME` | No | Optional database override when URI omits a path (defaults to `inventiq`) |
| `MONGODB_TEST_URI` | Test only | Isolated local replica-set URI for Vitest (`mongodb+srv://` rejected in test mode) |
| `JWT_SECRET` | Yes | Signing secret for 15-minute `inventiq_access` JWT (`>= 32` chars in production) |
| `JWT_EXPIRES_IN` | No | Access token lifetime (defaults to `15m`) |
| `CLIENT_URL` | Yes (prod) | Primary allowed origin for CORS/CSP |
| `ALLOWED_ORIGINS` | No | Comma-separated additional allowed origins (no `*` in production) |
| `TRUST_PROXY_HOPS` | Prod | Reverse-proxy hop count (`0–5`, defaults to `1` for Render) |
| `ALLOW_DEMO_SEED` | No | Must be `false` in production (server aborts startup if `true` in production) |
| `PORT` | No | HTTP listen port (`5000` local, `10000` on Render) |

> **Note on Refresh Tokens:** InventIQ does not use a separate `JWT_REFRESH_SECRET` environment variable. Refresh tokens are opaque 48-byte cryptographically random strings stored as SHA-256 hashes in the `Session` collection with rotation, 15-second concurrent-tab grace, and replay detection.

### Frontend (`client/.env`)
| Variable | Required | Description |
| :--- | :---: | :--- |
| `VITE_API_BASE_URL` | Yes | Set to `/api` for Vite proxy in dev and same-origin hosting in production |

---

## Testing & Verification

```powershell
npm test                  # Run backend (59) + frontend (38) Vitest suites (isolated test DB)
npm run build             # Build production React bundle into client/dist/
npm run audit:prod        # Audit production dependencies (server + client)
npx playwright test       # Run production-like Playwright E2E + axe-core accessibility checks
```

---

## Security Features

- **HttpOnly Cookie Sessions:** `inventiq_access` (15m JWT) and rotating SHA-256 `inventiq_refresh` cookies (`SameSite=Lax`, `Secure` in production); zero tokens stored in `localStorage` or `sessionStorage`.
- **CSRF & Origin Protection:** Double-submit `X-CSRF-Token` validation and strict `Origin` allowlist checks on state-changing requests.
- **Account Safeguards:** Account lockout after failed logins, bcrypt cost enforcement with 72-byte guard, atomic final-administrator protection, and immediate session revocation on password change or deactivation.
- **HTTP Hardening:** Helmet CSP/HSTS headers, Express rate limiters, strict payload validation, and CSV formula-injection neutralization.

---

## Application Screenshots (Synthetic Demo Data)

All screenshots below were captured in read-only mode using synthetic demo store data (`Shree Electronics & Mobile Accessories`):

| Admin Dashboard (Light) | Admin Dashboard (Dark) |
| :---: | :---: |
| ![Admin Dashboard Light](screenshots/inventiq-2.0/02-admin-dashboard-light.png) | ![Admin Dashboard Dark](screenshots/inventiq-2.0/14-admin-dashboard-dark.png) |

| Receipt Preview | Staff Dashboard (RBAC) | Mobile Responsive |
| :---: | :---: | :---: |
| ![Receipt Preview](screenshots/inventiq-2.0/08-receipt-preview.png) | ![Staff Dashboard](screenshots/inventiq-2.0/16-staff-dashboard.png) | ![Mobile Dashboard](screenshots/inventiq-2.0/15-mobile-dashboard.png) |

---

## Known Historical Data Limitations

- **Legacy Partial Purchases (`₹35,200`):** Three early seeded `partial` purchases (`₹8,800`, `₹10,650`, and `₹15,750`) have `paidAmount: null` and `paymentVerified: null`; they are surfaced transparently as `unverifiedPartialAmount` rather than fabricated.
- **Pre-Ledger Seed Transactions:** Four `inventorylogs` entries exist alongside 34 historical `sales` and 15 `purchases` seeded before append-only ledger enforcement was introduced.
- **Account Password Rotation Required:** Migrated demo/dev accounts (`admin@inventiq.com`, `staff@inventiq.com`, `kunal.shah@inventiq.com`) retain legacy development passwords and must be rotated before public production access.

---

## Documentation

- [SECURITY.md](SECURITY.md) — Authentication, sessions, CSRF, CORS, RBAC, and secrets policy
- [PERFORMANCE.md](PERFORMANCE.md) — Bundle analysis, DB indexes, and 5k/25k benchmarks
- [TESTING.md](TESTING.md) — Automated test suites and coverage instructions
- [ACCESSIBILITY.md](ACCESSIBILITY.md) — WCAG 2.2 AA controls & keyboard-first POS
- [DEPLOYMENT.md](DEPLOYMENT.md) — Same-origin Render deployment & provisioning
- [DATABASE.md](DATABASE.md) — MongoDB Atlas configuration & connection pooling
- [BACKUP_AND_RESTORE.md](BACKUP_AND_RESTORE.md) — Backup policy & restore drill
- [OPERATIONS.md](OPERATIONS.md) — Health checks, logging, monitoring & rollback
