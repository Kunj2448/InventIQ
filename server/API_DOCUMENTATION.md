# InventIQ Backend API Documentation

Base URL: `/api` (e.g. `http://localhost:5000/api`)

---

## 1. Response Envelope & HTTP Status Codes

### Success Response
```json
{
  "success": true,
  "message": "Human-readable status message",
  "data": { ... },
  "pagination": {
    "total": 42,
    "page": 1,
    "pages": 5,
    "limit": 10,
    "hasNextPage": true,
    "hasPrevPage": false
  }
}
```
*(Note: `pagination` is included on paginated endpoints both at top-level and inside `data.pagination` for backward compatibility.)*

### Error Response
```json
{
  "success": false,
  "message": "Clear error description",
  "errorCode": "VALIDATION_ERROR",
  "errors": ["field: validation message"]
}
```

### Status Codes
- `200` OK | `201` Created | `400` Validation / Bad Request | `401` Unauthenticated | `403` Forbidden (RBAC / Ownership) | `404` Not Found | `409` Conflict (Duplicate / Insufficient Stock / Referenced Record) | `422` Idempotency Payload Mismatch | `423` Account Locked | `429` Rate Limited | `500` Internal Error | `503` Service Unavailable (DB Disconnected / Standalone MongoDB).

---

## 2. Authentication & RBAC

Send JWT in header: `Authorization: Bearer <token>`

| Module | Endpoint | Methods | Admin | Staff |
| :--- | :--- | :--- | :---: | :---: |
| **Health** | `/api/health`, `/live`, `/ready` | `GET` | Public | Public |
| **Auth** | `/api/auth/login`, `/logout` | `POST` | Public | Public |
| **Auth** | `/api/auth/me` | `GET` | Yes | Yes |
| **Auth** | `/api/auth/register` | `POST` | Yes | `403` |
| **Dashboard** | `/api/dashboard/summary` | `GET` | Full | Operational only |
| **Products** | `/api/products`, `/api/products/:id` | `GET` | Full | No `purchasePrice` |
| **Products** | `/api/products`, `/:id`, `/:id/adjust-stock`, `/:id/archive` | `POST/PUT/PATCH/DELETE` | Yes | `403` |
| **Categories** | `/api/categories`, `/options`, `/:id` | `GET` | Yes | Yes |
| **Categories** | `/api/categories`, `/:id` | `POST/PUT/DELETE` | Yes | `403` |
| **Suppliers** | `/api/suppliers`, `/options`, `/:id` | `GET/POST/PUT/DELETE` | Yes | `403` |
| **Purchases** | `/api/purchases`, `/:id`, `/:id/cancel` | `GET/POST/PUT/DELETE` | Yes | `403` |
| **Sales** | `/api/sales`, `/:id` | `GET`, `POST` | All sales | Own sales only |
| **Sales** | `/api/sales/:id`, `/:id/cancel` | `PUT/DELETE/POST` | Yes | `403` |
| **Ledger** | `/api/inventory/ledger` | `GET` | Yes | `403` |
| **Reports** | `/api/reports/*` | `GET` | Yes | `403` |
| **Notifications** | `/api/notifications`, `/low-stock`, `/:id/read`, `/read-all` | `GET/PUT` | All | `products` & `sales` only |
| **Notifications** | `/api/notifications/:id`, `/clear-all` | `DELETE` | Yes | `403` |
| **Staff** | `/api/staff/*` | `GET/POST/PUT/DELETE` | Yes | `403` |
| **Activity Logs** | `/api/activity-logs` | `GET` | Yes | `403` |
| **Settings** | `/api/settings/*` | `GET/PUT` | Yes | `403` |

---

## 3. Idempotency, Cancellations & Ledger Policy

- **Idempotency (`POST /api/sales`, `POST /api/purchases`):** Pass `Idempotency-Key` header (or `idempotencyKey` body field). Records are scoped to `{ user, scope, key }` with a **24-hour TTL**. Reusing the same key with the same payload replays the original response; reusing it with a different payload returns `422`.
- **Cancellations (`DELETE` or `POST /:id/cancel`):** Completed sales and purchases are never hard-deleted. They transition to `status: 'cancelled'`, restore/reverse stock inside a MongoDB transaction, and append reversal entries to `InventoryLog`.
- **Inventory Ledger (`GET /api/inventory/ledger`):** Strictly append-only. Supports `product`, `type`, `referenceType`, `referenceId`, `performedBy`, `datePreset`, `startDate`, `endDate`, `page`, `limit` (max 100).

---

## 4. Local MongoDB Replica Set Setup (Windows)

Multi-document ACID transactions require a replica set (MongoDB Atlas M0+ provides this automatically). For local Windows development:
```powershell
mkdir C:\data\rs0
mongod --replSet rs0 --port 27017 --dbpath C:\data\rs0
# In another terminal:
mongosh --eval "rs.initiate({_id:'rs0', members:[{_id:0, host:'127.0.0.1:27017'}]})"
```
Set `MONGODB_URI=mongodb://127.0.0.1:27017/inventiq?replicaSet=rs0` in `server/.env`.
