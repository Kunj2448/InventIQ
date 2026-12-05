# InventIQ 2.0 — Operations, Monitoring & Rollback (`OPERATIONS.md`)

## 1. Health & Readiness Endpoints
- **Liveness:** `GET /api/health/live` -> `200` when Express process is alive.
- **Readiness:** `GET /api/health/ready` -> `200` when MongoDB `readyState === 1`, `503` when disconnected (exposes no URIs, secrets, or stack traces).

## 2. Structured Production Logging
- Express assigns `X-Request-Id` (`crypto.randomUUID()`) to every request and logs JSON lines `{ level, requestId, method, path, status, durationMs }` in production.
- Passwords, JWTs, refresh cookies, CSRF tokens, and DB URIs are never logged.
- Security audit events (`LOGIN_SUCCESS`, `LOGIN_FAILED`, `ACCOUNT_LOCKED`, `LOGOUT`, `SESSION_REVOKED`, `ROLE_CHANGED`, `PASSWORD_CHANGED`, `AUTHORIZATION_FAILED`) are stored in MongoDB `ActivityLog`.

## 3. Rollback Procedure
- **Safe Code Rollback (no schema break):**
  1. In Render (or hosting provider), redeploy the previous known-good commit/deployment, or locally `git revert <commit>` (never `git reset --hard` on shared `main`).
  2. Verify `/api/health/ready` returns `200`.
- **Database Recovery:** Never automatically drop or roll back business collections (`sales`, `purchases`, `inventorylogs`); restore from verified `mongodump` archive if data corruption occurs.
- **Emergency Session Invalidation / Secret Rotation:** Rotate `JWT_SECRET` in hosting env vars and mark active `sessions` revoked (`revokedAt = new Date()`).
