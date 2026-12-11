# InventIQ 3.0 — Production Maintenance & Write-Freeze Plan (Phase 23A)

## 1. Two-Layer Write Freeze

1. **Environment-Level Express Write Freeze (`MAINTENANCE_WRITE_FREEZE=true`)**:
   - Implemented in `server/src/app.js` right before `/api` route mounting.
   - Blocks **all** `POST`, `PUT`, `PATCH`, and `DELETE` requests across sales/POS, purchases, inventory adjustments, registration, onboarding, and account updates with `HTTP 503` (`code: "MAINTENANCE_MODE"`, `Retry-After: 300`).
   - Permits `GET /api/health*`, `POST /api/auth/login`, `POST /api/auth/logout`, and `/api/platform/*` (for Super Admin governance).
2. **Database-Level Platform Setting (`PlatformSetting.maintenanceMode = true`)**:
   - Blocks tenant operational endpoints (`requireActiveTenant`) and registration (`registrationService`) once V3 is running.

## 2. Cutover Maintenance Sequence (Phase 23B)

1. Announce maintenance window and enable `MAINTENANCE_WRITE_FREEZE=true` (or pause writes).
2. Wait 30–60 seconds for any in-flight MongoDB transactions to drain.
3. Verify write freeze by confirming `POST /api/sales` returns `503 MAINTENANCE_MODE`.
4. Capture fresh EJSON backup of `inventiq` (`backupDatabase`) and verify SHA-256 (`verifyBackupArchive`).
5. Execute migration dry-run -> apply -> verify -> financial reconciliation.
6. Deploy InventIQ 3.0 (`main`) with `INVENTIQ_RUNTIME_ARCHITECTURE=v3`, `APP_ENV=production`, `EMAIL_TRANSPORT=brevo`, `MFA_ENCRYPTION_KEY`, and unset `MAINTENANCE_WRITE_FREEZE` after smoke checks pass.
