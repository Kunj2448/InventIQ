# InventIQ 3.0 — Production Maintenance & Write-Freeze Plan

## 1. Important Pre-Cutover Distinction (V2 vs. V3)

> [!WARNING]
> `MAINTENANCE_WRITE_FREEZE=true` is implemented on the **InventIQ 3.0** (`feat/inventiq-3.0-saas`) branch and does **not** automatically protect the currently deployed **InventIQ 2.0** (`main` @ `be79c3a`) service!

Before running the Phase 23B database migration against production `inventiq`:
1. **Freeze Live V2 Writes**: Either temporarily suspend/scale down the live Render `inventiq-web` V2 service during the maintenance window, OR temporarily restrict the Atlas `inventiq_app` user to `read` (removing `readWrite` during backup + migration) so no active V2 browser session can write to `inventiq` while migrating.
2. Wait 30–60 seconds for in-flight V2 transactions to finish.
3. Capture fresh EJSON backup of `inventiq` (`backupDatabase`) and verify SHA-256 (`verifyBackupArchive`).

## 2. V3 Cutover & Post-Cutover Maintenance Controls

Once InventIQ 3.0 is deployed:
1. **`MAINTENANCE_WRITE_FREEZE=true`** (Express middleware in `server/src/app.js`): blocks all non-health/non-platform write mutations (`POST`, `PUT`, `PATCH`, `DELETE`) with `HTTP 503` (`code: "MAINTENANCE_MODE"`, `Retry-After: 300`).
2. **`PlatformSetting.maintenanceMode = true`**: database-level toggle blocking tenant operational endpoints and new registrations.
3. Unset `MAINTENANCE_WRITE_FREEZE` only after post-cutover smoke checks and financial reconciliation pass.
