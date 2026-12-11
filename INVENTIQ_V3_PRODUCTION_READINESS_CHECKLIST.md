# InventIQ 3.0 — Production Readiness Checklist

## 1. Owner Manual Prerequisites (Required Before Phase 23B)

- [ ] **Production MFA Encryption Key**: Generate 32-byte hex key locally (`crypto.randomBytes(32).toString('hex')`) and store in password manager.
- [ ] **MongoDB Atlas Audit**: Log in to Atlas Console and check:
  - Cluster tier (expected `M0` Free Tier, `512 MB` storage limit).
  - Current storage size + index size of `inventiq` database vs. remaining headroom.
  - Database user `inventiq_app` permissions (`readWrite` on target DB; temporary index/migration permissions scoped strictly to cutover window).
  - Network Access allowlist (verify Render outbound IPs / existing allowlist; **never** leave `0.0.0.0/0` open permanently).
- [ ] **Render Auto-Deploy Protection**: Disable `Auto-Deploy` temporarily on `inventiq-web` (or hold `feat/inventiq-3.0-saas` -> `main` merge) until database migration is verified complete.

*(External email setup such as Brevo or Gmail API is **not required**.)*

## 2. Database Migration Architecture Decision

- **Option A (Preferred if Atlas storage headroom allows)**: Migrate `inventiq` -> separate `inventiq_v3` database (`MONGODB_DB_NAME=inventiq_v3`). Keeps InventIQ 2.0 `inventiq` untouched for instant pre-traffic rollback.
- **Option B (Fallback if M0 `512 MB` headroom cannot hold two copies)**: Fresh EJSON backup + isolated restoration test + full write freeze before in-place migration.

## 3. Super Admin Provisioning Checklist (Post-Cutover Only)

- [ ] Run `seedSuperAdmin.js` CLI once against production target DB (interactive owner input, no default credentials).
- [ ] Sign in at `https://inventiq-5gk1.onrender.com/login`, complete mandatory TOTP MFA enrollment, and save MFA recovery codes offline.
- [ ] Confirm public `/register` does not expose Super Admin creation and `GET /api/products` returns `403` for Super Admin.
