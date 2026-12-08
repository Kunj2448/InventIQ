# InventIQ 3.0 — Atomic Company Onboarding Guide

## 1. Onboarding Transaction Boundary (`POST /api/onboarding/company`)

Protected by `onboardingLimiter`, `requireAuthentication`, `requireActiveAccount`, `requireVerifiedEmail`, and `requireAccessState('COMPANY_ONBOARDING_REQUIRED', 'COMPANY_ADMIN_READY')` (the latter only for `Idempotency-Key` replay):

```mermaid
flowchart TD
    REQ["POST /api/onboarding/company + Idempotency-Key"] --> IDEM{"Existing IdempotencyRecord?"}
    IDEM -- "Same hash & completed" --> REPLAY["Return cached 201 response"]
    IDEM -- "Different hash" --> CONFLICT["409 IDEMPOTENCY_CONFLICT"]
    IDEM -- "New key" --> TX["runInTransaction(session)"]
    TX --> C["1. Company (CMP-<10 hex>)"]
    C --> M["2. Membership (company_admin, EMP-001, active)"]
    M --> S["3. Setting (company-scoped INR / Asia/Kolkata)"]
    S --> CNT["4. Counters (sale_invoice, purchase_order, employee_seq)"]
    CNT --> SES["5. Update Session (activeCompanyId, activeMembershipId)"]
    SES --> LOG["6. ActivityLog (COMPANY_CREATED)"]
```

- **Zero Fake Data:** New workspaces start with zero sample products, categories, suppliers, purchases, or sales.
- **Singleton Ownership Under Current Policy:** `Membership` partial unique index `{ userId: 1 }` (`status: 'active'`) guarantees concurrent onboarding transactions cannot create two active companies for the same owner.
- **Multi-Company Isolation:** Company A and Company B can register independently (even with identical `companyName`) and receive isolated `publicCompanyId`, `Setting`, `Counter`s, and `Membership`s.
- **Legacy Unscoped APIs:** `protect` in `authMiddleware.js` continues to fail closed (`403 MULTI_TENANT_LEGACY_BLOCKED`) whenever `> 1` company exists.
