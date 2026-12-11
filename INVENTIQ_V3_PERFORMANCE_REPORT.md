# InventIQ 3.0 — Performance Report (Phase 21)

## 1. Frontend Bundle Optimization

Lazy-loaded 23 secondary, authentication, onboarding, Staff, and Company management route pages in `client/src/routes/AppRoutes.jsx` via `React.lazy` + `<Suspense>`:

| Metric | Before (Phase 20 Baseline) | After (Phase 21) | Delta |
| :--- | :--- | :--- | :--- |
| Main `index.js` entry chunk (raw) | `312.12 kB` | `114.37 kB` | **-63.4%** |
| Main `index.js` entry chunk (gzip) | `62.17 kB` | `27.72 kB` | **-55.4%** |
| Vite production build time | `~1.0s` | `895 ms` | Pass |

Shared vendor chunks remain cleanly split:
- `react-vendor`: `228.56 kB` (`73.27 kB` gzip)
- `recharts-vendor`: `372.78 kB` (`106.52 kB` gzip)
- `index.css`: `75.68 kB` (`13.84 kB` gzip)

## 2. Backend Warm Local API Latency (15 Iterations per Endpoint)

Measured against local V3 Express + MongoDB 8.3 replica set (`127.0.0.1:27019`):

| Endpoint | Median (ms) | p95 (ms) |
| :--- | :--- | :--- |
| `GET /api/auth/me` | `15.2` | `16.2` |
| `GET /api/dashboard/summary` | `31.1` | `53.6` |
| `GET /api/products` | `15.3` | `23.3` |
| `GET /api/sales` | `15.3` | `16.7` |
| `GET /api/reports/sales` | `15.4` | `18.2` |
| `GET /api/notifications` | `15.3` | `23.0` |
| `GET /api/company/members` | `15.7` | `25.4` |
| `GET /api/platform/dashboard` | `15.9` | `24.0` |
| `GET /api/platform/companies` | `15.3` | `16.9` |

All 9 audited endpoints operate well below 55ms p95 locally with compound tenant-scoped indexes intact.
