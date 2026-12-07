# InventIQ 2.0 — Production Deployment Guide

## 1. Architecture Overview
- **Single-Origin Render Web Service:** Node.js 22 + Express 5 (`render.yaml`, `plan: free`, `region: singapore`) serves the compiled React + Vite SPA (`client/dist/`) and mounts all REST endpoints under `/api` on one HTTPS origin.
- **Database:** MongoDB Atlas (`inventiq` database on a replica-set cluster for ACID multi-document transactions).
- **Authentication:** `HttpOnly` `Secure` cookies (`inventiq_access` 15m JWT + `inventiq_refresh` `SameSite=Strict` opaque token stored as SHA-256 hash in `Session`), double-submit `inventiq_csrf` + `X-CSRF-Token`, `trust proxy` (`TRUST_PROXY_HOPS=1`), and revocable MongoDB `Session` records.

## 2. Production Environment Variables Checklist
Set these in Render Dashboard (**Environment** tab; secrets marked `sync: false` in `render.yaml`):

| Variable | Value / Requirement | Required by |
| :--- | :--- | :--- |
| `NODE_ENV` | `production` | Server |
| `PORT` | `10000` (Render-managed HTTP port) | Render / Server |
| `TRUST_PROXY_HOPS` | `1` (Render reverse proxy hop for TLS cookies & client IP) | Server (`app.js`) |
| `ALLOW_DEMO_SEED` | `false` (startup aborts if `true` in production) | Server (`env.js`) |
| `VITE_API_BASE_URL` | `/api` (same-origin relative API base) | Client Build |
| `MONGODB_URI` | `mongodb+srv://inventiq_app:<rotated-password>@<cluster>.mongodb.net/inventiq?retryWrites=true&w=majority` | Server (`db.js`) |
| `JWT_SECRET` | Cryptographically random hex (`>= 32` chars; generate locally via Node `crypto.randomBytes(48).toString('hex')`) | Server (`env.js`) |
| `CLIENT_URL` | `https://<your-render-service>.onrender.com` | Server CORS/CSP |
| `ALLOWED_ORIGINS` | `https://<your-render-service>.onrender.com` (comma-separated if custom domain added) | Server CORS/CSP |

> **No `JWT_REFRESH_SECRET` needed:** Refresh tokens are opaque 48-byte random tokens (`crypto.randomBytes(48)`) stored as SHA-256 hashes in `Session`, not JWTs.
> **Optional override (`JWT_EXPIRES_IN` / `MONGODB_DB_NAME`):** Default to `15m` and `inventiq` automatically when omitted.

## 3. Pre-Deployment Security Actions (Local & Atlas)
1. **Generate `JWT_SECRET` locally** (never paste secrets into chat or commit to Git):
   ```powershell
   node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
   ```
2. **Atlas Least-Privilege User & Credential Rotation:**
   - In MongoDB Atlas → **Database Access**, create `inventiq_app` with `readWrite` restricted to **`inventiq`**.
   - Rotate the password of any previously used `atlasAdmin` user.
   - Run an idempotent dry-run index check against `inventiq`:
     ```powershell
     npm run db:init -- --dry-run
     ```
3. **Application Password Rotation (Interactive Hidden Prompt):**
   - Rotate legacy migrated accounts (`admin@inventiq.com`, `staff@inventiq.com`, `kunal.shah@inventiq.com`):
     ```powershell
     npm run db:rotate-passwords
     ```
   - Prompts mask keystrokes (`*`), enforce `>= 12`-char strong passwords (`<= 72` bytes), hash via `User` bcrypt hook, revoke active sessions, and verify the new password immediately.

## 4. Render Deployment Procedure (`render.yaml`)
1. Sign in to Render Dashboard and verify the GitHub connection to `https://github.com/Kunj2448/InventIQ` (`main` branch).
2. Choose **New → Blueprint** (or create a Web Service pointing to `render.yaml`), select `plan: free`, `region: singapore`, `buildCommand: npm run install:all && npm run build`, and `startCommand: npm start`.
3. Configure all secret environment variables (`MONGODB_URI`, `JWT_SECRET`, `CLIENT_URL`, `ALLOWED_ORIGINS`) in Render before triggering the first deploy.
4. Once the service is created, open **Connect → Outbound** in Render Dashboard to copy the Singapore outbound CIDR ranges and add them to **MongoDB Atlas → Network Access** (preserve your local IP only for maintenance, and avoid permanent `0.0.0.0/0`).
5. Trigger deployment, monitor build/runtime logs, verify `GET https://<your-app>.onrender.com/api/health/ready` returns `200` (`database: "Connected"`), test route refreshes (`/dashboard`, `/products`, `/pos`), and verify Admin & Staff authentication.
6. Set **Auto-Deploy** to **After CI Checks Pass** so only GitHub Actions-verified `main` commits deploy automatically.
