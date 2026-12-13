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

## Running Tests
- **Backend (`server/`):** Uses `mongodb-memory-server` / local replica set on port `27018` (`inventiq_v3_test`). Run `npm --prefix server test`.
- **Frontend (`client/`):** Uses Vitest + JSDOM + React Testing Library. Run `npm --prefix client test`.
- **Production Build:** `npm --prefix client run build`.
