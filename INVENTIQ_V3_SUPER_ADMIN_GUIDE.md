# InventIQ 3.0 — Super Admin Provisioning & Platform Security Guide

## 1. Platform Owner Architecture

InventIQ 3.0 supports **exactly one designated Super Admin** (`platformRole: 'super_admin'`) representing the platform creator and owner:

- **No Public Registration:** Public registration endpoints cannot create or promote a `super_admin`.
- **No Auto-Provisioning:** Neither server startup nor `migrateV2ToV3.js` creates a Super Admin.
- **Database Singleton Enforcement:** `User` enforces a MongoDB partial unique index on `{ platformRole: 1 }` where `platformRole: 'super_admin'`, plus Mongoose pre-hooks blocking `platformRole` mutation on `updateOne`, `updateMany`, `findOneAndUpdate`, `replaceOne`, and `findOneAndReplace`.
- **Zero Tenant Mixing:** Super Admin has no automatic `Membership` and zero automatic access to confidential company financial/inventory records.
- **No Owner Behavior:** If no Super Admin is provisioned yet, `/api/platform/*` denies all ordinary users (`403 PLATFORM_ACCESS_DENIED`), and company workspaces operate independently.

---

## 2. Provisioning CLI (`npm run db:seed:super-admin`)

Run `server/src/scripts/seedSuperAdmin.js` interactively in a TTY terminal (Windows PowerShell or POSIX):

```powershell
npm run db:seed:super-admin
```

### Security Controls
- Interactive TTY only; `--password` / `-p` CLI arguments are rejected.
- Masked password and confirmation prompts (minimum 16 characters, maximum 72 UTF-8 bytes for bcrypt compatibility).
- Rejects `production` / `inventiq` during Phase 6 (`PRODUCTION_PROVISIONING_BLOCKED`).
- Rejects converting an existing ordinary `User` email (`email` conflict check) and rejects duplicate `super_admin` creation.
- Records a sanitized `SUPER_ADMIN_PROVISIONED` event in `PlatformAuditLog`.

---

## 3. Platform API Endpoints (`/api/platform`)

All routes under `server/src/routes/platformRoutes.js` enforce `requireAuthentication` → `requireActiveAccount` → `requireSuperAdmin` (which mandates `requireCompletedMFA` and `PLATFORM_READY`):

- `GET /api/platform/me`: Sanitized owner profile + MFA security summary.
- `GET /api/platform/security/status`: MFA enrollment state, unused recovery code count, `authenticationLevel`, `mfaVerifiedAt`, `mfaResetAt`, and active session count.

---

## 4. Environment Variable Contract

| Variable | Purpose | Validation |
|---|---|---|
| `MFA_ENCRYPTION_KEY` | 32-byte AES-256-GCM key (64 hex or 44 base64 chars) | Must be independent from `JWT_SECRET`; fail-closed if missing/invalid outside `test` |
| `MFA_ISSUER` | Authenticator app label (default: `InventIQ Platform`) | Trimmed string |
| `MFA_CHALLENGE_TTL` | Restricted MFA session timeout in seconds (default: `600`) | Minimum `60` |
| `MFA_ENROLLMENT_TTL` | Pending TOTP setup secret TTL in seconds (default: `600`) | Minimum `60` |
