import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
const request = require('supertest');
const mongoose = require('mongoose');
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
  Counter,
  ConnectionRequest,
  CompanyInvite,
  Product,
  Notification,
  ActivityLog,
  EmailVerificationToken,
} = require('../src/models');
const { ACCESS_STATES } = require('../src/utils/accessStates');
const {
  getTestEmailOutbox,
  clearTestEmailOutbox,
  setTestEmailAdapterOverride,
  sendVerificationEmail,
} = require('../src/services/emailService');

let app;
let envConfig;

const STAFF_PASS = 'StaffMemberPass!2026';
const NEW_STAFF_PASS = 'UpdatedStaffPass!2026';

function extractCookie(res, name) {
  const setCookies = res.headers['set-cookie'] || [];
  const line = setCookies.find((c) => c.startsWith(`${name}=`));
  if (!line) return null;
  return line.split(';')[0].split('=').slice(1).join('=');
}

describe('InventIQ 3.0 Phase 8 Staff Registration, Email Verification & Restricted Workspace', () => {
  beforeAll(async () => {
    envConfig = loadEnvConfig();
    await connectDB(envConfig.mongoUri);
    await Promise.all([
      User.syncIndexes(),
      EmailVerificationToken.syncIndexes(),
      Company.syncIndexes(),
      Membership.syncIndexes(),
    ]);
    app = createApp(envConfig);
  });

  afterAll(async () => {
    setTestEmailAdapterOverride(null);
    if (mongoose.connection.readyState === 1) {
      await mongoose.connection.dropDatabase();
    }
    await disconnectDB();
  });

  beforeEach(async () => {
    clearTestEmailOutbox();
    setTestEmailAdapterOverride(null);
    await Promise.all([
      User.deleteMany({}),
      Session.deleteMany({}),
      Company.deleteMany({}),
      Membership.deleteMany({}),
      Setting.deleteMany({}),
      Counter.deleteMany({}),
      ConnectionRequest.deleteMany({}),
      CompanyInvite.deleteMany({}),
      Product.deleteMany({}),
      Notification.deleteMany({}),
      ActivityLog.deleteMany({}),
      EmailVerificationToken.deleteMany({}),
    ]);

    await Setting.create({
      companyId: new mongoose.Types.ObjectId(),
      businessName: 'Phase 8 Synth Store',
      minPasswordLength: 8,
      maxLoginAttempts: 5,
      sessionTimeoutMinutes: 60,
    });
  });

  it('1-15. validates Staff registration, email normalization, password policy, duplicate conflicts, mass-assignment rejection & rate limits', async () => {
    // 1-2. Successful Staff registration + email normalization
    const okRes = await request(app)
      .post('/api/auth/register/staff')
      .send({
        fullName: 'Riya Sharma',
        email: '  RIYA.Sharma@InventIQ-Synth.Test ',
        phone: '+91 98111 22334',
        password: STAFF_PASS,
        confirmPassword: STAFF_PASS,
        termsAccepted: true,
        termsVersion: 'v3.0-draft',
      });
    expect(okRes.status).toBe(201);
    expect(okRes.body.data.user.email).toBe('riya.sharma@inventiq-synth.test');
    expect(okRes.body.data.user.platformRole).toBe('user');
    expect(okRes.body.data.user.accountType).toBe('staff');
    expect(okRes.body.data.user.emailVerified).toBe(false);
    expect(okRes.body.data.user.password).toBeUndefined();

    // 27-29. Membership independence: zero Company, Membership, Counter, ConnectionRequest, CompanyInvite created; no employeeId
    expect(await Company.countDocuments({})).toBe(0);
    expect(await Membership.countDocuments({})).toBe(0);
    expect(await Counter.countDocuments({})).toBe(0);
    expect(await ConnectionRequest.countDocuments({})).toBe(0);
    expect(await CompanyInvite.countDocuments({})).toBe(0);
    const dbRiya = await User.findOne({ email: 'riya.sharma@inventiq-synth.test' }).select('+password').lean();
    expect(dbRiya.employeeId).toBe('');
    expect(dbRiya.password).not.toBe(STAFF_PASS);

    // 3. Invalid email
    const badEmail = await request(app)
      .post('/api/auth/register/staff')
      .send({
        fullName: 'Bad Email',
        email: 'not-an-email',
        password: STAFF_PASS,
        confirmPassword: STAFF_PASS,
        termsAccepted: true,
      });
    expect(badEmail.status).toBe(400);

    // 4. Weak password
    const weakPw = await request(app)
      .post('/api/auth/register/staff')
      .send({
        fullName: 'Weak Pw',
        email: 'weak.staff@inventiq-synth.test',
        password: 'password1234',
        confirmPassword: 'password1234',
        termsAccepted: true,
      });
    expect(weakPw.status).toBe(400);

    // 5. Oversized password (>72 UTF-8 bytes)
    const oversized = 'A'.repeat(73);
    const bigPw = await request(app)
      .post('/api/auth/register/staff')
      .send({
        fullName: 'Big Pw',
        email: 'big.staff@inventiq-synth.test',
        password: oversized,
        confirmPassword: oversized,
        termsAccepted: true,
      });
    expect(bigPw.status).toBe(400);

    // 6-9. Duplicate Staff, existing Company Admin conflict, existing Super Admin conflict, concurrent duplicates
    await User.create({
      fullName: 'Existing Owner',
      email: 'owner.conflict@inventiq-synth.test',
      password: STAFF_PASS,
      phone: '+91 90000 00001',
      role: 'admin',
      platformRole: 'super_admin',
      emailVerifiedAt: new Date(),
    });
    await User.create({
      fullName: 'Existing Admin',
      email: 'ca.conflict@inventiq-synth.test',
      password: STAFF_PASS,
      phone: '+91 90000 00002',
      role: 'admin',
      platformRole: 'user',
      accountType: 'company_admin',
      emailVerifiedAt: new Date(),
    });

    const dupStaff = await request(app).post('/api/auth/register/staff').send({
      fullName: 'Riya Dup',
      email: 'riya.sharma@inventiq-synth.test',
      password: STAFF_PASS,
      confirmPassword: STAFF_PASS,
      termsAccepted: true,
    });
    expect(dupStaff.status).toBe(201);

    const conflictAdmin = await request(app).post('/api/auth/register/staff').send({
      fullName: 'CA Conflict',
      email: 'ca.conflict@inventiq-synth.test',
      password: STAFF_PASS,
      confirmPassword: STAFF_PASS,
      termsAccepted: true,
    });
    expect(conflictAdmin.status).toBe(201);
    expect((await User.findOne({ email: 'ca.conflict@inventiq-synth.test' }).lean()).accountType).toBe('company_admin');

    const conflictOwner = await request(app).post('/api/auth/register/staff').send({
      fullName: 'Owner Conflict',
      email: 'owner.conflict@inventiq-synth.test',
      password: STAFF_PASS,
      confirmPassword: STAFF_PASS,
      termsAccepted: true,
    });
    expect(conflictOwner.status).toBe(201);
    expect((await User.findOne({ email: 'owner.conflict@inventiq-synth.test' }).lean()).platformRole).toBe('super_admin');

    const [conc1, conc2] = await Promise.all([
      request(app).post('/api/auth/register/staff').send({
        fullName: 'Conc One',
        email: 'conc.staff@inventiq-synth.test',
        password: STAFF_PASS,
        confirmPassword: STAFF_PASS,
        termsAccepted: true,
      }),
      request(app).post('/api/auth/register/staff').send({
        fullName: 'Conc Two',
        email: 'conc.staff@inventiq-synth.test',
        password: STAFF_PASS,
        confirmPassword: STAFF_PASS,
        termsAccepted: true,
      }),
    ]);
    expect(conc1.status).toBe(201);
    expect(conc2.status).toBe(201);
    expect(await User.countDocuments({ email: 'conc.staff@inventiq-synth.test' })).toBe(1);

    // 10-14. Injection rejection (platformRole, companyRole, companyId, permissions, employeeId)
    for (const injected of [
      { platformRole: 'super_admin' },
      { companyRole: 'company_admin' },
      { companyId: new mongoose.Types.ObjectId().toString() },
      { permissions: ['products:read'] },
      { employeeId: 'EMP-999' },
      { emailVerifiedAt: new Date().toISOString() },
    ]) {
      const injRes = await request(app)
        .post('/api/auth/register/staff')
        .send({
          fullName: 'Inject Attempt',
          email: 'inj@inventiq-synth.test',
          password: STAFF_PASS,
          confirmPassword: STAFF_PASS,
          termsAccepted: true,
          ...injected,
        });
      expect(injRes.status).toBe(400);
    }

    // 15. Registration rate limiting
    process.env.INVENTIQ_TEST_REG_RATELIMIT = 'true';
    try {
      const rlApp = createApp(envConfig);
      let hit429 = false;
      for (let i = 0; i < 12; i++) {
        const r = await request(rlApp).post('/api/auth/register/staff').send({
          fullName: 'RL Staff',
          email: `rl${i}@inventiq-synth.test`,
          password: STAFF_PASS,
          confirmPassword: STAFF_PASS,
          termsAccepted: true,
        });
        if (r.status === 429) {
          hit429 = true;
          break;
        }
      }
      expect(hit429).toBe(true);
    } finally {
      delete process.env.INVENTIQ_TEST_REG_RATELIMIT;
    }
  });

  it('16-26. verifies token digest storage, Staff email content, concurrency, resend, delivery failure, and EMAIL_TRANSPORT=test staging/prod block', async () => {
    // EMAIL_TRANSPORT=test blocked in staging & production
    const prevAppEnv = process.env.APP_ENV;
    const prevTransport = process.env.EMAIL_TRANSPORT;
    try {
      process.env.APP_ENV = 'staging';
      process.env.EMAIL_TRANSPORT = 'test';
      await expect(
        sendVerificationEmail({
          toEmail: 'x@inventiq-synth.test',
          fullName: 'X',
          rawToken: 'a'.repeat(64),
          accountType: 'staff',
        })
      ).rejects.toThrow(/forbidden/i);

      process.env.APP_ENV = 'production';
      await expect(
        sendVerificationEmail({
          toEmail: 'x@inventiq-synth.test',
          fullName: 'X',
          rawToken: 'a'.repeat(64),
          accountType: 'staff',
        })
      ).rejects.toThrow(/forbidden/i);
    } finally {
      if (prevAppEnv === undefined) delete process.env.APP_ENV;
      else process.env.APP_ENV = prevAppEnv;
      if (prevTransport === undefined) delete process.env.EMAIL_TRANSPORT;
      else process.env.EMAIL_TRANSPORT = prevTransport;
    }

    // 24. Email delivery failure resilience
    setTestEmailAdapterOverride(async () => {
      throw new Error('Simulated Brevo outage');
    });
    const failEmailReg = await request(app).post('/api/auth/register/staff').send({
      fullName: 'Resilient Staff',
      email: 'resilient.staff@inventiq-synth.test',
      password: STAFF_PASS,
      confirmPassword: STAFF_PASS,
      termsAccepted: true,
    });
    expect(failEmailReg.status).toBe(201);
    expect(failEmailReg.body.data.emailDeliveryStatus).toBe('delivery_failed_retry_available');

    // Restore adapter & resend after clearing cooldown timestamp
    setTestEmailAdapterOverride(null);
    await EmailVerificationToken.collection.updateMany(
      {},
      { $set: { createdAt: new Date(Date.now() - 120000) } }
    );

    // 23. Concurrent resend behavior
    const [resA, resB] = await Promise.all([
      request(app).post('/api/auth/email/resend').send({ email: 'resilient.staff@inventiq-synth.test' }),
      request(app).post('/api/auth/email/resend').send({ email: 'resilient.staff@inventiq-synth.test' }),
    ]);
    expect(resA.status).toBe(200);
    expect(resB.status).toBe(200);

    const outbox = getTestEmailOutbox();
    expect(outbox.length).toBeGreaterThanOrEqual(1);
    const latestMail = outbox[outbox.length - 1];
    expect(latestMail.rawToken).toMatch(/^[a-f0-9]{64}$/);

    // 17. Digest-only storage
    const storedToken = await EmailVerificationToken.findOne({
      tokenHash: EmailVerificationToken.hashToken(latestMail.rawToken),
    }).lean();
    expect(storedToken).toBeTruthy();

    // 26. Unverified Staff blocked from personal profile & company routes
    const unvLogin = await request(app).post('/api/auth/login').send({
      email: 'resilient.staff@inventiq-synth.test',
      password: STAFF_PASS,
    });
    expect(unvLogin.status).toBe(200);
    expect(unvLogin.body.data.accessState).toBe(ACCESS_STATES.EMAIL_VERIFICATION_REQUIRED);

    const unvProfile = await request(app)
      .get('/api/account/profile')
      .set('Authorization', `Bearer ${unvLogin.body.data.token}`);
    expect(unvProfile.status).toBe(403);
    expect(unvProfile.body.code).toBe(ACCESS_STATES.EMAIL_VERIFICATION_REQUIRED);

    // 19. Invalid token rejected
    const badVer = await request(app).post('/api/auth/email/verify').send({ token: '0'.repeat(64) });
    expect(badVer.status).toBe(400);

    // 22. Concurrent verification: only 1 succeeds, second gets 400
    const [ver1, ver2] = await Promise.all([
      request(app).post('/api/auth/email/verify').send({ token: latestMail.rawToken }),
      request(app).post('/api/auth/email/verify').send({ token: latestMail.rawToken }),
    ]);
    expect([ver1.status, ver2.status].sort()).toEqual([200, 400]);

    // 21. Replay rejected
    const replayVer = await request(app).post('/api/auth/email/verify').send({ token: latestMail.rawToken });
    expect(replayVer.status).toBe(400);

    // 20. Expired token rejected
    const expiredRaw = EmailVerificationToken.generateRawToken();
    await EmailVerificationToken.create({
      userId: failEmailReg.body.data.user.id,
      tokenHash: EmailVerificationToken.hashToken(expiredRaw),
      purpose: 'email_verification',
      expiresAt: new Date(Date.now() - 5000),
    });
    const expVer = await request(app).post('/api/auth/email/verify').send({ token: expiredRaw });
    expect(expVer.status).toBe(400);

    // 25. Verified Staff resolves COMPANY_CONNECTION_REQUIRED with null workspace & empty permissions
    const verLogin = await request(app).post('/api/auth/login').send({
      email: 'resilient.staff@inventiq-synth.test',
      password: STAFF_PASS,
    });
    expect(verLogin.status).toBe(200);
    expect(verLogin.body.data.accessState).toBe(ACCESS_STATES.COMPANY_CONNECTION_REQUIRED);
    expect(verLogin.body.data.workspace).toBeNull();
    expect(verLogin.body.data.permissions).toEqual([]);
  });

  it('30-50. enforces personal profile/settings/password management, strict tenant isolation (even with 0/1 companies), forged context blocking, audit sanitization & CSRF', async () => {
    // Register and verify Staff A + Staff B + an existing Company
    await request(app).post('/api/auth/register/staff').send({
      fullName: 'Staff Alpha',
      email: 'alpha.staff@inventiq-synth.test',
      password: STAFF_PASS,
      confirmPassword: STAFF_PASS,
      termsAccepted: true,
    });
    const tokenAlpha = getTestEmailOutbox().pop().rawToken;
    await request(app).post('/api/auth/email/verify').send({ token: tokenAlpha });

    await request(app).post('/api/auth/register/staff').send({
      fullName: 'Staff Beta',
      email: 'beta.staff@inventiq-synth.test',
      password: STAFF_PASS,
      confirmPassword: STAFF_PASS,
      termsAccepted: true,
    });
    const tokenBeta = getTestEmailOutbox().pop().rawToken;
    await request(app).post('/api/auth/email/verify').send({ token: tokenBeta });

    // Create 1 active Company to verify single-company runtime STILL blocks unconnected Staff and legacy V3 bypass!
    const foreignCompany = await Company.create({
      publicCompanyId: 'CMP-FOREIGN-1',
      companyName: 'Foreign Corp',
      ownerUserId: new mongoose.Types.ObjectId(),
      status: 'active',
      onboardingStatus: 'completed',
    });

    const loginAlpha = await request(app).post('/api/auth/login').send({
      email: 'alpha.staff@inventiq-synth.test',
      password: STAFF_PASS,
    });
    const alphaToken = loginAlpha.body.data.token;
    const alphaCookie = extractCookie(loginAlpha, 'inventiq_access');
    const alphaRefresh = extractCookie(loginAlpha, 'inventiq_refresh');
    const alphaCsrf = extractCookie(loginAlpha, 'inventiq_csrf');

    // 30-31. Personal profile retrieval & update
    const profRes = await request(app)
      .get('/api/account/profile')
      .set('Authorization', `Bearer ${alphaToken}`);
    expect(profRes.status).toBe(200);
    expect(profRes.body.data.profile.connectionStatus).toBe('not_connected');
    expect(profRes.body.data.profile.employeeId).toBeUndefined();

    const updProf = await request(app)
      .patch('/api/account/profile')
      .set('Cookie', [`inventiq_access=${alphaCookie}`, `inventiq_csrf=${alphaCsrf}`])
      .set('X-CSRF-Token', alphaCsrf)
      .send({ fullName: 'Staff Alpha Updated', phone: '+91 99999 88888' });
    expect(updProf.status).toBe(200);
    expect(updProf.body.data.profile.fullName).toBe('Staff Alpha Updated');

    // 32-33. Unauthorized profile fields & cross-user userId rejected
    for (const badBody of [
      { email: 'hijack@inventiq-synth.test' },
      { platformRole: 'super_admin' },
      { companyId: String(foreignCompany._id) },
      { userId: new mongoose.Types.ObjectId().toString(), fullName: 'Cross' },
    ]) {
      const badProf = await request(app)
        .patch('/api/account/profile')
        .set('Authorization', `Bearer ${alphaToken}`)
        .send(badBody);
      expect(badProf.status).toBe(400);
    }

    // 34-35. Personal settings update works without touching company Setting records
    const updSet = await request(app)
      .patch('/api/account/settings')
      .set('Authorization', `Bearer ${alphaToken}`)
      .send({ theme: 'dark', compactView: true });
    expect(updSet.status).toBe(200);
    expect(updSet.body.data.preferences).toMatchObject({ theme: 'dark', compactView: true });

    const compSet = await request(app)
      .get('/api/settings')
      .set('Authorization', `Bearer ${alphaToken}`);
    expect(compSet.status).toBe(403);

    // 39-44. Unconnected Staff blocked from ALL company business APIs & platform APIs (even with forged context)
    const blockedEndpoints = [
      ['get', '/api/dashboard/summary'],
      ['get', '/api/products'],
      ['get', '/api/categories'],
      ['get', '/api/suppliers'],
      ['get', '/api/purchases'],
      ['get', '/api/sales'],
      ['get', '/api/reports/sales'],
      ['get', '/api/notifications'],
      ['get', '/api/activity-logs'],
      ['get', '/api/staff'],
      ['get', '/api/platform/me'],
    ];
    for (const [method, path] of blockedEndpoints) {
      const r = await request(app)
        [method](`${path}?companyId=${foreignCompany._id}`)
        .set('Authorization', `Bearer ${alphaToken}`)
        .set('X-Company-Id', String(foreignCompany._id))
        .set('X-Role', 'admin');
      expect(r.status).toBe(403);
    }

    // Explicit V3 runtime guard blocks legacy unscoped endpoints even when 0 or 1 company exists
    const prevArch = process.env.INVENTIQ_RUNTIME_ARCHITECTURE;
    try {
      process.env.INVENTIQ_RUNTIME_ARCHITECTURE = 'v3';
      const legacyUser = await User.create({
        fullName: 'Legacy Zero Co',
        email: 'legacy.v3check@inventiq-synth.test',
        password: STAFF_PASS,
        phone: '+91 90000 00077',
        role: 'admin',
        accountType: null,
        emailVerifiedAt: null,
      });
      const legacyLogin = await request(app).post('/api/auth/login').send({
        email: legacyUser.email,
        password: STAFF_PASS,
      });
      const legacyBlocked = await request(app)
        .get('/api/products')
        .set('Authorization', `Bearer ${legacyLogin.body.data.token}`);
      expect(legacyBlocked.status).toBe(403);
    } finally {
      if (prevArch === undefined) delete process.env.INVENTIQ_RUNTIME_ARCHITECTURE;
      else process.env.INVENTIQ_RUNTIME_ARCHITECTURE = prevArch;
    }

    // 45. Refresh preserves COMPANY_CONNECTION_REQUIRED restricted state
    const refRes = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', [`inventiq_refresh=${alphaRefresh}`, `inventiq_csrf=${alphaCsrf}`])
      .set('X-CSRF-Token', alphaCsrf);
    expect(refRes.status).toBe(200);
    expect(refRes.body.data.accessState).toBe(ACCESS_STATES.COMPANY_CONNECTION_REQUIRED);
    expect(refRes.body.data.workspace).toBeNull();

    // 49. CSRF enforcement on cookie-authenticated mutation without X-CSRF-Token
    const noCsrf = await request(app)
      .patch('/api/account/profile')
      .set('Cookie', [`inventiq_access=${alphaCookie}`, `inventiq_csrf=${alphaCsrf}`])
      .send({ fullName: 'No CSRF' });
    expect(noCsrf.status).toBe(403);

    // 36-38. Password change rejects wrong current password, succeeds on valid password, and revokes sessions
    const badPwChange = await request(app)
      .post('/api/account/change-password')
      .set('Authorization', `Bearer ${alphaToken}`)
      .send({
        currentPassword: 'WrongPassword!2026',
        newPassword: NEW_STAFF_PASS,
        confirmPassword: NEW_STAFF_PASS,
      });
    expect(badPwChange.status).toBe(401);

    const okPwChange = await request(app)
      .post('/api/account/change-password')
      .set('Authorization', `Bearer ${alphaToken}`)
      .send({
        currentPassword: STAFF_PASS,
        newPassword: NEW_STAFF_PASS,
        confirmPassword: NEW_STAFF_PASS,
      });
    expect(okPwChange.status).toBe(200);

    // Old token invalidated after password change
    const staleRes = await request(app)
      .get('/api/account/profile')
      .set('Authorization', `Bearer ${alphaToken}`);
    expect(staleRes.status).toBe(401);

    // 46. Disabled Staff account rejected
    await User.updateOne({ email: 'beta.staff@inventiq-synth.test' }, { $set: { isActive: false } });
    const disLogin = await request(app).post('/api/auth/login').send({
      email: 'beta.staff@inventiq-synth.test',
      password: STAFF_PASS,
    });
    expect(disLogin.status).toBe(403);
    expect(disLogin.body.code).toBe(ACCESS_STATES.ACCOUNT_DISABLED);

    // 47-48. Sensitive audit log & response filtering
    const logs = await ActivityLog.find({}).lean();
    const serialized = JSON.stringify(logs);
    expect(serialized).not.toContain(STAFF_PASS);
    expect(serialized).not.toContain(NEW_STAFF_PASS);
    expect(serialized).not.toContain(tokenAlpha);
    expect(logs.some((l) => l.action === 'STAFF_REGISTERED')).toBe(true);
    expect(logs.some((l) => l.action === 'STAFF_EMAIL_VERIFIED')).toBe(true);
    expect(logs.some((l) => l.action === 'STAFF_PROFILE_UPDATED')).toBe(true);
    expect(logs.some((l) => l.action === 'STAFF_SETTINGS_UPDATED')).toBe(true);
    expect(logs.some((l) => l.action === 'STAFF_PASSWORD_CHANGED')).toBe(true);
    expect(logs.some((l) => l.action === 'UNAUTHORIZED_COMPANY_ACCESS_ATTEMPT')).toBe(true);

    // 50. Production DB isolation check
    expect(mongoose.connection.name).toBe('inventiq_v3_test');
  });
});
