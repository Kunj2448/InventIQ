# Deployment & Migration Overview

## Hosting Topology
- **Application Hosting:** Render Web Service defined in `render.yaml` (serves both the Express API and the built React SPA from `client/dist`).
- **Database:** MongoDB Atlas (replica set required for ACID transactions).
- **Health Endpoints:**
  - `GET /api/health/live` — Liveness probe
  - `GET /api/health/ready` and `GET /api/health` — Readiness probe verifying MongoDB connection state (`503` when disconnected)

## Required Production Environment Variables
- `NODE_ENV=production`
- `APP_ENV=production`
- `MONGODB_URI` (targeting the production database)
- `JWT_SECRET` (strong random secret, minimum 32 characters)
- `MFA_ENCRYPTION_KEY` (64 hex characters)
- `CLIENT_URL` and `PUBLIC_APP_URL` (exact HTTPS origin)
- `TRUST_PROXY_HOPS=1`

## V2-to-V3 Migration Tooling
Migration utilities in `server/src/migration/` (`migrateV2ToV3.js`, `backupRestore.js`, `financialReconciler.js`, `migrationSafety.js`) support dry-run planning, `.ejson.gz` + SHA-256 backup/restore, and full financial/inventory reconciliation while blocking accidental writes to unsafe targets.
