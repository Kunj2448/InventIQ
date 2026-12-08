# InventIQ 3.0 — Development, Environment Isolation & Roadmap Guide

This document governs safe InventIQ 3.0 multi-tenant SaaS development on branch **`feat/inventiq-3.0-saas`** while keeping InventIQ 2.0 (**`main`** → `https://inventiq-5gk1.onrender.com` + Atlas `inventiq`) completely isolated and uninterrupted.

---

## 1. Git Branch & Release Baseline Strategy
- **Production Branch (`main`):** Locked to live InventIQ 2.0 (`https://inventiq-5gk1.onrender.com`). Tagged at `v2.0.0-source-baseline` (`be79c3a`, note: Render currently serves the `Mon, 07 Dec 2026 18:07:22 GMT` build prior to `be79c3a`).
- **Development Branch (`feat/inventiq-3.0-saas`):** Exclusive branch for InventIQ 3.0 implementation. **Never merge into `main`** until all v3.0 phases, security tests, and staging migration rehearsals pass.
- **Render Protection:** The existing Render service (`inventiq-5gk1.onrender.com`) tracks `main` only (`render.yaml` is not wired to `feat/inventiq-3.0-saas`).
- **GitHub Actions (`.github/workflows/ci.yml`):** Runs automatically on both `main` and `feat/inventiq-3.0-saas` using an isolated MongoDB 8.0 `rs0` container (`inventiq_v3_test`).

---

## 2. Database Environment Isolation (`db.js` & `env.js`)
| Environment | `NODE_ENV` | `APP_ENV` | Database Name | Infrastructure |
| :--- | :--- | :--- | :--- | :--- |
| **Development** | `development` | `development` | `inventiq_v3_dev` | Local MongoDB 8.x replica set (`127.0.0.1:27019`, `rs0`) |
| **Automated Test** | `test` | `test` | `inventiq_v3_test` | Isolated MongoDB 8.x replica set (`127.0.0.1:27018`, `rs0`) |
| **Staging** | `production` | `staging` | `inventiq_v3_staging` | Future Atlas staging DB with dedicated least-privilege `inventiq_staging_app` (`readWrite@inventiq_v3_staging`) |
| **Production (v2.0 Live)** | `production` | `production` | `inventiq` | MongoDB Atlas `inventiq_app` (`readWrite@inventiq`) |

**Fail-Fast Guards Enforced in Code (`server/src/config/env.js` & `db.js`):**
1. Rejects conflicting database names between `MONGODB_URI` path and `MONGODB_DB_NAME`.
2. Blocks `development`, `test`, and `staging` from connecting to production `inventiq` or using `inventiq_app` credentials.
3. Rejects `mongodb+srv://` and non-test DB names in `test` mode.
4. Blocks `seedDatabase.js` and `seedUsers.js` in `staging` and `production` or against `inventiq`.

---

## 3. Local Development, Testing & Backup Commands
```powershell
# 1. Start isolated local MongoDB replica set (port 27019, rs0) for inventiq_v3_dev
mongod --port 27019 --dbpath "$env:TEMP\inventiq_v3_dev_rs0" --replSet rs0 --bind_ip 127.0.0.1

# 2. Run local dev servers (server/.env -> inventiq_v3_dev)
npm run dev

# 3. Run all backend (isolated inventiq_v3_test) & frontend tests
npm test

# 4. Run production build & dependency security audit
npm run build
npm run audit:prod
```
- **Production Backup Policy (`BACKUP_AND_RESTORE.md`):** Logical archives stored outside Git & web roots (`%LOCALAPPDATA%\InventIQ\backups\`) using restricted permissions. Prior verified local pre-migration backup exists at `%LOCALAPPDATA%\InventIQ\backups\inventiq_dev_2026-12-05T19-54-04-560Z.ejson.gz`. Live Atlas backup from workstation requires temporarily allowlisting the workstation IP in Atlas Network Access (never `0.0.0.0/0`).

---

## 4. Email Provider Preparation (Brevo HTTPS API v3)
- **Endpoint:** `POST https://api.brevo.com/v3/smtp/email` (header `api-key: <BREVO_API_KEY>`).
- **Free-Tier Facts (Verified):** **300 emails/day** permanently free (no credit card), with a 1,000-email transactional retry queue; includes Brevo footer on free plan.
- **Why HTTPS API over SMTP:** Cloud free-tier hosts often restrict outbound SMTP ports; HTTPS port 443 is reliable on Render Free.
- **Required Setup (Phase 4+):** Verify sender email/domain (SPF, DKIM, DMARC DNS records) in Brevo before sending email verification, password reset, connection request, or security alert emails. **Do not require `BREVO_API_KEY` before Phase 4 implementation.**

---

## 5. Super Admin Security Preparation
- **Provisioning:** Dedicated CLI script (`seedSuperAdmin.js`, Phase 5) creating **exactly one** designated platform owner (`platformRole: 'super_admin'`). No hardcoded passwords, no public registration, and no role-promotion endpoints.
- **MFA & Recovery:** Mandatory TOTP MFA enrollment before Super Admin dashboard access, AES-256-GCM encrypted MFA secrets (`SUPER_ADMIN_TOTP_ENCRYPTION_KEY`), SHA-256 hashed single-use recovery codes, rate-limited MFA attempts, and `PlatformAuditLog` recording.
- **Tenant Privacy:** Super Admin has zero automatic access to confidential company inventory, sales, or supplier business records.

---

## 6. 24-Phase Roadmap Mapping
To preserve full traceability between the Phase 1 architectural groupings (`Phases 2–6`) and the granular **24-phase InventIQ 3.0 execution plan**:

| Phase 1 Group | Granular Phases | Scope |
| :--- | :---: | :--- |
| **Phase 2** *(Current)* | **Phases 1–2** | System audit, `INVENTIQ_V3_ARCHITECTURE_AUDIT.md`, `feat/inventiq-3.0-saas` branch, DB isolation guards, synthetic fixtures, Brevo & Super Admin prep |
| **Phase 2 Group (Data & Auth Core)** | **Phases 3–6** | New SaaS schemas (`Company`, `Membership`, `ConnectionRequest`, `CompanyInvite`, `PlatformAuditLog`), `companyId` schema updates, compound indexes, 10-stage auth/tenant middleware, `AuthContext` & `ProtectedRoute` upgrades |
| **Phase 3 Group (Tenant Isolation)** | **Phases 7–11** | Tenant-scoping all services (`inventoryService`, `purchaseService`, `saleService`), all 11 domain controllers/routes, reports/exports, dashboard aggregations, notifications & activity logs |
| **Phase 4 Group (Onboarding & Email)** | **Phases 12–16** | Brevo email service, Company Admin & Staff public registration, email verification & password recovery, ACID Company Setup, Connection ID generation/rotation, Connection Request state machine & approvals |
| **Phase 5 Group (Workspaces & Super Admin)** | **Phases 17–20** | Super Admin CLI + TOTP MFA + dashboard/companies/audit UI, Company Admin Connection Requests & Permissions UI, Unconnected Staff Onboarding UI, Permission-filtered Connected Staff UI |
| **Phase 6 Group (Testing, Migration & Cutover)** | **Phases 21–24** | Multi-company isolation/concurrency test suites, Playwright E2E, `migrateV2ToV3.js` + staging rehearsal on `inventiq_v3_staging`, production backup, Atlas cutover & live v3.0 release |
