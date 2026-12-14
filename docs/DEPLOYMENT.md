# Deployment & Migration Overview

## Hosting Topology
- **Application Hosting:** Render Web Service defined in `render.yaml` (serves both the Express API and the built React SPA from `client/dist`, `plan: free`, `region: singapore`).
- **Database:** MongoDB Atlas (replica set required for ACID transactions).
- **Health Endpoints:**
  - `GET /api/health/live` — Liveness probe
  - `GET /api/health/ready` and `GET /api/health` — Readiness probe verifying MongoDB connection state (`503` when disconnected)

## Required Production Environment Variables
Configure secrets and environment-specific values in the Render Dashboard (`sync: false` in `render.yaml`):
- `NODE_ENV=production`
- `APP_ENV=production`
- `MONGODB_URI` (Atlas connection string)
- `MONGODB_DB_NAME` (target database name, e.g., `inventiq_v3`)
- `JWT_SECRET` (strong random secret, minimum 32 characters)
- `MFA_ENCRYPTION_KEY` (64 hex characters representing 32 bytes; must differ from `JWT_SECRET`)
- `CLIENT_URL` and `PUBLIC_APP_URL` (exact HTTPS origin)
- `ALLOWED_ORIGINS` (comma-separated allowed HTTPS origins)
- `TRUST_PROXY_HOPS=1`
- `MAINTENANCE_WRITE_FREEZE=false` (`true` only during controlled maintenance/cutover windows)
- `ALLOW_DEMO_SEED=false`
- `VITE_API_BASE_URL=/api`

Generate a valid `MFA_ENCRYPTION_KEY` locally (never commit or reuse across environments):
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

## Free-Tier Atlas Local CLI Workflow
Render Free Tier does not include an interactive SSH shell. Run backup, migration, financial reconciliation, and Super Admin CLI scripts from a trusted local workstation:
1. Temporarily add **only your current workstation IP** to MongoDB Atlas Network Access (never use `0.0.0.0/0`).
2. Supply `MONGODB_URI`, `MONGODB_DB_NAME`, and `APP_ENV=production` in your local shell session (never commit `.env` files).
3. Run the required CLI (`backupRestore.js`, `migrateV2ToV3.js`, `seedSuperAdmin.js --confirm-production`, or `resetSuperAdminMfa.js --confirm-production`).
4. Immediately remove the temporary workstation IP from Atlas Network Access upon completion.

## V2-to-V3 Migration & Cutover Strategy
Migration utilities in `server/src/migration/` (`migrateV2ToV3.js`, `backupRestore.js`, `financialReconciler.js`, `migrationSafety.js`) support dry-run planning, `.ejson.gz` + SHA-256 backup/restore, and full financial/inventory reconciliation while blocking accidental writes to unsafe targets.

- **V2 Write-Stop Gap & Options:** The live InventIQ 2.0 `main` deployment does not include `MAINTENANCE_WRITE_FREEZE`. Before migrating live data, stop V2 writes by either temporarily suspending the V2 Render web service during a scheduled maintenance window or putting V2 into a read-only/maintenance state before taking the final backup.
- **Database Strategy (`inventiq` → `inventiq_v3`):** Keep the existing `inventiq` database untouched as the V2 fallback. Run `migrateV2ToV3.js` from `inventiq` (read-only source) into `inventiq_v3` (isolated V3 target), verify with `financialReconciler.js`, and point V3 Render to `MONGODB_DB_NAME=inventiq_v3`.

## 20-Step Production Cutover Sequence
1. Verify all CI checks (`npm run test:backend`, `npm run test:frontend`, `npm run build`, `npm run audit:prod`) pass on the release commit.
2. Confirm no secrets exist in the repository and `render.yaml` uses `sync: false` for all secrets.
3. Announce maintenance window and stop writes on InventIQ 2.0 (suspend V2 Render service or close active operator sessions).
4. Temporarily allowlist your local workstation IP in MongoDB Atlas Network Access.
5. Take a full `.ejson.gz` + SHA-256 backup of `inventiq` using `node server/src/scripts/migrateV2ToV3.js --mode=backup --db-name=inventiq --out=<path>` and verify checksums with `--mode=verify-backup`.
6. Run `node server/src/scripts/migrateV2ToV3.js --mode=dry-run --source-db=inventiq --target-db=inventiq_v3` and inspect the migration plan.
7. Execute `node server/src/scripts/migrateV2ToV3.js --mode=apply --source-db=inventiq --target-db=inventiq_v3 --confirm-apply`.
8. Run `node server/src/scripts/migrateV2ToV3.js --mode=verify --source-db=inventiq --target-db=inventiq_v3` (and `node server/src/scripts/initProductionDb.js` against `inventiq_v3`) to confirm zero financial discrepancies and all V3 indexes.
9. Provision the singleton Super Admin in `inventiq_v3` using `node server/src/scripts/seedSuperAdmin.js --confirm-production` and save the one-time MFA enrollment token securely.
10. Remove the temporary workstation IP from Atlas Network Access.
11. Configure all required Render Dashboard environment variables (`MONGODB_DB_NAME=inventiq_v3`, `MFA_ENCRYPTION_KEY`, `JWT_SECRET`, `CLIENT_URL`, `PUBLIC_APP_URL`, `ALLOWED_ORIGINS`, `MAINTENANCE_WRITE_FREEZE=true` for initial read-only verification).
12. Merge the verified release branch into `main` (or trigger the Render deploy from the target branch).
13. Wait for Render build & deploy to complete and verify `GET /api/health/ready` returns `200`.
14. Sign in as Super Admin, complete TOTP MFA enrollment using the one-time token, and store recovery codes offline.
15. Verify read-only health and tenant isolation checks in production.
16. Set `MAINTENANCE_WRITE_FREEZE=false` in Render Dashboard and redeploy/restart.
17. Verify login, Company Admin workspace, and Staff connection flows in the live browser.
18. Monitor Render logs and Atlas metrics for errors or unexpected 5xx responses.
19. Retain the pre-cutover `inventiq` database and `.ejson.gz` backup untouched until the post-cutover soak period completes.
20. Document the completed release commit and verification timestamps.

## Rollback Procedures
- **Pre-Write Rollback (before V3 accepts live writes):**
  1. Revert `main` or redeploy the previous V2 commit (`be79c3a`) on Render.
  2. Set `MONGODB_DB_NAME` back to `inventiq` (or remove V3-only env vars if reverting to V2).
  3. Resume the V2 service; `inventiq` remains unmodified.
- **Post-Write Rollback (after V3 has accepted live writes):**
  1. Set `MAINTENANCE_WRITE_FREEZE=true` in Render immediately to halt further V3 mutations.
  2. Export a `.ejson.gz` snapshot of `inventiq_v3` for audit/reconciliation.
  3. Restore from the pre-cutover `.ejson.gz` backup via `node server/src/scripts/migrateV2ToV3.js --mode=restore --confirm-restore` if reverting data, or switch Render back to the V2 commit pointing to `inventiq` while reconciling any post-cutover transactions offline.
