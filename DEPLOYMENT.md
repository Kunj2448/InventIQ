# InventIQ 2.0 — Production Deployment Guide

## 1. Architecture Overview
- **Single-Origin Deployment:** Node.js 22 + Express 5 serves the compiled React + Vite SPA (`client/dist/`) and mounts all REST endpoints under `/api` on one HTTPS origin.
- **Database:** MongoDB Atlas (replica-set cluster required for ACID multi-document transactions).
- **Authentication:** `HttpOnly` cookies (`inventiq_access`, `inventiq_refresh`), double-submit `inventiq_csrf` + `X-CSRF-Token`, and revocable MongoDB `Session` records.

## 2. Environment Variables Checklist
| Variable | Scope | Example / Requirement |
|---|---|---|
| `NODE_ENV` | Server | `production` |
| `PORT` | Server | `10000` (hosting-provided) |
| `MONGODB_URI` | Server | `mongodb+srv://<user>:<password>@<cluster>.mongodb.net/inventiq_prod?retryWrites=true&w=majority` |
| `JWT_SECRET` | Server | Cryptographically random >= 32 characters (never use placeholders) |
| `CLIENT_URL` | Server | `https://your-app.onrender.com` |
| `ALLOWED_ORIGINS` | Server | `https://your-app.onrender.com` |
| `TRUST_PROXY_HOPS` | Server | `1` (integer `0..5` matching reverse proxy hop count) |
| `ALLOW_DEMO_SEED` | Server | `false` (startup fails if `true` in production) |
| `VITE_API_BASE_URL` | Build | `/api` |

## 3. Render Deployment (`render.yaml`)
1. Push the repository to GitHub (`.env` files are excluded via `.gitignore`).
2. In Render Dashboard, choose **New -> Blueprint** and select the repository (`render.yaml`).
3. Set secret environment variables (`MONGODB_URI`, `JWT_SECRET`, `CLIENT_URL`, `ALLOWED_ORIGINS`) in the Render UI (`sync: false`).
4. Render runs `npm run install:all && npm run build` and starts with `npm start`, monitoring `/api/health/ready`.
5. Once live, run one-time database initialization and initial admin provisioning (Section 4) — never enable `ALLOW_DEMO_SEED`.

## 4. Initial Database & Admin Provisioning (Windows PowerShell)
```powershell
# 1. Dry-run index check
$env:MONGODB_URI = "mongodb+srv://<user>:<password>@<cluster>.mongodb.net/inventiq_prod?retryWrites=true&w=majority"
node server/src/scripts/initProductionDb.js --dry-run

# 2. Sync indexes & initialize singleton Settings
npm run db:init

# 3. Provision initial Administrator (remove temp env vars immediately afterward)
$env:INITIAL_ADMIN_EMAIL = "admin@yourbusiness.com"
$env:INITIAL_ADMIN_PASSWORD = "<strong-unique-password-12+-chars>"
$env:INITIAL_ADMIN_NAME = "Business Administrator"
npm run db:seed:admin
Remove-Item Env:INITIAL_ADMIN_EMAIL, Env:INITIAL_ADMIN_PASSWORD, Env:INITIAL_ADMIN_NAME
```

## 5. Free-Tier Hosting Limitations (Render Free Web Service)
- Spins down after 15 minutes of inactivity (cold start ~30–50s on first request).
- Single process / 512 MB RAM: in-memory `express-rate-limit` is per-instance; if scaling horizontally, configure a shared Redis store.
- Render Free does not guarantee static outbound IPs; see `DATABASE.md` for MongoDB Atlas network access guidance.
