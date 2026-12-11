# InventIQ 3.0 — Production Environment Variable & Infrastructure Guide

> [!CAUTION]
> **Never commit secret values, API keys, encryption keys, or real MongoDB Atlas URIs to Git.** All secrets must be entered directly in the Render Dashboard.

InventIQ 3.0 operates **without any external email provider** (no Brevo, Gmail API, SMTP, or custom domain required). Account recovery uses single-use SHA-256-hashed recovery codes.

## 1. Production Environment Variable Matrix

| Variable | Purpose | Req / Opt | Status | Secret | Format / Validation | Render Restart | Pre-Cutover Impact on V2 |
| :--- | :--- | :--- | :--- | :---: | :--- | :---: | :--- |
| `NODE_ENV` | Express production mode & SPA serving | Required | Existing | No | `production` | Yes | Already set |
| `APP_ENV` | Explicit environment isolation guard | Required | New (V3) | No | `production` | Yes | Safe if unset in V2; required in V3 |
| `INVENTIQ_RUNTIME_ARCHITECTURE` | Enforces strict V3 multi-tenant auth | Required | New (V3) | No | `v3` | Yes | **Do NOT set before V3 deploy** |
| `PORT` | HTTP bind port on Render | Required | Existing | No | `10000` | Yes | Already set |
| `TRUST_PROXY_HOPS` | Reverse proxy hops for Secure cookies & IP rate limit | Required | Existing | No | Integer `0..5` (`1` on Render) | Yes | Already set |
| `MONGODB_URI` | Atlas SRV connection string (`inventiq_app` user) | Required | Existing | **Yes** | `mongodb+srv://...` | Yes | **Keep pointing to V2 DB until cutover** |
| `MONGODB_DB_NAME` | Explicit DB override (Option A target DB) | Optional | New (V3) | No | e.g. `inventiq_v3` or `inventiq` | Yes | **Do NOT switch before migration** |
| `JWT_SECRET` | Signs access/refresh tokens | Required | Existing | **Yes** | ≥ 32 random chars | Yes | Changing invalidates V2 sessions |
| `JWT_EXPIRES_IN` | Access token TTL | Optional | Existing | No | Default `15m` | Yes | Safe |
| `MFA_ENCRYPTION_KEY` | AES-256-GCM key encrypting Super Admin TOTP secret | Required (V3) | New (V3) | **Yes** | 64 hex chars (32 bytes), != `JWT_SECRET` | Yes | Safe to pre-stage |
| `MFA_ISSUER` | Authenticator app issuer label | Optional | New (V3) | No | `InventIQ Platform` | Yes | Safe |
| `CLIENT_URL` | Primary public origin | Required | Existing | No | `https://inventiq-5gk1.onrender.com` | Yes | Already set |
| `ALLOWED_ORIGINS` | Strict CORS allowlist | Required | Existing | No | Comma-separated HTTPS origins | Yes | Already set |
| `ALLOW_DEMO_SEED` | Blocks demo seeding in prod/staging | Required | Existing | No | `"false"` | Yes | Already set |
| `MAINTENANCE_WRITE_FREEZE` | Emergency/cutover write-freeze toggle | Optional | New (23A) | No | `"true"` during cutover, omit otherwise | Yes | Safe (omit until cutover) |
| `VITE_API_BASE_URL` | Frontend API base path | Required | Existing | No | `/api` | Rebuild | Already set |

*(Obsolete variables removed: `EMAIL_TRANSPORT`, `BREVO_API_KEY`, `EMAIL_FROM_ADDRESS`, `EMAIL_FROM_NAME`, `EMAIL_VERIFICATION_TTL`, `GMAIL_*`.)*

## 2. Production MFA Encryption Key Generation

`server/src/utils/mfaCrypto.js` encrypts Super Admin TOTP secrets using **AES-256-GCM** (`v: 1`, 12-byte random IV, auth tag) requiring a **32-byte key** (64 hex chars or 44 base64 chars), distinct from `JWT_SECRET`:
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```
Store the generated value outside Git and set it as `MFA_ENCRYPTION_KEY` in Render.
