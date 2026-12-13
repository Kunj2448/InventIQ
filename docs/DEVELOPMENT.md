# Development Guide

## Replica Set Requirement
InventIQ uses MongoDB multi-document transactions. Local development requires a single-node replica set (`rs0`), for example on port `27019`:
```bash
mongod --port 27019 --dbpath ./mongo-rs0 --replSet rs0 --bind_ip 127.0.0.1
```
Initialize once with `rs.initiate({ _id: "rs0", members: [{ _id: 0, host: "127.0.0.1:27019" }] })`.

## Environment Safeguards
`server/src/config/db.js` and `server/src/config/env.js` enforce environment isolation:
- Non-production `APP_ENV` refuses connections to the production `inventiq` database or production credentials.
- `ALLOW_DEMO_SEED=true` is rejected in `staging` and `production`.
- No external email credentials are required; registration and recovery run completely standalone.

## Testing Architecture & Commands
Backend tests use `mongodb-memory-server` / local replica set on port `27018` (`inventiq_v3_test`) and use fast test-only bcrypt hashing (`NODE_ENV=test`) without weakening production hashing (`10` rounds). Frontend tests use Vitest + JSDOM (`pool: 'vmThreads'`) + React Testing Library.

| Command | Scope | When to Use |
|---|---|---|
| `npm run test:quick` | Fast smoke suite (env, isolation, password policy, email-free auth, P0/P1 regressions) | Minor edits & quick sanity checks |
| `npm run test:security` | Auth, Super Admin MFA, session concurrency, tenant isolation, platform governance | Authentication, RBAC, or security changes |
| `npm run test:business` | Inventory, POS, sales, purchases, financials, Connection IDs, memberships | Business logic or financial changes |
| `npm run test:frontend` | Full optimized React/Vitest suite | Frontend UI or routing changes |
| `npm run test:backend` | Full optimized backend Vitest suite | Backend API or schema changes |
| `npm run test:all` | Complete backend + frontend regression suite | End of feature/phase & pre-merge to `main` |
| `npm run test:e2e` | Playwright end-to-end specs | Major workflow or release verification |

## Recommended Workflow
- **Small UI or service change:** Run `npm run test:quick` or the targeted tier (`test:security`, `test:business`, `test:frontend`).
- **Documentation-only change:** No application tests required unless executable configuration changed.
- **Production release / PR to `main`:** Run `npm run test:all`, `npm run build`, `npm run audit:prod`, and role-based browser verification.
