# InventIQ 3.0 — Backup & Restoration Report (Phase 22)

## 1. Backup Execution

- **Source**: `inventiq_v3_rehearsal_source` (`127.0.0.1:27019`)
- **Archive Format**: EJSON gzip (`inventiq_v3_rehearsal_source_2026-12-11T05-50-11-281Z.ejson.gz`) stored outside the Git repository under `%LOCALAPPDATA%\InventIQ\backups\`.
- **SHA-256 Checksum**: `714661253b4658e3f91057997b7f4e37f81200c2999038a3e48adb67514556ec` (`verifyBackupArchive` returned `valid: true`).

## 2. Restoration Verification

- **Restoration Target**: `inventiq_v3_rehearsal_restore` (isolated local database, `confirmRestore: true`).
- **Collection & Document Counts**: Exact 1:1 match across all 12 collections (`users: 3`, `categories: 3`, `suppliers: 2`, `products: 4`, `purchases: 2`, `sales: 2`, `inventorylogs: 2`, `notifications: 1`, `activitylogs: 1`, `settings: 1`, `sessions: 1`, `idempotencyrecords: 1`).
- **Financial Snapshot Comparison**: `computeFinancialSnapshot(source)` === `computeFinancialSnapshot(restore)` (`financialMatch: true`).
