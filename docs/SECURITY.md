# Security Overview

## Authentication & Sessions
- **Password Policy:** 8-character minimum, 72 UTF-8 byte maximum (preserving full bcrypt compatibility without silent truncation), and compromised/single-character password rejection (`server/src/utils/passwordPolicy.js`).
- **Cookies & CSRF:** Access and refresh JWTs are stored in `HttpOnly` cookies (`SameSite=Lax` for access, `SameSite=Strict` scoped to `/api/auth` for refresh). State-changing cookie requests require Origin/Referer validation and a double-submit `X-CSRF-Token`.
- **Session Rotation & Revocation:** Refresh tokens rotate with replay detection and a short concurrent-tab grace window. Password changes, password recovery, and suspension immediately revoke active sessions.

## Account Recovery & Super Admin MFA
- **User Account Recovery:** Registration generates 8 single-use recovery codes (80 bits of entropy each, stored as salted SHA-256 hashes). `POST /api/auth/recover-password` consumes codes atomically via `$pull`, enforces per-account lockout, and never bypasses Super Admin MFA.
- **Super Admin Protection:** A partial unique index enforces a single `super_admin` account. TOTP secrets are encrypted with AES-256-GCM (`MFA_ENCRYPTION_KEY`), and sensitive platform security actions require fresh TOTP verification.
