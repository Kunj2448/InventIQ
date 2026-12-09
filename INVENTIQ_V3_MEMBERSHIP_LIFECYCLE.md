# InventIQ 3.0 — Membership Lifecycle & Concurrency

## 1. State Machine

```mermaid
stateDiagram-v2
    [*] --> active : Connection request approved (EMP-XXXX assigned)
    active --> suspended : Company Admin suspends (reason required)
    suspended --> active : Company Admin reactivates (eligibility verified)
    active --> revoked : Admin removes or Staff leaves voluntarily
    suspended --> revoked : Admin removes suspended membership
    revoked --> active : Rejoin ONLY via new ConnectionRequest + Admin approval
```

## 2. Allowed & Blocked Transitions
- **Allowed:** `active -> suspended`, `suspended -> active`, `active -> revoked`, `suspended -> revoked`, `revoked -> active` (only via new approved `ConnectionRequest`).
- **Blocked:** Direct reactivation of `revoked` (`409 INVALID_MEMBERSHIP_TRANSITION`), suspending/removing/demoting `company.ownerUserId` or final `company_admin` (`403 OWNER_PROTECTED` / `FINAL_ADMIN_PROTECTED`), and owner voluntary departure (`403 OWNER_CANNOT_LEAVE`).

## 3. Rejoining Behavior
Because `{ companyId, userId }` is unique on `Membership`, rejoining the same company after removal/departure updates the preserved `Membership` row inside the approval transaction, **preserves the original `employeeId`**, resets permissions to `DEFAULT_STAFF_PERMISSIONS`, clears suspension/removal metadata, and appends a `membership_rejoined` event to `MembershipHistory`.

## 4. Concurrency Guarantees
All lifecycle mutations execute inside `runInTransaction` with atomic status preconditions (`{ _id: membershipId, status: 'active' }` or `{ _id: membershipId, status: 'suspended' }`), preventing concurrent suspend/reactivate, remove/leave, or permission-update/suspend races from producing inconsistent state.
