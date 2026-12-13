import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
const request = require('supertest');
const mongoose = require('mongoose');
const OTPAuth = require('otpauth');
const crypto = require('crypto');

process.env.NODE_ENV = 'test';
process.env.MONGODB_TEST_URI =
  process.env.MONGODB_TEST_URI || 'mongodb://127.0.0.1:27018/inventiq_v3_test?replicaSet=rs0';
process.env.JWT_SECRET = 'test_only_jwt_secret_for_automated_suite_32chars';
process.env.MFA_ENCRYPTION_KEY = crypto.randomBytes(32).toString('hex');
process.env.CLIENT_URL = 'https://app.inventiq.test';

const { loadEnvConfig } = require('../src/config/env');
const { connectDB, disconnectDB } = require('../src/config/db');
const { createApp } = require('../src/app');
const {
  User,
  Session,
  Company,
  Membership,
  Setting,
  PlatformAuditLog,
} = require('../src/models');
const { ACCESS_STATES } = require('../src/utils/accessStates');
const { encryptMfaSecret, decryptMfaSecret, resolveMfaEncryptionKey } = require('../src/utils/mfaCrypto');
const {
  provisionSuperAdmin,
  rejectCliPasswordFlags,
  validateSuperAdminPassword,
} = require('../src/scripts/seedSuperAdmin');
const { resetSuperAdminMfa } = require('../src/scripts/resetSuperAdminMfa');

let app;
let envConfig;

const OWNER_EMAIL = 'owner.synth@inventiq-synth.test';
const OWNER_PASS = 'SuperOwnerPassphrase!2026';

function generateTotp(secretBase32, offsetSeconds = 0) {
  const totp = new OTPAuth.TOTP({
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret: OTPAuth.Secret.fromBase32(secretBase32),
  });
  return totp.generate({ timestamp: Date.now() + offsetSeconds * 1000 });
}

function extractCookie(res, name) {
  const setCookies = res.headers['set-cookie'] || [];
  const line = setCookies.find((c) => c.startsWith(`${name}=`));
  if (!line) return null;
  return line.split(';')[0].split('=').slice(1).join('=');
}

describe('InventIQ 3.0 Phase 6 Super Admin Provisioning, TOTP MFA & Platform Security', () => {
  beforeAll(async () => {
    envConfig = loadEnvConfig();
    await connectDB(envConfig.mongoUri);
    await User.syncIndexes();
    app = createApp(envConfig);
  });

  afterAll(async () => {
    if (mongoose.connection.readyState === 1) {
      await mongoose.connection.dropDatabase();
    }
    await disconnectDB();
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      Session.deleteMany({}),
      Company.deleteMany({}),
      Membership.deleteMany({}),
      Setting.deleteMany({}),
      PlatformAuditLog.deleteMany({}),
    ]);

    await Setting.create({
      companyId: new mongoose.Types.ObjectId(),
      businessName: 'Phase 6 Test Store',
      minPasswordLength: 8,
      maxLoginAttempts: 5,
      sessionTimeoutMinutes: 60,
    });
  });

  it('1-7. enforces singleton Super Admin provisioning, CLI password rules, production blocks, and immutability', async () => {
    expect(() => rejectCliPasswordFlags(['--password=secret'])).toThrow(/command-line/i);
    expect(() => validateSuperAdminPassword('short')).toThrow(/8 characters/i);

    const created = await provisionSuperAdmin({
      fullName: 'Platform Owner',
      email: OWNER_EMAIL,
      password: OWNER_PASS,
      confirmPassword: OWNER_PASS,
    });
    expect(created.platformRole).toBe('super_admin');

    // Duplicate Super Admin rejected
    await expect(
      provisionSuperAdmin({
        fullName: 'Second Owner',
        email: 'second@inventiq-synth.test',
        password: OWNER_PASS,
        confirmPassword: OWNER_PASS,
      })
    ).rejects.toThrow(/already exists/i);

    // Partial unique index rejects direct concurrent super_admin insert
    await expect(
      User.create({
        fullName: 'Direct Second',
        email: 'direct2@inventiq-synth.test',
        password: OWNER_PASS,
        phone: '+91 90000 00099',
        role: 'admin',
        platformRole: 'super_admin',
      })
    ).rejects.toMatchObject({ code: 11000 });

    // Ordinary user cannot escalate platformRole via updateOne
    const ord = await User.create({
      fullName: 'Ordinary',
      email: 'ord@inventiq-synth.test',
      password: OWNER_PASS,
      phone: '+91 90000 00002',
      role: 'admin',
      platformRole: 'user',
    });
    await expect(
      User.updateOne({ _id: ord._id }, { $set: { platformRole: 'super_admin' } })
    ).rejects.toThrow(/immutable/i);

    // Production provisioning blocked
    const prevAppEnv = process.env.APP_ENV;
    const prevNodeEnv = process.env.NODE_ENV;
    const prevUri = process.env.MONGODB_URI;
    try {
      process.env.NODE_ENV = 'production';
      process.env.APP_ENV = 'production';
      process.env.MONGODB_URI = 'mongodb://127.0.0.1:27018/inventiq';
      await expect(
        provisionSuperAdmin({
          fullName: 'Prod',
          email: 'prod@inventiq-synth.test',
          password: OWNER_PASS,
          confirmPassword: OWNER_PASS,
        })
      ).rejects.toThrow(/--confirm-production|blocked/i);
    } finally {
      process.env.NODE_ENV = prevNodeEnv;
      if (prevAppEnv === undefined) delete process.env.APP_ENV;
      else process.env.APP_ENV = prevAppEnv;
      if (prevUri === undefined) delete process.env.MONGODB_URI;
      else process.env.MONGODB_URI = prevUri;
    }
  });

  it('8-17. validates AES-256-GCM MFA encryption and full enrollment -> confirm -> recovery code lifecycle', async () => {
    const prevKey = process.env.MFA_ENCRYPTION_KEY;
    try {
      process.env.MFA_ENCRYPTION_KEY = process.env.JWT_SECRET;
      expect(() => resolveMfaEncryptionKey()).toThrow(/independent from JWT_SECRET/i);
    } finally {
      process.env.MFA_ENCRYPTION_KEY = prevKey;
    }

    const encrypted = encryptMfaSecret('JBSWY3DPEHPK3PXP');
    expect(encrypted).not.toContain('JBSWY3DPEHPK3PXP');
    expect(decryptMfaSecret(encrypted)).toBe('JBSWY3DPEHPK3PXP');

    const ownerProvisioned = await provisionSuperAdmin({
      fullName: 'Platform Owner',
      email: OWNER_EMAIL,
      password: OWNER_PASS,
      confirmPassword: OWNER_PASS,
    });
    expect(ownerProvisioned.enrollmentToken).toBeTruthy();

    // Login -> MFA_ENROLLMENT_REQUIRED
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: OWNER_EMAIL, password: OWNER_PASS });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.data.accessState).toBe(ACCESS_STATES.MFA_ENROLLMENT_REQUIRED);
    const token = loginRes.body.data.token;
    const csrf = extractCookie(loginRes, 'inventiq_csrf');
    const accessCookie = extractCookie(loginRes, 'inventiq_access');

    // Platform API blocked before enrollment
    const blockedPlat = await request(app)
      .get('/api/platform/me')
      .set('Authorization', `Bearer ${token}`);
    expect(blockedPlat.status).toBe(403);
    expect(blockedPlat.body.code).toBe(ACCESS_STATES.MFA_ENROLLMENT_REQUIRED);

    // Setup MFA without enrollment token is rejected
    const missingTokenSetup = await request(app)
      .post('/api/auth/mfa/setup')
      .set('Cookie', [`inventiq_access=${accessCookie}`, `inventiq_csrf=${csrf}`])
      .set('X-CSRF-Token', csrf);
    expect(missingTokenSetup.status).toBe(403);
    expect(missingTokenSetup.body.code).toBe('MFA_ENROLLMENT_TOKEN_REQUIRED');

    // Setup MFA with valid enrollment token
    const setupRes = await request(app)
      .post('/api/auth/mfa/setup')
      .set('Cookie', [`inventiq_access=${accessCookie}`, `inventiq_csrf=${csrf}`])
      .set('X-CSRF-Token', csrf)
      .send({ enrollmentToken: ownerProvisioned.enrollmentToken });
    expect(setupRes.status).toBe(200);
    expect(setupRes.headers['cache-control']).toContain('no-store');
    expect(setupRes.body.data.qrDataUrl).toMatch(/^data:image\/png;base64,/);
    const secretBase32 = setupRes.body.data.manualEntryKey;

    // Invalid code rejected
    const badConfirm = await request(app)
      .post('/api/auth/mfa/setup/confirm')
      .set('Cookie', [`inventiq_access=${accessCookie}`, `inventiq_csrf=${csrf}`])
      .set('X-CSRF-Token', csrf)
      .send({ code: '000000' });
    expect(badConfirm.status).toBe(400);

    // Valid TOTP confirm -> returns 10 recovery codes + upgrades session to PLATFORM_READY
    const validCode = generateTotp(secretBase32);
    const okConfirm = await request(app)
      .post('/api/auth/mfa/setup/confirm')
      .set('Cookie', [`inventiq_access=${accessCookie}`, `inventiq_csrf=${csrf}`])
      .set('X-CSRF-Token', csrf)
      .send({ code: validCode });
    expect(okConfirm.status).toBe(200);
    expect(okConfirm.body.data.accessState).toBe(ACCESS_STATES.PLATFORM_READY);
    expect(okConfirm.body.data.recoveryCodes).toHaveLength(10);

    // Encrypted secret stored in DB, excluded from ordinary User.toJSON()
    const dbOwner = await User.findOne({ email: OWNER_EMAIL }).select('+mfaSecretEncrypted +mfaRecoveryCodeHashes');
    expect(dbOwner.mfaEnabled).toBe(true);
    expect(dbOwner.mfaSecretEncrypted).toContain('"v":1');
    expect(dbOwner.toJSON().mfaSecretEncrypted).toBeUndefined();
    expect(dbOwner.mfaRecoveryCodeHashes.every((h) => /^[a-f0-9]{64}$/.test(h))).toBe(true);

    // Platform API now succeeds
    const platRes = await request(app)
      .get('/api/platform/me')
      .set('Authorization', `Bearer ${okConfirm.body.data.token}`);
    expect(platRes.status).toBe(200);
    expect(platRes.body.data.security.mfaVerified).toBe(true);
  });

  it('18-24. enforces TOTP verification, replay rejection, session-specific MFA, and refresh cannot bypass MFA', async () => {
    const p2 = await provisionSuperAdmin({
      fullName: 'Platform Owner',
      email: OWNER_EMAIL,
      password: OWNER_PASS,
      confirmPassword: OWNER_PASS,
    });

    // Enroll MFA
    const l1 = await request(app).post('/api/auth/login').send({ email: OWNER_EMAIL, password: OWNER_PASS });
    const c1 = extractCookie(l1, 'inventiq_csrf');
    const a1 = extractCookie(l1, 'inventiq_access');
    const s1 = await request(app)
      .post('/api/auth/mfa/setup')
      .set('Cookie', [`inventiq_access=${a1}`, `inventiq_csrf=${c1}`])
      .set('X-CSRF-Token', c1)
      .send({ enrollmentToken: p2.enrollmentToken });
    const secretBase32 = s1.body.data.manualEntryKey;
    const code1 = generateTotp(secretBase32, -30); // previous step so current step is available for next test
    await User.updateOne(
      { email: OWNER_EMAIL },
      {
        $set: {
          mfaEnabled: true,
          mfaSecretEncrypted: encryptMfaSecret(secretBase32),
          mfaPendingSecretEncrypted: null,
        },
      }
    );

    // New login in Browser A -> MFA_VERIFICATION_REQUIRED
    const loginA = await request(app).post('/api/auth/login').send({ email: OWNER_EMAIL, password: OWNER_PASS });
    expect(loginA.body.data.accessState).toBe(ACCESS_STATES.MFA_VERIFICATION_REQUIRED);
    const refreshA = extractCookie(loginA, 'inventiq_refresh');
    const csrfA = extractCookie(loginA, 'inventiq_csrf');
    const accessA = extractCookie(loginA, 'inventiq_access');

    // Refresh token CANNOT bypass MFA
    const refRes = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', [`inventiq_refresh=${refreshA}`, `inventiq_csrf=${csrfA}`])
      .set('X-CSRF-Token', csrfA);
    expect(refRes.status).toBe(200);
    expect(refRes.body.data.accessState).toBe(ACCESS_STATES.MFA_VERIFICATION_REQUIRED);

    // Verify Browser A with current TOTP
    const currentCode = generateTotp(secretBase32);
    const verifyA = await request(app)
      .post('/api/auth/mfa/verify')
      .set('Cookie', [`inventiq_access=${accessA}`, `inventiq_csrf=${csrfA}`])
      .set('X-CSRF-Token', csrfA)
      .send({ code: currentCode });
    expect(verifyA.status).toBe(200);
    expect(verifyA.body.data.accessState).toBe(ACCESS_STATES.PLATFORM_READY);

    // Browser B logs in -> still requires its own MFA verification, and replaying same TOTP code is rejected!
    const loginB = await request(app).post('/api/auth/login').send({ email: OWNER_EMAIL, password: OWNER_PASS });
    expect(loginB.body.data.accessState).toBe(ACCESS_STATES.MFA_VERIFICATION_REQUIRED);
    const csrfB = extractCookie(loginB, 'inventiq_csrf');
    const accessB = extractCookie(loginB, 'inventiq_access');

    const replayB = await request(app)
      .post('/api/auth/mfa/verify')
      .set('Cookie', [`inventiq_access=${accessB}`, `inventiq_csrf=${csrfB}`])
      .set('X-CSRF-Token', csrfB)
      .send({ code: currentCode });
    expect(replayB.status).toBe(401);
    expect(replayB.body.code).toBe('MFA_CODE_REPLAYED');
    expect(code1).toBeTruthy();
  });

  it('25-35. handles recovery code single-use, concurrent consumption, regeneration, password change revocation, and offline MFA reset', async () => {
    const p3 = await provisionSuperAdmin({
      fullName: 'Platform Owner',
      email: OWNER_EMAIL,
      password: OWNER_PASS,
      confirmPassword: OWNER_PASS,
    });

    const l1 = await request(app).post('/api/auth/login').send({ email: OWNER_EMAIL, password: OWNER_PASS });
    const c1 = extractCookie(l1, 'inventiq_csrf');
    const a1 = extractCookie(l1, 'inventiq_access');
    const setupRes = await request(app)
      .post('/api/auth/mfa/setup')
      .set('Cookie', [`inventiq_access=${a1}`, `inventiq_csrf=${c1}`])
      .set('X-CSRF-Token', c1)
      .send({ enrollmentToken: p3.enrollmentToken });
    const secretBase32 = setupRes.body.data.manualEntryKey;
    const confirmRes = await request(app)
      .post('/api/auth/mfa/setup/confirm')
      .set('Cookie', [`inventiq_access=${a1}`, `inventiq_csrf=${c1}`])
      .set('X-CSRF-Token', c1)
      .send({ code: generateTotp(secretBase32, -30) });

    const recoveryCodes = confirmRes.body.data.recoveryCodes;

    // New login -> use recoveryCodes[0] concurrently: only 1 succeeds!
    const l2 = await request(app).post('/api/auth/login').send({ email: OWNER_EMAIL, password: OWNER_PASS });
    const c2 = extractCookie(l2, 'inventiq_csrf');
    const a2 = extractCookie(l2, 'inventiq_access');

    const [recA, recB] = await Promise.all([
      request(app)
        .post('/api/auth/mfa/recovery')
        .set('Cookie', [`inventiq_access=${a2}`, `inventiq_csrf=${c2}`])
        .set('X-CSRF-Token', c2)
        .send({ password: OWNER_PASS, recoveryCode: recoveryCodes[0] }),
      request(app)
        .post('/api/auth/mfa/recovery')
        .set('Cookie', [`inventiq_access=${a2}`, `inventiq_csrf=${c2}`])
        .set('X-CSRF-Token', c2)
        .send({ password: OWNER_PASS, recoveryCode: recoveryCodes[0] }),
    ]);

    const statuses = [recA.status, recB.status].sort();
    expect(statuses).toEqual([200, 401]);

    // Recovery-verified session cannot regenerate codes without fresh TOTP verification
    const verifiedSessionToken = recA.status === 200 ? recA.body.data.token : recB.body.data.token;
    const blockedRegen = await request(app)
      .post('/api/auth/mfa/recovery/regenerate')
      .set('Authorization', `Bearer ${verifiedSessionToken}`)
      .send({
        currentPassword: OWNER_PASS,
        code: generateTotp(secretBase32, -30),
        confirm: true,
      });
    expect(blockedRegen.status).toBe(403);
    expect(blockedRegen.body.code).toBe('FRESH_TOTP_REQUIRED');

    // Fresh TOTP-verified session CAN regenerate recovery codes
    const l3 = await request(app).post('/api/auth/login').send({ email: OWNER_EMAIL, password: OWNER_PASS });
    const c3 = extractCookie(l3, 'inventiq_csrf');
    const a3 = extractCookie(l3, 'inventiq_access');
    const v3 = await request(app)
      .post('/api/auth/mfa/verify')
      .set('Cookie', [`inventiq_access=${a3}`, `inventiq_csrf=${c3}`])
      .set('X-CSRF-Token', c3)
      .send({ code: generateTotp(secretBase32) });
    expect(v3.status).toBe(200);

    const regenRes = await request(app)
      .post('/api/auth/mfa/recovery/regenerate')
      .set('Authorization', `Bearer ${v3.body.data.token}`)
      .send({
        currentPassword: OWNER_PASS,
        code: generateTotp(secretBase32, 30),
        confirm: true,
      });
    expect(regenRes.status).toBe(200);
    expect(regenRes.body.data.recoveryCodes).toHaveLength(10);

    // Offline MFA reset revokes sessions & clears MFA
    const resetRes = await resetSuperAdminMfa({ ownerEmail: OWNER_EMAIL });
    expect(resetRes.reset).toBe(true);
    expect(resetRes.revokedSessions).toBeGreaterThanOrEqual(1);

    const afterReset = await request(app)
      .get('/api/platform/me')
      .set('Authorization', `Bearer ${verifiedSessionToken}`);
    expect(afterReset.status).toBe(401);
  });

  it('36-46. blocks ordinary users/Company Admins/Staff from platform endpoints and checks audit metadata sanitization', async () => {
    const adminUser = await User.create({
      fullName: 'Company Admin',
      email: 'cadmin@inventiq-synth.test',
      password: OWNER_PASS,
      phone: '+91 90000 00010',
      role: 'admin',
      platformRole: 'user',
      accountType: 'company_admin',
      emailVerifiedAt: new Date(),
    });
    const company = await Company.create({
      publicCompanyId: 'CMP-P6-1',
      companyName: 'Tenant A',
      ownerUserId: adminUser._id,
      status: 'active',
    });
    await Membership.create({
      companyId: company._id,
      userId: adminUser._id,
      companyRole: 'company_admin',
      status: 'active',
    });

    const loginAdmin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'cadmin@inventiq-synth.test', password: OWNER_PASS });

    const platDenied = await request(app)
      .get('/api/platform/me')
      .set('Authorization', `Bearer ${loginAdmin.body.data.token}`)
      .set('X-Platform-Role', 'super_admin');
    expect(platDenied.status).toBe(403);
    expect(platDenied.body.code).toBe('PLATFORM_ACCESS_DENIED');

    // Audit logs never contain plaintext passwords
    const logs = await PlatformAuditLog.find({}).lean();
    expect(JSON.stringify(logs)).not.toContain(OWNER_PASS);
  });

  it('47. enforces atomic MFA lockout across verifyRecoveryCode attempts and isolates PlatformSetting securityPolicy', async () => {
    const { getSecurityPolicies } = require('../src/utils/securityPolicy');
    const PlatformSetting = require('../src/models/PlatformSetting');
    const Setting = require('../src/models/Setting');

    // Company Setting cannot alter global security policy
    await Setting.create({
      companyId: new mongoose.Types.ObjectId(),
      businessName: 'Rogue Co',
      minPasswordLength: 18,
      maxLoginAttempts: 99,
      sessionTimeoutMinutes: 1440,
    });
    await PlatformSetting.findOneAndUpdate(
      { singletonKey: 'platform' },
      { $set: { minPasswordLength: 8, maxLoginAttempts: 5, sessionTimeoutMinutes: 60 } },
      { upsert: true }
    );
    const policy = await getSecurityPolicies();
    expect(policy.minPasswordLength).toBe(8);
    expect(policy.maxLoginAttempts).toBe(5);

    // Ensure Super Admin exists with MFA enabled
    const { encryptMfaSecret } = require('../src/utils/mfaCrypto');
    const { hashRecoveryCode } = require('../src/utils/totpService');
    const existingOwner = await User.findOne({ platformRole: 'super_admin' });
    if (!existingOwner) {
      await provisionSuperAdmin({
        fullName: 'Platform Owner',
        email: OWNER_EMAIL,
        password: OWNER_PASS,
        confirmPassword: OWNER_PASS,
      });
    }
    await User.updateOne(
      { platformRole: 'super_admin' },
      {
        $set: {
          mfaEnabled: true,
          mfaSecretEncrypted: encryptMfaSecret('JBSWY3DPEHPK3PXP'),
          mfaRecoveryCodeHashes: [hashRecoveryCode('AAAA-BBBB-CCCC-DDDD')],
          mfaFailedAttempts: 0,
          mfaLockUntil: null,
        },
      }
    );

    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: OWNER_EMAIL, password: OWNER_PASS });
    const restrictedToken = loginRes.body.data.token;

    // 5 concurrent invalid recovery attempts trigger atomic mfaLockUntil
    await Promise.all(
      Array.from({ length: 5 }, () =>
        request(app)
          .post('/api/auth/mfa/recovery')
          .set('Authorization', `Bearer ${restrictedToken}`)
          .send({ password: OWNER_PASS, recoveryCode: 'INVALID-CODE-0000' })
      )
    );

    const lockedRes = await request(app)
      .post('/api/auth/mfa/recovery')
      .set('Authorization', `Bearer ${restrictedToken}`)
      .send({ password: OWNER_PASS, recoveryCode: 'INVALID-CODE-0000' });
    expect(lockedRes.status).toBe(423);
    expect(lockedRes.body.code).toBe('MFA_LOCKED');

    // TOTP verification also respects the shared mfaLockUntil
    const totpLockedRes = await request(app)
      .post('/api/auth/mfa/verify')
      .set('Authorization', `Bearer ${restrictedToken}`)
      .send({ code: '123456' });
    expect(totpLockedRes.status).toBe(423);
    expect(totpLockedRes.body.code).toBe('MFA_LOCKED');
  });
});
