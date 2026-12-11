# InventIQ 3.0 — Security & Authorization Test Matrix

**Phase:** 20  
**Total HTTP Endpoints Inventoried:** 153 across 20 route files (`server/src/routes/*.js`)  
**Total Mongoose Models Inventoried:** 22 (`server/src/models/*.js`)

---

## 1. Role & Access State Matrix (45 Parameterized Tests)

Verified in `server/tests/v3.phase20.matrix-isolation.test.js`:

| Role / Access State | Tenant Business APIs (`/api/products`, `/api/sales`, `/api/reports/*`, `/api/company/members`) | Personal Account APIs (`/api/account/profile`, `/notifications`, `/sessions`) | Platform APIs (`/api/platform/*`) |
|---|---|---|---|
| **Unauthenticated Visitor** | `401` | `401` | `401` |
| **Unverified Company Admin** | `403` | `403` (onboarding) / `200` (profile) | `403` |
| **Verified Unonboarded Company Admin** | `403` | `200` | `403` |
| **Active Company Admin** | `200` | `200` | `403` |
| **Unverified / Unconnected Staff** | `403` | `200` | `403` |
| **Connected Staff (without permission)** | `403` | `200` | `403` |
| **Connected Staff (with permission)** | `200` | `200` | `403` |
| **Suspended / Removed Staff** | `403` | `200` | `403` |
| **Suspended Company Member** | `403` (`COMPANY_SUSPENDED`) | `200` | `403` |
| **Globally Disabled User** | `401`/`403` | `401`/`403` | `403` |
| **Super Admin (Pre-MFA)** | `403` | `200` | `403` |
| **Super Admin (MFA-Verified)** | `403` (`TENANT_CONTEXT_REQUIRED`) | `200` | `200` |

---

## 2. Cross-Tenant Isolation Matrix (20+ Tests)

Every tenant-scoped read/write/export/report/search endpoint was verified to prevent Company B from viewing, mutating, deleting, or referencing Company A records (`404` on direct IDs, `403` on cross-company FKs, zero leakage in list/search/aggregate responses, and forged `companyId` query/body/`X-Company-Id` headers ignored).

---

## 3. Security Controls Verified

- NoSQL injection payloads (`{ $ne: "" }`, `search[$ne]=foo`) safely rejected or neutralized.
- Zero password hashes, refresh token hashes, MFA secrets, or internal suspension notes in API responses.
- Immutable `companyId` enforced on `Product` `findOneAndUpdate`.
- `0` production or development dependency vulnerabilities (`npm audit`).
- Repository secret scan clean (only synthetic test fixtures and `env.js` guards matched).
