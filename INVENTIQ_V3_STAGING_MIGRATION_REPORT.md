# InventIQ 3.0 — Staging Migration Report (Phase 22)

**Branch:** `feat/inventiq-3.0-saas`  
**Baseline Commit:** `c234c7b` (`main` untouched at `be79c3a`)  
**Source Database:** `inventiq_v3_rehearsal_source` (synthetic legacy InventIQ 2.0 dataset)  
**Target Database:** `inventiq_v3_staging` (isolated local MongoDB 8.3 replica set `127.0.0.1:27019`)  

## 1. Schema Compatibility Fixes Applied (`migrateV2ToV3.js`)

Auditing the Phase 4 migration script against Phases 5–21 schemas uncovered and fixed three compatibility issues:
1. **`isActive` Synchronization on Migrated Catalog Records**: `Product`, `Category`, and `Supplier` queries in V3 filter on `isActive: true`, which was previously only populated via Mongoose `pre('save')` hooks. `migrateV2ToV3.js` now backfills `isActive: d.status !== 'archived'` during bulk migration when `isActive` is undefined.
2. **Employee Counter Scope Alignment**: `connectionRequestService.js` calls `Counter.nextSequence(companyId, 'employee')` when approving new Staff, whereas Phase 4 initialized `employee_seq`. `migrateV2ToV3.js` now initializes **both** `employee` and `employee_seq` to `maxSeq`, preventing `E11000` `EMP-0001` collisions on post-migration approvals (`EMP-0003` verified).
3. **Target Indexes**: Added `platformRole_1_super_admin_singleton`, `sessions.expiresAt_ttl`, and `notifications.scope_1_recipientUserId_1_createdAt_-1` to `ensureTargetIndexes`, and normalized trailing-hyphen invoice prefixes in `parseMaxSequentialNumber`.

## 2. Rehearsal Execution Summary

- **Preflight Validation**: Passed (`blockingErrors: []`, `warnings: []`).
- **Dry-Run Mode**: `ok: true`, `writesPerformed: 0`, `targetCollectionsCount: 0`.
- **Interrupted Apply & Resume**: Simulated failure after `memberships` checkpoint (`"Simulated interruption after memberships checkpoint"`); resumed cleanly with `resume: true` (`resumeOk: true`).
- **Idempotent Rerun**: Executed `apply` + `resume: true` a second time; zero duplicate companies, memberships, or business records; counters unchanged.
- **Post-Migration Staging Verification**:
  - Migrated Company Admin (`vikram.legacy@inventiq.test`) signed in with original legacy password after email verification and generated `INV-2026-00003` (single hyphen).
  - Migrated Staff (`kiran.legacy@inventiq.test`, `EMP-0001`) accessed permitted inventory/POS without cost/profit exposure; inactive legacy Staff (`meera.legacy@inventiq.test`) remained `suspended`.
  - Newly registered Staff (`rohan.staging@inventiq.test`) approved into `CMP-LEGACY-001` received `EMP-0003`.
  - Second company (`Beta Retail`) created matching SKU `PIX-PRO-256` and category `Smartphones` with zero index collisions; cross-company product read returned HTTP `404`.
  - Staging Super Admin (`owner.staging@inventiq.test`) completed mandatory MFA enrollment and was blocked from tenant business endpoints (`HTTP 403`).
