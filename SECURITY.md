# InventIQ 2.0 — Security Architecture & Operations Guide

## 1. Authentication Architecture
- **Session Model:** Cookie-based authentication backed by revocable server-side sessions stored in MongoDB (`Session` model).
- **Access Token:** Short-lived (`15m`) HS256 JWT stored in an `HttpOnly` cookie (`inventiq_access`, `Path=/api`, `SameSite=Lax`, `Secure` when `NODE_ENV=production`).
- **Refresh Token:** 48-byte cryptographically random opaque token stored in an `HttpOnly` cookie (`inventiq_refresh`, `Path=/api/auth`, `SameSite=Strict`, `Secure` when `NODE_ENV=production`). Only its SHA-256 digest (`refreshTokenHash`) is persisted in MongoDB.
- **Browser Storage:** Authentication tokens are **never** stored in `localStorage` or `sessionStorage`.

## 2. Session Lifecycle
- **Login (`POST /api/auth/login`):** Validates credentials in constant time, enforces account lockout (`maxLoginAttempts`, 15-minute lock), creates a `Session` record bounded by `Setting.sessionTimeoutMinutes`, and sets `inventiq_access`, `inventiq_refresh`, and `inventiq_csrf` cookies.
- **Refresh (`POST /api/auth/refresh`):** Verifies the refresh cookie hash against `Session`, rotates `refreshTokenHash` on every use, extends `expiresAt`, and issues fresh cookies. Replaying a rotated/revoked refresh token triggers reuse detection and revokes all active sessions for that user.
- **Logout (`POST /api/auth/logout`):** Revokes the server-side `Session` (`revokedAt`) and clears all auth/CSRF cookies.
- **Automatic Revocation:** Password changes (`PUT /api/settings/change-password`, `PUT /api/staff/:id/reset-password`), account deactivation/deletion (`PUT /api/staff/:id`, `PUT /api/staff/:id/toggle-status`, `DELETE /api/staff/:id`), and role changes immediately revoke all active `Session` records for the affected user. `Session.expiresAt` also carries a MongoDB TTL index (`expireAfterSeconds: 0`).

## 3. Cookie Configuration
| Cookie | HttpOnly | Secure (Prod) | SameSite | Path | Purpose |
|---|---|---|---|---|---|
| `inventiq_access` | `true` | `true` | `Lax` | `/api` | Short-lived (`15m`) HS256 JWT (`id`, `role`, `sid`) |
| `inventiq_refresh` | `true` | `true` | `Strict` | `/api/auth` | Rotating opaque refresh credential |
| `inventiq_csrf` | `false` | `true` | `Lax` | `/` | Double-submit CSRF token |

## 4. CSRF Protection
- All state-changing requests (`POST`, `PUT`, `PATCH`, `DELETE`) pass through `createCsrfMiddleware` (`server/src/middleware/csrfMiddleware.js`):
  1. Validates `Origin` (and `Referer` when present without `Origin`) against `allowedOrigins`.
  2. Requires `X-CSRF-Token` header matching `inventiq_csrf` cookie using `crypto.timingSafeEqual` for cookie-authenticated mutations.

## 5. CORS Policy
- Configured in `server/src/app.js` using an explicit allowlist (`CLIENT_URL` + `ALLOWED_ORIGINS` from `server/src/config/env.js`).
- Wildcard `*` is never used with `credentials: true`. Missing origin allowlist in `production` fails startup.
- Vite dev server (`client/vite.config.js`) proxies `/api` to `http://localhost:5000` for same-origin local development; production should likewise serve frontend + `/api` same-origin via reverse proxy.

## 6. Role Permission Matrix
| Module / Capability | Unauthenticated | Staff | Admin |
|---|---|---|---|
| Health (`/api/health*`) | Read | Read | Read |
| Auth (`/api/auth/login`, `/refresh`, `/logout`, `/csrf`) | Allowed | Allowed | Allowed |
| Auth Register (`POST /api/auth/register`) | Denied | Denied | Allowed |
| Products & Categories (Read) | Denied | Active only (no `purchasePrice`) | Full |
| Products & Categories (Create/Edit/Archive/Delete/Stock Adj) | Denied | Denied | Allowed |
| POS / Sales (Create) | Denied | Allowed (server-authoritative price) | Allowed |
| Sales (List / Detail / Export) | Denied | Own sales only, no COGS/profit | Full |
| Sales (Update / Cancel / Record Payment / Delete) | Denied | Denied | Allowed |
| Purchases, Suppliers, Reports, Staff, Settings, Activity Logs | Denied | Denied | Allowed |
| Notifications | Denied | `products`/`sales` scope only | Full |

## 7. Password Policy
- Hashed with `bcryptjs` (`genSalt(10)`). Hashes have `select: false` and are stripped by `User.toJSON()`.
- Backend enforces `Setting.minPasswordLength` (default `8`) and rejects passwords exceeding 72 UTF-8 bytes to prevent silent bcrypt truncation.
- No public self-registration exists; all accounts are provisioned by an Administrator.

## 8. Rate Limiting & Proxy Trust
- General `/api` limiter: `300` requests / `15 min` per IP.
- Auth limiter (`/api/auth/login`, `/api/auth/refresh`): `20` requests / `15 min` per IP.
- `trust proxy` is `false` in dev/test and defaults to `1` hop in `production` (configurable via `TRUST_PROXY_HOPS`).
- **Limitation:** Default `express-rate-limit` uses in-memory storage; multi-instance deployments should configure a shared Redis store.

## 9. Environment Variables
- Required in production: `NODE_ENV=production`, `MONGODB_URI` (non-localhost Atlas TLS URI), `JWT_SECRET` (random >= 32 chars, not in insecure blocklist), `CLIENT_URL` / `ALLOWED_ORIGINS`.
- `ALLOW_DEMO_SEED` is blocked in production (`env.js` and `seedDatabase.js`).
- Never place secrets in `VITE_*` variables.

## 10. Database Security Requirements
- Use a dedicated least-privilege MongoDB Atlas database user (`readWrite` on the target DB only), TLS enabled, IP access list restricted to hosting egress IPs, and separate dev/test/prod databases on a replica-set (required for ACID transactions).

## 11. Security Logging
- `server/src/utils/securityLogger.js` writes sanitized security events (`LOGIN_SUCCESS`, `LOGIN_FAILED`, `ACCOUNT_LOCKED`, `LOGOUT`, `SESSION_REVOKED`, `USER_CREATED`, `ROLE_CHANGED`, `ACCOUNT_ACTIVATED`, `ACCOUNT_DEACTIVATED`, `PASSWORD_CHANGED`, `AUTHORIZATION_FAILED`, `SECURITY_SETTINGS_UPDATED`) to `ActivityLog` (read-only `GET /api/activity-logs`, Admin-only). Passwords, tokens, and cookies are never logged.

## 12. Secret Rotation & Session Revocation Procedures
- **Rotate `JWT_SECRET`:** Update `JWT_SECRET` in environment secrets and restart API servers; all existing `inventiq_access` JWTs invalidate immediately and users re-authenticate or refresh if needed (if full forced re-login is desired, also run `db.sessions.updateMany({ revokedAt: null }, { $set: { revokedAt: new Date(), revokedReason: 'secret_rotation' } })`).
- **Revoke a Compromised User Session:** Deactivate the user or reset their password in Staff Management (automatically revokes all active `Session` records for that user), or revoke directly in MongoDB `sessions`.

## 13. Known Limitations
- In-memory rate limiting is per-process.
- Account lockout (`15 min`) can temporarily inconvenience a targeted user if an attacker repeatedly submits wrong passwords for a known email.
- `Settings` preferences such as `pageSize` and `dateFormat` are persisted in DB for configuration but list pagination sizes remain fixed in UI components.

## 14. Windows Local Development Instructions
1. Start a local replica-set `mongod` on port `27019` (`--replSet rs0`) for isolated dev.
2. Configure `server/.env` from `server/.env.example` with local `MONGODB_URI` and `JWT_SECRET`.
3. Run `npm --prefix server start` (port `5000`) and `npm --prefix client run dev` (port `3000`, proxies `/api` to `5000`).

## 15. Production Deployment Security Checklist
- [ ] `NODE_ENV=production` and `TRUST_PROXY_HOPS` set accurately for reverse proxy.
- [ ] HTTPS/TLS terminated at reverse proxy with `X-Forwarded-Proto: https`.
- [ ] Strong random `JWT_SECRET` (>= 32 chars) and least-privilege MongoDB Atlas `MONGODB_URI`.
- [ ] `CLIENT_URL` / `ALLOWED_ORIGINS` set to exact HTTPS frontend origin(s).
- [ ] `ALLOW_DEMO_SEED=false` (never run `seedDatabase.js` in production).
- [ ] Same-origin `/api` reverse proxy configured so `inventiq_access` (`Lax`) and `inventiq_refresh` (`Strict`) cookies work seamlessly.
