# InventIQ 3.0 — Authentication & Role Architecture

## 1. Core Principles: Authentication vs. Authorization

InventIQ 3.0 strictly separates **Global Identity (`User`)**, **Session State (`Session`)**, **Company Membership (`Membership`)**, and **Company Workspace (`Company`)**:

- **Authentication** verifies *who* the caller is (`email`, `password` bcrypt hash, account lockout, active global account, revocable `Session`, `passwordChangedAt`, JWT signature/issuer/audience).
- **Authorization** resolves *what* the caller may access from live database state (`platformRole`, `emailVerifiedAt`, `Session.mfaVerified`, `Membership.status`, `Membership.companyRole`, `Membership.permissions`, and `Company.status`).
- `User.accountType` is onboarding intent only and never grants permissions. Frontend-supplied `role`, `companyId`, `membershipId`, or `permissions` are never trusted.

---

## 2. Login Sequence Diagram

```mermaid
sequenceDiagram
    participant C as Client (React SPA)
    participant AC as authController.js
    participant AS as authService.js
    participant DB as MongoDB (User/Session/Membership/Company)

    C->>AC: POST /api/auth/login { email, password }
    AC->>AS: authenticateCredentials()
    AS->>DB: Find normalized email (+password +lockUntil)
    AS->>AS: Constant-time bcrypt.compare + lockout check
    AS->>DB: Resolve Membership + Company + ConnectionRequest
    AS->>AS: resolveAccessState() -> 12 deterministic states
    AS->>DB: Session.create(tokenFamilyId, refreshTokenHash, activeCompanyId)
    AS->>AC: Sign 15m HS256 JWT (iss=inventiq, aud=inventiq-api, type=access, sid)
    AC-->>C: Set HttpOnly Cookies (inventiq_access, inventiq_refresh, inventiq_csrf) + Sanitized Auth Response
```

---

## 3. Session & Refresh Token Lifecycle

```mermaid
stateDiagram-v2
    [*] --> Active : "Login creates Session + tokenFamilyId"
    Active --> Rotated : "POST /api/auth/refresh (15s concurrent grace window)"
    Rotated --> Active : "New refreshTokenHash stored"
    Rotated --> Revoked : "Replay detected after grace -> revoke all user sessions"
    Active --> Revoked : "Logout / Logout-All / Password Change / Account Suspension"
    Active --> Expired : "expiresAt or maxExpiresAt reached (TTL purged)"
```

- **Access Token (`inventiq_access`):** `HttpOnly`, `SameSite=Lax`, `Path=/api`, `15m` lifetime, HS256 with `issuer: 'inventiq'`, `audience: 'inventiq-api'`, `type: 'access'`, `sid`.
- **Refresh Token (`inventiq_refresh`):** `HttpOnly`, `SameSite=Strict`, `Path=/api/auth`, 48-byte CSPRNG opaque token; only SHA-256 `refreshTokenHash` is stored in MongoDB.
- **CSRF Cookie (`inventiq_csrf`):** `SameSite=Lax`, `Path=/`, double-submit validated on cookie-authenticated mutations.

---

## 4. Account Access State Machine (`accessStates.js`)

```mermaid
stateDiagram-v2
    [*] --> ACCOUNT_DISABLED : "!isActive or accountStatus=suspended"
    [*] --> MFA_ENROLLMENT_REQUIRED : "super_admin & !mfaEnabled"
    [*] --> MFA_VERIFICATION_REQUIRED : "super_admin & !session.mfaVerified"
    MFA_VERIFICATION_REQUIRED --> PLATFORM_READY : "TOTP verified (Phase 6)"
    [*] --> EMAIL_VERIFICATION_REQUIRED : "user & !emailVerifiedAt"
    EMAIL_VERIFICATION_REQUIRED --> COMPANY_ONBOARDING_REQUIRED : "verified & accountType=company_admin"
    EMAIL_VERIFICATION_REQUIRED --> COMPANY_CONNECTION_REQUIRED : "verified & accountType=staff"
    COMPANY_CONNECTION_REQUIRED --> CONNECTION_PENDING : "pending ConnectionRequest"
    CONNECTION_PENDING --> STAFF_READY : "Admin approves Membership"
    COMPANY_ONBOARDING_REQUIRED --> COMPANY_ADMIN_READY : "Company + admin Membership active"
    COMPANY_ADMIN_READY --> COMPANY_SUSPENDED : "Company suspended/archived"
    STAFF_READY --> MEMBERSHIP_SUSPENDED : "Membership suspended"
    STAFF_READY --> COMPANY_SUSPENDED : "Company suspended/archived"
```

---

## 5. Legacy Account & Email Verification Policy

- Migrated InventIQ 2.0 users retain their `ObjectId`, `bcrypt` password hash, and `Membership`, with `emailVerifiedAt: null`.
- In multi-tenant runtime, unverified users resolve to `EMAIL_VERIFICATION_REQUIRED` and cannot access business endpoints.
- Legacy placeholder/inaccessible emails will use a controlled account-recovery + verification token flow (single-use CSPRNG SHA-256 digest tokens, rate-limited resend, generic responses) in Phases 7–8.
- **In-Memory Rate Limiter Limitation:** `express-rate-limit` uses in-memory stores per Node process; multi-instance horizontal scaling will require a shared Redis store.
