# InventIQ 3.0 — MFA & Encryption Architecture

## 1. TOTP & Local QR Architecture

- **Library:** `otpauth` (RFC 6238/4226 TOTP, SHA-1, 6 digits, 30-second period, `window: 1` clock-skew tolerance) + `qrcode` (local PNG DataURL generation, zero third-party QR endpoints, zero SMS).
- **Replay Prevention:** `User.mfaLastAcceptedStep` stores the highest accepted 30-second step; `verifyTotpCode` and atomic `findOneAndUpdate({ $or: [{ mfaLastAcceptedStep: null }, { mfaLastAcceptedStep: { $lt: acceptedStep } }] })` reject same-step replay across concurrent requests.

---

## 2. Enrollment & Verification Sequence

```mermaid
sequenceDiagram
    participant O as Platform Owner
    participant AC as authController / mfaController
    participant DB as MongoDB (User & Session)

    O->>AC: POST /api/auth/login { email, password }
    AC->>DB: Create restricted_mfa Session (mfaVerified=false)
    AC-->>O: MFA_ENROLLMENT_REQUIRED (or MFA_VERIFICATION_REQUIRED)
    O->>AC: POST /api/auth/mfa/setup
    AC->>DB: Store AES-256-GCM mfaPendingSecretEncrypted + TTL
    AC-->>O: { qrDataUrl, manualEntryKey, expiresAt } (Cache-Control: no-store)
    O->>AC: POST /api/auth/mfa/setup/confirm { code }
    AC->>DB: Atomically enable MFA + store 10 SHA-256 recovery code hashes
    AC->>DB: Upgrade Session (mfaVerified=true, authenticationLevel=mfa_verified) + rotate tokens
    AC-->>O: PLATFORM_READY + one-time recoveryCodes[]
```

---

## 3. Authenticated Encryption at Rest (`server/src/utils/mfaCrypto.js`)

- **Cipher:** `aes-256-gcm` with 12-byte random IV (`crypto.randomBytes(12)`) and 16-byte GCM auth tag.
- **Stored Payload:** JSON `{ v: 1, iv, tag, ct }` in `User.mfaSecretEncrypted` (`select: false`, stripped in `toJSON()`).
- **Key Management:** `MFA_ENCRYPTION_KEY` is supplied solely via environment variables, never stored in MongoDB or Git, and verified independent from `JWT_SECRET`. Key rotation can increment `v` (`CURRENT_KEY_VERSION`) and re-encrypt `mfaSecretEncrypted`.

---

## 4. Recovery Codes & Session Binding

- **Generation:** 10 CSPRNG Base32 codes (`XXXX-XXXX-XX`), stored only as SHA-256 digests (`User.mfaRecoveryCodeHashes`, `select: false`).
- **Single-Use Atomic Consumption:** `POST /api/auth/mfa/recovery` verifies password + restricted session and consumes the code via `findOneAndUpdate({ mfaRecoveryCodeHashes: codeHash }, { $pull: { mfaRecoveryCodeHashes: codeHash } })`.
- **Session Binding:** `mfaVerified` belongs strictly to the `Session` document; `POST /api/auth/refresh` never upgrades `mfaVerified`.
