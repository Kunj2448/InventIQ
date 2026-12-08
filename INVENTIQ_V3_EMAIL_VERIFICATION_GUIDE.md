# InventIQ 3.0 — Email Verification & Brevo Integration Guide

## 1. Token Model (`EmailVerificationToken`)

- **Entropy:** 256-bit CSPRNG token (`crypto.randomBytes(32).toString('hex')`).
- **Storage:** Only SHA-256 `tokenHash` is persisted (`{ tokenHash: 1 }` unique index); plaintext tokens are never stored in MongoDB or logs.
- **Expiration & Single-Use:** `{ expiresAt: 1 }` TTL index for background cleanup + explicit `expiresAt: { $gt: now }` and `consumedAt: null` atomic `findOneAndUpdate` on `POST /api/auth/email/verify`.
- **GET-Safe:** Verification tokens are never consumed on `GET` requests (preventing email security link-scanner auto-consumption); the user clicks **Confirm & Verify Email** (`POST /api/auth/email/verify`).
- **Resend Cooldown:** 60-second per-account cooldown; resending invalidates all previous unconsumed tokens for that `userId`.

---

## 2. Brevo HTTPS API v3 & Test Adapter (`server/src/services/emailService.js`)

- **Transport:** `EMAIL_TRANSPORT=test` (default in `NODE_ENV=test` or local dev without Brevo key) records messages in an in-memory test outbox (`getTestEmailOutbox()`). `EMAIL_TRANSPORT=brevo` sends via `POST https://api.brevo.com/v3/smtp/email` with 5-second timeout and up to 2 bounded retries on HTTP `429`/`5xx`.
- **Origin Safety:** Verification URLs use validated `CLIENT_URL` / `ALLOWED_ORIGINS[0]`, never untrusted `Host` headers.
- **Failure Resilience:** Provider outages are logged without secrets and leave the account in a recoverable `EMAIL_VERIFICATION_REQUIRED` state so the user can resend later.
- **Production Setup Blocker:** Real email delivery requires configuring `BREVO_API_KEY` and verifying the sender domain (SPF/DKIM/DMARC) in Brevo before staging/production enablement.
