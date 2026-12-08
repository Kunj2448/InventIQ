# InventIQ 3.0 — Company Admin Registration Architecture

## 1. Overview & Separation of Concerns

Public registration (`POST /api/auth/register/company-admin`) creates only a **global unverified `User` identity** (`platformRole: 'user'`, `accountType: 'company_admin'`, `emailVerifiedAt: null`) without creating a `Company`, `Membership`, or company permissions.

- **Mass-Assignment Prevention:** `companyAdminRegisterSchema` uses Zod `.strict()`, rejecting `platformRole`, `companyRole`, `companyId`, `permissions`, `membershipId`, `emailVerifiedAt`, `mfaVerified`, `accountStatus`, or `role`.
- **Password Policy:** `validateCompanyAdminPassword()` enforces 12–72 UTF-8 bytes, rejects single-character repetition, and rejects common compromised passwords.
- **Duplicate & Enumeration Protection:** Existing `super_admin`, `staff`, or `company_admin` emails return the same generic `201` non-enumerating response without disclosing account existence or converting existing accounts.

---

## 2. Registration & Onboarding Sequence

```mermaid
sequenceDiagram
    participant U as Business Owner
    participant UI as RegisterPage / VerifyEmailPage / OnboardingPage
    participant API as Express Auth & Onboarding API
    participant ES as emailService (Brevo / Test)
    participant DB as MongoDB Atlas / Local RS

    U->>UI: Submit /register/company form
    UI->>API: POST /api/auth/register/company-admin
    API->>DB: User.create(platformRole='user', accountType='company_admin', emailVerifiedAt=null)
    API->>DB: EmailVerificationToken.create(256-bit SHA-256 tokenHash)
    API->>ES: sendVerificationEmail(CLIENT_URL + token)
    API-->>UI: 201 Registration accepted
    U->>UI: Open /verify-email?token=... & click Confirm
    UI->>API: POST /api/auth/email/verify
    API->>DB: Atomic findOneAndUpdate(consumedAt=now) + set User.emailVerifiedAt
    U->>UI: Sign in -> COMPANY_ONBOARDING_REQUIRED -> /onboarding/company
    UI->>API: POST /api/onboarding/company (Idempotency-Key)
    API->>DB: runInTransaction(Company + Membership + Setting + Counters + ActivityLog)
    API-->>UI: 201 COMPANY_ADMIN_READY + workspace + permissions
```

---

## 3. Frontend Routes

- `/register`: Account type selector (`Company Admin` active; `Staff` marked `Coming in Phase 8`; zero `Super Admin` option).
- `/register/company`: Company Admin registration form with strength indicator, visibility toggle, and draft terms acceptance (`v3.0-draft`).
- `/verify-email`: Explicit confirmation button on `?token=`, masked email display, 60-second resend cooldown, Sign Out.
- `/onboarding/company`: 4-step wizard guarded by `COMPANY_ONBOARDING_REQUIRED`.
- `/workspace`: Protected Company Workspace placeholder (`COMPANY_ADMIN_READY`).
