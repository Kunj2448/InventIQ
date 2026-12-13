# InventIQ

InventIQ is a personal full-stack software engineering project for multi-company inventory and retail operations management, built with React, Vite, Tailwind CSS, Node.js, Express 5, and MongoDB.

> **Status:** InventIQ 3.0 multi-tenant SaaS features are actively under development on `feat/inventiq-3.0-saas` and have not yet replaced the live InventIQ 2.0 single-company deployment on `main`.

---

## Key Capabilities

- **Multi-Company SaaS Isolation:** Shared MongoDB database with server-derived `companyId` scoping across products, categories, suppliers, purchases, sales, inventory ledgers, reports, notifications, and activity logs.
- **Role-Based Workspaces:**
  - **Super Admin (Platform Owner):** Provisioned via CLI only (no public registration), protected by mandatory TOTP MFA and single-use recovery codes, with company/user governance, session monitoring, and platform audit logs (without automatic access to confidential company business records).
  - **Company Admin (Business Owner):** Public registration and multi-step company workspace onboarding, rotatable Company Connection IDs, employee membership & permission management, POS billing, procurement, stock adjustments, and financial reports.
  - **Staff (Unconnected & Connected):** Independent public registration into a personal restricted workspace, Company Connection ID preview, connection request submission/cancellation, and permission-filtered access to approved company modules.
- **Email-Free Authentication & Account Recovery:** Immediate account registration without external email providers (no Brevo, Gmail API, or SMTP), paired with 8 single-use SHA-256 hashed recovery codes generated at registration.
- **Transactional Inventory & Financial Integrity:** MongoDB replica-set ACID transactions (`runInTransaction`), atomic stock deductions/restorations, append-only `InventoryLog` / `ActivityLog` ledgers, idempotent sale/purchase creation and payment recording, and integer-paise monetary calculations (`money.js`).

---

## Technology Stack

- **Frontend:** React 19, Vite, Tailwind CSS, React Router, Axios, Recharts, Lucide Icons
- **Backend:** Node.js 22, Express 5, Mongoose 9, Zod, Helmet, bcryptjs, jsonwebtoken
- **Database:** MongoDB 8+ (replica set `rs0` required for multi-document transactions)
- **Testing:** Vitest, Supertest, React Testing Library, Playwright, `@axe-core/playwright`

---

## Repository Structure

```text
InventIQ/
├── .github/workflows/   # GitHub Actions CI workflow
├── client/              # React + Vite frontend application and tests
├── server/              # Express 5 API, Mongoose models, services, migration CLI, and tests
├── docs/                # Architecture, development, deployment, and security documentation
├── e2e/                 # End-to-end Playwright test specs
├── package.json         # Workspace scripts
├── render.yaml          # Render deployment blueprint
└── README.md
```

---

## Local Development Setup

### Prerequisites
- Node.js `>=22.0.0 <23.0.0` and npm `>=10.0.0`
- MongoDB 8+ running as a replica set (`rs0`) for ACID transactions

### 1. Install Dependencies
```bash
npm run install:all
```

### 2. Configure Environment
Copy `server/.env.example` to `server/.env` and provide local development values:
- `NODE_ENV=development`
- `APP_ENV=development`
- `MONGODB_URI=mongodb://127.0.0.1:27019/inventiq_v3_dev?replicaSet=rs0`
- `JWT_SECRET` (minimum 32 characters)
- `MFA_ENCRYPTION_KEY` (64 hex characters for AES-256-GCM TOTP encryption)
- `CLIENT_URL=http://localhost:3000`
- `PUBLIC_APP_URL=http://localhost:3000`

### 3. Run Locally
```bash
npm run dev
```
- Frontend dev server: `http://localhost:3000`
- Backend API server: `http://localhost:5000`
- Health check: `GET http://localhost:5000/api/health`

---

## Available Commands

- `npm run dev` — Run backend and frontend dev servers concurrently
- `npm run build` — Build frontend production bundle (`client/dist`)
- `npm test` — Run backend and frontend Vitest suites
- `npm run test:server` — Run backend tests
- `npm run test:client` — Run frontend tests
- `npm run audit:prod` — Run `npm audit --omit=dev` for server and client
- `npm run db:init` — Synchronize database indexes
- `npm run db:seed:super-admin` — Provision the platform owner account via CLI

---

## Documentation

- [Architecture Overview](docs/ARCHITECTURE.md)
- [Development Guide](docs/DEVELOPMENT.md)
- [Security Architecture](docs/SECURITY.md)
- [Deployment & Migration Overview](docs/DEPLOYMENT.md)
