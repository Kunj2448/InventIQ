# InventIQ 3.0 — Production Cutover Plan (Phase 23 Runbook)

> [!IMPORTANT]
> **Do not execute during Phase 22.** Phase 23 requires explicit user authorization, production secret verification, and a scheduled maintenance window.

## 1. Pre-Cutover Prerequisites & Blockers

1. **Production Email Provider (Blocker)**: Replace `EMAIL_TRANSPORT=test` with verified Brevo HTTPS API credentials (`BREVO_API_KEY`, verified sender domain/email) so migrated users can complete email verification (`emailVerifiedAt: null`) and new registrations receive real emails.
2. **Required Production Secrets**:
   - `MONGODB_URI` (Atlas least-privilege `inventiq_app` user, restricted IP allowlist)
   - `INVENTIQ_RUNTIME_ARCHITECTURE=v3`
   - `MFA_ENCRYPTION_KEY` (32-byte hex/base64 key, stored only in Render env vars)
   - `JWT_SECRET`, `JWT_REFRESH_SECRET` (distinct, ≥32 chars)
   - `APP_ENV=production`, `NODE_ENV=production`
3. **Free-Tier Capacity Check**: Confirm Atlas M0 storage (`512 MB` limit) has sufficient headroom for a separate target database or in-place backup-first cutover.

## 2. Step-by-Step Phase 23 Execution Order

1. Announce maintenance window and suspend production writes on InventIQ 2.0.
2. Capture a fresh EJSON gzip backup of production `inventiq` (`backupDatabase`) and verify SHA-256 checksum (`verifyBackupArchive`).
3. Rehearse restoration of that fresh backup into an isolated verification database (`restoreDatabase`) and confirm `computeFinancialSnapshot` matches.
4. Run `migrateV2ToV3.js --mode=dry-run` against the production source and isolated target; confirm `blockingErrors: []` and `writesPerformed: 0`.
5. Obtain explicit cutover approval, then run `migrateV2ToV3.js --mode=apply --confirm-apply`.
6. Run `migrateV2ToV3.js --mode=verify` and confirm 100% collection and financial reconciliation.
7. Merge `feat/inventiq-3.0-saas` -> `main` (after CI passes) to deploy InventIQ 3.0 to Render.
8. Provision the sole production Super Admin via `seedSuperAdmin.js` CLI and complete mandatory TOTP MFA enrollment + offline recovery code storage.
9. Execute post-deployment smoke tests (health, login, email verification flow for migrated admin, read-only dashboard check) without creating artificial business records.
10. Re-open user traffic and monitor logs/metrics; trigger [INVENTIQ_V3_ROLLBACK_GUIDE.md](INVENTIQ_V3_ROLLBACK_GUIDE.md) if any critical check fails.
