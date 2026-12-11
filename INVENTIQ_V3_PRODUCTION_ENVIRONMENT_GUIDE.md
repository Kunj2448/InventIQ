# InventIQ 3.0 — Production Environment Variable & Infrastructure Guide (Phase 23A)

> [!CAUTION]
> **Never commit secret values, API keys, encryption keys, or real MongoDB Atlas URIs to Git.** All secrets must be entered directly in the Render Dashboard.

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
| `EMAIL_TRANSPORT` | Email provider mode | Required (V3) | New (V3) | No | `brevo` (`test` is forbidden in prod) | Yes | Safe |
| `BREVO_API_KEY` | Brevo HTTPS `/v3/smtp/email` API key | Required (V3) | New (V3) | **Yes** | `xkeysib-...` | Yes | Safe to pre-stage |
| `EMAIL_FROM_ADDRESS` | Verified Brevo sender address | Required (V3) | New (V3) | No | Verified email/domain | Yes | Safe to pre-stage |
| `EMAIL_FROM_NAME` | Display sender name | Optional | New (V3) | No | `InventIQ` | Yes | Safe |
| `CLIENT_URL` | Primary public origin for verification/reset links | Required | Existing | No | `https://inventiq-5gk1.onrender.com` | Yes | Already set |
| `ALLOWED_ORIGINS` | Strict CORS allowlist | Required | Existing | No | Comma-separated HTTPS origins | Yes | Already set |
| `ALLOW_DEMO_SEED` | Blocks demo seeding in prod/staging | Required | Existing | No | `"false"` | Yes | Already set |
| `MAINTENANCE_WRITE_FREEZE` | Emergency/cutover write-freeze toggle | Optional | New (23A) | No | `"true"` during cutover, omit otherwise | Yes | Safe (omit until cutover) |
| `VITE_API_BASE_URL` | Frontend API base path | Required | Existing | No | `/api` | Rebuild | Already set |

## 2. Brevo Production Email Setup (Free Plan)

- **Official Brevo Free Plan Limits**: **300 emails/day** hard cap (resets daily, no rollover; transactional retry queue holds up to 1,000 overflow emails; includes "Sent with Brevo" footer). No credit card required.
- **Owner Manual Steps**:
  1. Sign in to Brevo (free tier) -> **Senders, Domains & Dedicated IPs** -> add and verify your sender email/domain (SPF/DKIM if custom domain, or verified single sender email).
  2. Go to **SMTP & API -> API Keys** -> **Generate a new API key** (never share or commit it).
  3. Set `EMAIL_TRANSPORT=brevo`, `BREVO_API_KEY=<key>`, `EMAIL_FROM_ADDRESS=<verified-sender>`, and `EMAIL_FROM_NAME=InventIQ` in Render.
  4. Verify `CLIENT_URL=https://inventiq-5gk1.onrender.com` so verification & password reset links point to production.
  5. Test delivery only to an owner-controlled test inbox after deployment.

## 3. Production MFA Encryption Key Generation

`server/src/utils/mfaCrypto.js` encrypts TOTP secrets using **AES-256-GCM** (`v: 1`, 12-byte random IV, auth tag) requiring a **32-byte key** (64 hex chars or 44 base64 chars), distinct from `JWT_SECRET`.

Generate a fresh key locally (never commit or paste into chat/reports):
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```
Store the generated value in an encrypted password manager outside Git and set it as `MFA_ENCRYPTION_KEY` in Render. Rotating this key without re-encrypting existing `mfaSecretEncrypted` values will break TOTP verification for enrolled Super Admin accounts.
