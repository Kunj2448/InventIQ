# InventIQ 3.0 — Phase 10 Connection Request Architecture

## 1. Overview

InventIQ 3.0 separates **Company Connection ID verification** (Phase 9) from **Company Membership creation** (Phase 10). Knowing a valid Connection ID allows an independently verified, unconnected Staff account to inspect minimal company identity metadata and submit a formal connection request. Company access is granted only after an active Company Admin explicitly approves the request inside an atomic MongoDB replica-set transaction.

---

## 2. Request State Machine

```mermaid
stateDiagram-v2
    [*] --> pending : Staff submits verified Connection ID request
    pending --> approved : Company Admin approves (atomic tx -> Membership + EMP-XXXX)
    pending --> rejected : Company Admin rejects (optional safe reason)
    pending --> cancelled : Staff cancels own pending request
    pending --> expired : Company Admin rotates/revokes invite or expiresAt passes
    approved --> [*]
    rejected --> [*]
    cancelled --> [*]
    expired --> [*]
```

- **Allowed Transitions:**
  - `pending -> approved`
  - `pending -> rejected`
  - `pending -> cancelled`
  - `pending -> expired`
- **Terminal Invariants:** `approved`, `rejected`, `cancelled`, and `expired` are strictly terminal. Re-applying creates a new `ConnectionRequest` document rather than mutating a historical request back to `pending`.

---

## 3. End-to-End Request & Approval Sequence

```mermaid
sequenceDiagram
    autonumber
    participant Staff as Verified Unconnected Staff
    participant API as Express API (/api/connections & /api/company)
    participant DB as MongoDB Replica Set
    participant Admin as Company Admin

    Staff->>API: POST /api/connections/lookup (connectionCode)
    API->>DB: Hash & verify active CompanyInvite + active Company
    DB-->>API: Minimal preview (companyName, category, city/state)
    API-->>Staff: 200 Preview (Staff remains unconnected)

    Staff->>API: POST /api/connections/requests (Idempotency-Key, connectionCode, optional message)
    API->>DB: Verify emailVerified, accountType=staff, no active membership, no active pending request
    API->>DB: Revalidate CompanyInvite (active, version, not expired) & Company (active)
    API->>DB: Tx: Insert ConnectionRequest (pending, inviteId, inviteVersion) + Notification + ActivityLog
    API-->>Staff: 201 Pending Request (accessState: CONNECTION_PENDING)

    Admin->>API: GET /api/company/connection-requests?status=pending
    API->>DB: Scoped query { companyId: authContext.companyId }
    API-->>Admin: Paginated requests + status counts

    Admin->>API: POST /api/company/connection-requests/:requestId/approve (Idempotency-Key)
    API->>DB: Tx: Transition pending -> approved (atomic guard)
    API->>DB: Tx: Allocate EMP-XXXX via Counter + Create/Reactivate Membership (staff, DEFAULT_STAFF_PERMISSIONS)
    API->>DB: Tx: Create deduplicated Notification for Staff + ActivityLog
    API-->>Admin: 200 Approved + Membership (EMP-XXXX)

    Staff->>API: GET /api/auth/me (Refresh Status)
    API->>DB: resolveAuthContext -> active Membership + active Company
    API-->>Staff: accessState: STAFF_READY -> /staff/workspace
```

---

## 4. Database Schema & Invariants

### `ConnectionRequest` (`server/src/models/ConnectionRequest.js`)
- **Fields:** `companyId`, `requesterUserId`, `inviteId`, `inviteVersion`, `message` (max 300 chars), `status`, `requestedAt`, `reviewedAt`, `reviewedBy`, `rejectionReason` (max 300 chars), `cancelledAt`, `expiresAt`, `membershipId`.
- **No Plaintext Codes:** Raw Company Connection IDs are never stored in `ConnectionRequest`.
- **Single Pending Request Policy:** Enforced at the database level via partial unique index `uniq_pending_request_per_user` on `{ requesterUserId: 1 }` with `partialFilterExpression: { status: 'pending' }` alongside transactional checks.
- **Expiration:** Requests track `expiresAt` (default 14 days). Rotating or revoking a `CompanyInvite` immediately transitions all `pending` requests for `{ companyId, inviteId }` to `expired`. `resolveAuthContext` also filters `expiresAt: { $gt: new Date() }` when checking for active pending state.

### `Membership` & `Counter` (`server/src/models/Membership.js`, `server/src/models/Counter.js`)
- **Sequential Employee IDs:** Allocated atomically inside the approval transaction using `Counter.findOneAndUpdate` scoped to `{ companyId, key: 'employee_seq' }` (`EMP-0001`, `EMP-0002`, ...).
- **Least-Privilege Defaults:** Approved Staff memberships receive `DEFAULT_STAFF_PERMISSIONS` (`products:read`, `categories:read`, `sales:create`, `sales:read`, `notifications:read`, `dashboard:view`).
- **One Active Membership Policy:** Enforced by `uniq_active_membership_per_staff` (`userId` unique where `status: 'active'` and `companyRole: 'staff'`).
- **Rejoining:** If a Staff member has a historical `revoked` or `suspended` membership with the same company, re-approval safely reactivates that record inside the transaction rather than creating duplicate `{ companyId, userId }` documents.

### `Notification` (`server/src/models/Notification.js`)
- **Deduplication:** `dedupKey` with partial unique index (`{ dedupKey: { $type: 'string' } }`) prevents duplicate notifications on idempotent retries or concurrent requests.
- **Scoping:** Staff notifications target `userId` (and `companyId` when attached); Company Admin notifications target `{ companyId, recipientRole: 'company_admin' }`.

---

## 5. API Endpoints

| Method | Path | Actor | Access States Allowed | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/connections/requests` | Staff | `COMPANY_CONNECTION_REQUIRED`, `CONNECTION_PENDING` | Submit connection request (idempotent via `Idempotency-Key`, re-validates code) |
| `GET` | `/api/connections/requests/mine` | Staff | `COMPANY_CONNECTION_REQUIRED`, `CONNECTION_PENDING`, `STAFF_READY` | List requester's own connection requests |
| `GET` | `/api/connections/requests/:requestId` | Staff | `COMPANY_CONNECTION_REQUIRED`, `CONNECTION_PENDING`, `STAFF_READY` | Get single own request |
| `POST` | `/api/connections/requests/:requestId/cancel` | Staff | `COMPANY_CONNECTION_REQUIRED`, `CONNECTION_PENDING` | Cancel own `pending` request |
| `GET` | `/api/company/connection-requests` | Company Admin | `COMPANY_ADMIN_READY` | List company requests (`status`, `search`, `page`, `limit`) |
| `GET` | `/api/company/connection-requests/:requestId` | Company Admin | `COMPANY_ADMIN_READY` | Inspect safe Staff request details |
| `POST` | `/api/company/connection-requests/:requestId/approve` | Company Admin | `COMPANY_ADMIN_READY` | Atomically approve request & provision Staff membership |
| `POST` | `/api/company/connection-requests/:requestId/reject` | Company Admin | `COMPANY_ADMIN_READY` | Reject `pending` request with optional safe reason |

---

## 6. Concurrency, Idempotency & Security Controls

1. **Client Input Untrusted:** `companyId`, `requesterUserId`, `companyRole`, and `permissions` are always derived server-side from `req.authContext` and the verified `CompanyInvite`.
2. **Invite Rotation Race Condition:** Approval re-verifies the `CompanyInvite` status inside the transaction and ensures expired requests cannot be approved.
3. **Double Approval & Concurrent Tab Prevention:** `ConnectionRequest.findOneAndUpdate({ _id, companyId, status: 'pending', expiresAt: { $gt: new Date() } }, ...)` guarantees only one concurrent approval or cancellation can transition a `pending` request.
4. **Idempotency Replay:** `CONNECTION_PENDING` is permitted on `POST /api/connections/requests` so legitimate retries with the same `Idempotency-Key` replay cleanly (`201`), while new requests with different keys or payloads fail closed (`409 PENDING_REQUEST_EXISTS`).
5. **Cross-Company Isolation:** All Company Admin queries filter strictly by `req.authContext.companyId`. Accessing another company's `requestId` returns `404` without leaking existence.
6. **Sanitized Data Exposure:** Password hashes, MFA secrets, recovery codes, refresh token digests, and raw Connection IDs are never serialized in responses or logs.
