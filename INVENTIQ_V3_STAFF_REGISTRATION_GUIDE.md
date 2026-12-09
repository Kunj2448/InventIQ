# InventIQ 3.0 — Staff Registration & Onboarding Guide

## 1. Architecture Overview

Staff registration establishes a **global user identity** (`platformRole: 'user'`, `accountType: 'staff'`) completely independent of any company workspace. No `Company`, `Membership`, `Setting`, `Counter`, `ConnectionRequest`, or `employeeId` is created or assigned during registration.

```mermaid
sequenceDiagram
    participant U as Staff User (/register/staff)
    participant API as POST /api/auth/register/staff
    participant Reg as registrationService.js
    participant DB as MongoDB (User + EmailVerificationToken)
    participant Email as emailService.js (Brevo / test adapter)

    U->>API: Full name, email, phone?, password, confirmPassword, termsAccepted
    API->>Reg: registerPublicAccount({ accountType: 'staff' })
    Reg->>DB: Check normalized email uniqueness & create unverified User
    Reg->>DB: Store SHA-256 hash of 256-bit verification token
    Reg->>Email: Send Staff-tailored verification link (validated CLIENT_URL)
    API-->>U: 201 Generic/sanitized response (emailVerificationRequired: true)
    U->>API: POST /api/auth/email/verify { token }
    API->>DB: Atomic single-use token consumption + set emailVerifiedAt
    U->>API: POST /api/auth/login
    API-->>U: 200 accessState = COMPANY_CONNECTION_REQUIRED, workspace = null
```

## 2. Shared Registration Pipeline (`registrationService.js`)

Both `POST /api/auth/register/company-admin` and `POST /api/auth/register/staff` delegate to `registerPublicAccount()` in [registrationService.js](file:///c:/Users/Kunj%20Vaghani/OneDrive/Desktop/InventIQ/server/src/services/registrationService.js):
- Strict Zod `.strict()` schema validation rejects mass-assignment fields (`platformRole`, `companyRole`, `companyId`, `membershipId`, `permissions`, `employeeId`, `emailVerifiedAt`, `accountStatus`, `mfaVerified`).
- Enforces `validateCompanyAdminPassword` (12–72 UTF-8 bytes + compromised password denylist) consistently on frontend and backend.
- Returns generic non-enumerating `201` responses for duplicate emails, existing Company Admins, or the platform Super Admin without converting account types or disclosing existence.
- Uses `EmailVerificationToken` (256-bit CSPRNG, SHA-256 digest only, TTL index, 60s resend cooldown, atomic `findOneAndUpdate`).

## 3. Account Type Conversion Policy (Future)

Submitting `/register/company-admin` with an existing Staff email (or vice versa) **never** converts or escalates the existing account. Any future account-type change must require authenticated explicit migration with re-verification and audit logging.

## 4. Email Delivery & Environment Guards

- Automated tests use `EMAIL_TRANSPORT=test` (`getTestEmailOutbox()`), keeping real users untouched.
- `EMAIL_TRANSPORT=test` is explicitly **forbidden** in `staging` and `production` in both [env.js](file:///c:/Users/Kunj%20Vaghani/OneDrive/Desktop/InventIQ/server/src/config/env.js) and [emailService.js](file:///c:/Users/Kunj%20Vaghani/OneDrive/Desktop/InventIQ/server/src/services/emailService.js).
- Live Brevo delivery requires `BREVO_API_KEY` and a verified `EMAIL_FROM_ADDRESS`.
