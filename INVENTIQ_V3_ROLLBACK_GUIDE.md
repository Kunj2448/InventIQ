# InventIQ 3.0 — Rollback Guide (Phase 22)

## 1. Pre-Cutover Rollback (Before V3 Accepts New Writes)

If validation or smoke checks fail during the Phase 23 maintenance window before user traffic is re-enabled:
1. Keep Render/API traffic paused or pointed at the InventIQ 2.0 `main` deployment (`be79c3a`).
2. Leave the untouched InventIQ 2.0 `inventiq` database as-is (if migrating to a separate target database) OR restore the verified pre-migration EJSON gzip backup (`restoreDatabase({ archivePath, targetUri, confirmRestore: true })`).
3. Verify SHA-256 checksum and run `computeFinancialSnapshot` against the restored database.

## 2. Post-Cutover Rollback (After V3 Accepts New Business Writes)

> [!CAUTION]
> Restoring a pre-migration backup **after** InventIQ 3.0 has accepted new sales, purchases, or stock adjustments will overwrite those post-cutover transactions.

If a critical defect is discovered after cutover:
1. Immediately enable maintenance mode or suspend writes (`maintenanceMode: true` in `PlatformSettings`).
2. Capture a fresh EJSON backup of the live V3 database **before** any rollback action.
3. Export all post-cutover `sales`, `purchases`, `inventorylogs`, `products`, and `users` created after `manifest.completedAt`.
4. Decide between **forward hotfix** (strongly preferred once new tenant writes exist) vs. **restoration + manual replay** of exported post-cutover records.
