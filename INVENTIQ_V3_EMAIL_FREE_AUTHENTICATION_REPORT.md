# InventIQ 3.0 — Email-Free Authentication & Account Recovery Report

## 1. Summary of Architectural Change

InventIQ 3.0 removes mandatory email verification and all external email provider dependencies (Brevo HTTPS API, `Test Outbox`, `EMAIL_TRANSPORT`, `BREVO_API_KEY`, `EMAIL_FROM_ADDRESS`, `EMAIL_FROM_NAME`) so the platform runs completely standalone with zero external email accounts, custom domains, or paid services.

## 2. Updated Authentication & Recovery Flows

- **Company Admin Registration** (`POST /api/auth/register/company-admin`):
  - Supports immediate user creation + optional inline atomic creation of `Company`, `OWN-0001` `Membership`, `Setting`, `Counter`s (`sale_invoice`, `purchase_order`, `employee`, `employee_seq`), and initial `CompanyInvite` Connection ID inside a single MongoDB transaction.
  - Generates 8 single-use **password recovery codes** (`80` bits of cryptographic randomness each, stored as salted SHA-256 hashes in `User.passwordRecoveryCodeHashes`) and displays them once with required user acknowledgement.
  - Users can sign in immediately without email verification.
- **Staff Registration** (`POST /api/auth/register/staff`):
  - Creates global Staff `User` without any company membership, returns 8 single-use recovery codes once, and allows immediate login to the Personal Staff Workspace (`/staff/connect`).
- **Password Recovery** (`POST /api/auth/recover-password`):
  - Replaces email-token `/api/auth/forgot-password` and `/api/auth/reset-password` (both now return `404`).
  - Atomically consumes a matching single-use recovery code (`$pull` on `passwordRecoveryCodeHashes`), updates the bcrypt password hash, revokes all active `Session`s, logs `PASSWORD_RECOVERED_WITH_CODE`, enforces lockout after 5 failed attempts, and **never** bypasses Super Admin MFA.
- **Profile Recovery Code Management**:
  - `GET /api/auth/recovery-codes/status`, `POST /api/auth/recovery-codes/acknowledge`, `POST /api/auth/recovery-codes/regenerate` (requires current password reauthentication; invalidates all prior codes).

## 3. Database & Migration Compatibility

- Historical `emailVerifiedAt` fields remain in `User` schema (`default: null`) for backward compatibility without fabricating verification timestamps.
- Migrated V2 users (`emailVerifiedAt: null`) can sign in immediately with their existing valid password hashes (`_id`, `employeeId`, `Membership`, and historical records preserved).
- Obsolete collections (`emailverificationtokens`, `passwordresettokens`) are no longer written to and can be safely archived/dropped post-cutover.

## 4. Residual Security Risks Without Email Verification

1. **Email Address Squatting**: Someone could register an arbitrary unowned email address (`owner@example.com`), preventing the real owner from registering with that email. Mitigated by `registrationLimiter` (10 req / 15 min) and unique normalized email index.
2. **Email Impersonation**: An email address is strictly a unique login identifier and **must never** be treated as proof of email ownership or used as an authorization factor.
3. **Automated Registration Abuse**: Mitigated by strict `registrationLimiter`, `authLimiter`, 12-character password policy, and Super Admin controls (`allowCompanyRegistration`, `allowStaffRegistration`).
4. **Irrecoverable Lockout**: If a user loses both their password and all 8 single-use recovery codes, automated recovery is unavailable (no insecure admin password-reset backdoors exist).

