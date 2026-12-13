# Security Overview

## Authentication & Sessions
- **Password Policy:** 8-character minimum, 72 UTF-8 byte maximum (preserving full bcrypt compatibility without silent truncation), and compromised/single-character password rejection (`server/src/utils/passwordPolicy.js`). Applies consistently across Company Admin, Staff, and Super Admin accounts.
- **Email-Free Authentication:** Registration and login operate without external email delivery dependencies (`emailVerifiedAt` remains `null` unless explicitly verified).
- **Cookies & CSRF:** Access and refresh JWTs are stored in `HttpOnly` cookies (`SameSite=Lax` for access, `SameSite=Strict` scoped to `/api/auth` for refresh). State-changing cookie requests require Origin/Referer validation and a double-submit `X-CSRF-Token`.
- **Session Rotation & Revocation:** Refresh tokens rotate with replay detection and a short concurrent-tab grace window. Password changes, password recovery, and suspension immediately revoke active sessions.

## Account Recovery & Super Admin MFA
- **User Account Recovery:** Registration generates 8 single-use recovery codes (80 bits of entropy each, stored as salted SHA-256 hashes). `POST /api/auth/recover-password` consumes codes atomically via `$pull`, enforces per-account lockout, and never bypasses Super Admin MFA.
- **Super Admin Protection:** A partial unique index enforces a single `super_admin` account. TOTP secrets are encrypted with AES-256-GCM (`MFA_ENCRYPTION_KEY`), and sensitive platform security actions require fresh TOTP verification.
- **`MFA_ENCRYPTION_KEY` Startup Validation:** `server/src/config/env.js` and `server/src/utils/mfaCrypto.js` enforce that `MFA_ENCRYPTION_KEY` is mandatory in `staging` and `production`, decodes to exactly 32 bytes (64 hex characters preferred, or 44-character base64), rejects placeholder/repeated-character values, and must differ from `JWT_SECRET`. Startup fails closed before serving traffic if invalid.
- **Super Admin CLI Guardrails:** `server/src/scripts/seedSuperAdmin.js` and `server/src/scripts/resetSuperAdminMfa.js` require an interactive TTY, disallow CLI password flags, enforce the 8-char min / 72-byte max password policy (recommending a strong unique passphrase), and require `--confirm-production` plus exact target database name confirmation when targeting `production`, `inventiq`, or `inventiq_v3`.

## Maintenance Write-Freeze Mode
- Setting `MAINTENANCE_WRITE_FREEZE=true` enables fail-closed maintenance protection in `server/src/app.js`.
- All state-changing HTTP requests (`POST`, `PUT`, `PATCH`, `DELETE`), including `/api/platform/*` mutations, return `503 MAINTENANCE_MODE` with `Retry-After: 300`.
- Only `GET`/`HEAD`/`OPTIONS`, `/api/health*`, `/api/auth/login`, `/api/auth/logout`, and `/api/auth/mfa/verify` are exempted so operators can inspect health and authenticate/sign out during maintenance.
