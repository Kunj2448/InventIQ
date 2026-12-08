# InventIQ 3.0 — Platform Owner Recovery Policy & CLI

## 1. Recovery Policy

No public API, Company Admin, Staff member, or email-only link can disable Super Admin MFA or reset the owner password.

## 2. Recovery Scenarios

1. **Authenticator Lost, Recovery Codes Available:**
   - Sign in with owner email + password → `/mfa/verify` → switch to **Use a Recovery Code** (`POST /api/auth/mfa/recovery`).
   - Requires valid owner password + valid restricted session + unused single-use recovery code.
   - Regenerate recovery codes (`POST /api/auth/mfa/recovery/regenerate`) once inside `/platform`.
2. **Authenticator & Recovery Codes Lost (Offline Infrastructure Recovery):**
   - Requires direct authorized server/infrastructure access and interactive TTY confirmation (`RESET_OWNER_MFA`):
   ```powershell
   npm run db:reset:super-admin-mfa
   ```
   - `server/src/scripts/resetSuperAdminMfa.js` preserves the existing `super_admin` `_id`, revokes all active owner `Session`s, clears `mfaSecretEncrypted`, `mfaPendingSecretEncrypted`, `mfaRecoveryCodeHashes`, and `mfaLastAcceptedStep`, records `SUPER_ADMIN_MFA_RESET` in `PlatformAuditLog`, and mandates fresh TOTP re-enrollment on next login.
   - **Trust Assumption:** Access to the runtime host, `MONGODB_URI`, and `MFA_ENCRYPTION_KEY` constitutes root infrastructure trust.
3. **Owner Password Change:**
   - `POST /api/auth/mfa/change-password` requires `PLATFORM_READY`, current password verification, fresh TOTP verification, and strong new password (16–72 UTF-8 bytes), and revokes all active owner sessions.
