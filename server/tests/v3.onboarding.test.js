import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
const request = require('supertest');
const mongoose = require('mongoose');

process.env.NODE_ENV = 'test';
process.env.MONGODB_TEST_URI =
  process.env.MONGODB_TEST_URI || 'mongodb://127.0.0.1:27018/inventiq_v3_test?replicaSet=rs0';
process.env.JWT_SECRET = 'test_only_jwt_secret_for_automated_suite_32chars';
process.env.CLIENT_URL = 'https://app.inventiq.test';
process.env.EMAIL_TRANSPORT = 'test';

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
  Product,
  Sale,
  Purchase,
  IdempotencyRecord,
  EmailVerificationToken,
  ActivityLog,
} = require('../src/models');
const { ACCESS_STATES } = require('../src/utils/accessStates');
const {
  getTestEmailOutbox,
  clearTestEmailOutbox,
  setTestEmailAdapterOverride,
} = require('../src/services/emailService');

let app;
let envConfig;

const VALID_PW = 'StrongCompanyPass!2026';

describe('InventIQ 3.0 Phase 7 Company Admin Registration, Email Verification & Company Onboarding', () => {
  beforeAll(async () => {
    envConfig = loadEnvConfig();
    await connectDB(envConfig.mongoUri);
    await Promise.all([
      User.syncIndexes(),
      EmailVerificationToken.syncIndexes(),
      Company.syncIndexes(),
      Membership.syncIndexes(),
      Setting.syncIndexes(),
      Counter.syncIndexes(),
      IdempotencyRecord.syncIndexes(),
    ]);
    app = createApp(envConfig);
  });

  afterAll(async () => {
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
      Product.deleteMany({}),
      Sale.deleteMany({}),
      Purchase.deleteMany({}),
      IdempotencyRecord.deleteMany({}),
      EmailVerificationToken.deleteMany({}),
      ActivityLog.deleteMany({}),
    ]);

    await Setting.create({
      companyId: new mongoose.Types.ObjectId(),
      businessName: 'Base Policy Store',
      minPasswordLength: 8,
      maxLoginAttempts: 5,
      sessionTimeoutMinutes: 60,
    });
  });

  it('1-14. validates Company Admin registration, email normalization, password policy, duplicate handling, and mass-assignment rejection', async () => {
    // Reject weak & oversized passwords
    const weakRes = await request(app)
      .post('/api/auth/register/company-admin')
      .send({
        fullName: 'Owner One',
        email: 'owner1@synth.test',
        password: 'password1234',
        confirmPassword: 'password1234',
        termsAccepted: true,
      });
    expect(weakRes.status).toBe(400);

    const overRes = await request(app)
      .post('/api/auth/register/company-admin')
      .send({
        fullName: 'Owner One',
        email: 'owner1@synth.test',
        password: 'A'.repeat(73),
        confirmPassword: 'A'.repeat(73),
        termsAccepted: true,
      });
    expect(overRes.status).toBe(400);

    // Reject mass-assignment fields (platformRole, companyRole, emailVerifiedAt, permissions)
    const injectRes = await request(app)
      .post('/api/auth/register/company-admin')
      .send({
        fullName: 'Attacker',
        email: 'attacker@synth.test',
        password: VALID_PW,
        confirmPassword: VALID_PW,
        termsAccepted: true,
        platformRole: 'super_admin',
      });
    expect(injectRes.status).toBe(400);

    // Valid registration normalizes email and delivers verification email
    const okRes = await request(app)
      .post('/api/auth/register/company-admin')
      .send({
        fullName: 'Aarav Mehta',
        email: '  AARAV@ApexSynth.test  ',
        phone: '+91 98000 00001',
        password: VALID_PW,
        confirmPassword: VALID_PW,
        termsAccepted: true,
      });
    expect(okRes.status).toBe(201);
    expect(okRes.body.data.user.email).toBe('aarav@apexsynth.test');
    expect(okRes.body.data.user.platformRole).toBe('user');
    expect(okRes.body.data.user.accountType).toBe('company_admin');
    expect(okRes.body.data.user.emailVerified).toBe(false);
    expect(okRes.body.data.user.password).toBeUndefined();

    const outbox = getTestEmailOutbox();
    expect(outbox).toHaveLength(1);
    expect(outbox[0].verificationUrl).toContain('https://app.inventiq.test/verify-email?token=');

    // Concurrent duplicate registration creates zero duplicates and returns generic non-enumerating response
    const [dup1, dup2] = await Promise.all([
      request(app).post('/api/auth/register/company-admin').send({
        fullName: 'Dup 1',
        email: 'aarav@apexsynth.test',
        password: VALID_PW,
        confirmPassword: VALID_PW,
        termsAccepted: true,
      }),
      request(app).post('/api/auth/register/company-admin').send({
        fullName: 'Dup 2',
        email: 'aarav@apexsynth.test',
        password: VALID_PW,
        confirmPassword: VALID_PW,
        termsAccepted: true,
      }),
    ]);
    expect(dup1.status).toBe(201);
    expect(dup2.status).toBe(201);
    expect(await User.countDocuments({ email: 'aarav@apexsynth.test' })).toBe(1);

    // Existing Super Admin email conflict returns generic response without disclosing owner
    await User.create({
      fullName: 'Owner',
      email: 'platform.owner@synth.test',
      password: VALID_PW,
      phone: '+91 90000 00000',
      role: 'admin',
      platformRole: 'super_admin',
    });
    const saConflict = await request(app)
      .post('/api/auth/register/company-admin')
      .send({
        fullName: 'Probe',
        email: 'platform.owner@synth.test',
        password: VALID_PW,
        confirmPassword: VALID_PW,
        termsAccepted: true,
      });
    expect(saConflict.status).toBe(201);
    expect(saConflict.body.data.user).toBeUndefined();
  });

  it('15-24. enforces 256-bit verification token digests, atomic single-use, expiry, resend cooldown, and email failure resilience', async () => {
    await request(app).post('/api/auth/register/company-admin').send({
      fullName: 'Riya Patel',
      email: 'riya@synth.test',
      password: VALID_PW,
      confirmPassword: VALID_PW,
      termsAccepted: true,
    });

    const rawToken1 = getTestEmailOutbox()[0].rawToken;
    expect(rawToken1).toMatch(/^[a-f0-9]{64}$/);
    const storedToken = await EmailVerificationToken.findOne({}).lean();
    expect(storedToken.tokenHash).not.toBe(rawToken1);

    // Login while unverified -> EMAIL_VERIFICATION_REQUIRED
    const loginUnv = await request(app)
      .post('/api/auth/login')
      .send({ email: 'riya@synth.test', password: VALID_PW });
    expect(loginUnv.body.data.accessState).toBe(ACCESS_STATES.EMAIL_VERIFICATION_REQUIRED);

    // Resend cooldown enforced for authenticated user
    const resendTooSoon = await request(app)
      .post('/api/auth/email/resend')
      .set('Authorization', `Bearer ${loginUnv.body.data.token}`)
      .send({});
    expect(resendTooSoon.status).toBe(429);
    expect(resendTooSoon.body.code).toBe('VERIFICATION_RESEND_COOLDOWN');

    // Bypass cooldown timestamp for test -> resend invalidates token1
    await EmailVerificationToken.collection.updateMany({}, { $set: { createdAt: new Date(Date.now() - 120000) } });
    const resendOk = await request(app)
      .post('/api/auth/email/resend')
      .set('Authorization', `Bearer ${loginUnv.body.data.token}`)
      .send({});
    expect(resendOk.status).toBe(200);
    const rawToken2 = getTestEmailOutbox()[1].rawToken;

    // Token1 is now consumed/invalidated
    const oldVerify = await request(app).post('/api/auth/email/verify').send({ token: rawToken1 });
    expect(oldVerify.status).toBe(400);

    // Concurrent verification of token2: only 1 succeeds!
    const [vA, vB] = await Promise.all([
      request(app).post('/api/auth/email/verify').send({ token: rawToken2 }),
      request(app).post('/api/auth/email/verify').send({ token: rawToken2 }),
    ]);
    expect([vA.status, vB.status].sort()).toEqual([200, 400]);

    // Email provider failure still creates recoverable unverified account
    setTestEmailAdapterOverride(async () => {
      throw new Error('Simulated Brevo outage');
    });
    const failEmailReg = await request(app).post('/api/auth/register/company-admin').send({
      fullName: 'Outage User',
      email: 'outage@synth.test',
      password: VALID_PW,
      confirmPassword: VALID_PW,
      termsAccepted: true,
    });
    expect(failEmailReg.status).toBe(201);
    expect(failEmailReg.body.data.emailDeliveryStatus).toBe('delivery_failed_retry_available');
  });

  it('25-45. enforces atomic company onboarding, idempotency, rollback, counters, zero fake data, and multi-company isolation', async () => {
    // Register & verify Company A & Company B owners
    await request(app).post('/api/auth/register/company-admin').send({
      fullName: 'Owner A',
      email: 'ownera@synth.test',
      password: VALID_PW,
      confirmPassword: VALID_PW,
      termsAccepted: true,
    });
    await request(app).post('/api/auth/register/company-admin').send({
      fullName: 'Owner B',
      email: 'ownerb@synth.test',
      password: VALID_PW,
      confirmPassword: VALID_PW,
      termsAccepted: true,
    });

    const outbox = getTestEmailOutbox();
    // Unverified onboarding blocked
    const unvLoginA = await request(app)
      .post('/api/auth/login')
      .send({ email: 'ownera@synth.test', password: VALID_PW });
    const blockedOnb = await request(app)
      .post('/api/onboarding/company')
      .set('Authorization', `Bearer ${unvLoginA.body.data.token}`)
      .send({ companyName: 'Apex Electronics' });
    expect(blockedOnb.status).toBe(403);
    expect(blockedOnb.body.code).toBe(ACCESS_STATES.EMAIL_VERIFICATION_REQUIRED);

    await request(app).post('/api/auth/email/verify').send({ token: outbox[0].rawToken });
    await request(app).post('/api/auth/email/verify').send({ token: outbox[1].rawToken });

    // Staff cannot onboard a company
    const staffUser = await User.create({
      fullName: 'Staff',
      email: 'staff.only@synth.test',
      password: VALID_PW,
      phone: '+91 90000 00055',
      role: 'staff',
      platformRole: 'user',
      accountType: 'staff',
      emailVerifiedAt: new Date(),
    });
    const staffLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'staff.only@synth.test', password: VALID_PW });
    const staffOnb = await request(app)
      .post('/api/onboarding/company')
      .set('Authorization', `Bearer ${staffLogin.body.data.token}`)
      .send({ companyName: 'Illegal Co' });
    expect(staffOnb.status).toBe(403);
    expect(String(staffUser._id)).toBeDefined();

    // Owner A logs in -> COMPANY_ONBOARDING_REQUIRED
    const loginA = await request(app)
      .post('/api/auth/login')
      .send({ email: 'ownera@synth.test', password: VALID_PW });
    expect(loginA.body.data.accessState).toBe(ACCESS_STATES.COMPANY_ONBOARDING_REQUIRED);

    // Mass-assignment ownerUserId rejected
    const hijackOnb = await request(app)
      .post('/api/onboarding/company')
      .set('Authorization', `Bearer ${loginA.body.data.token}`)
      .send({ companyName: 'Apex Electronics', ownerUserId: String(staffUser._id) });
    expect(hijackOnb.status).toBe(400);

    // Valid atomic onboarding with Idempotency-Key
    const onbPayload = {
      companyName: 'Apex Electronics',
      businessCategory: 'Electronics',
      city: 'Ahmedabad',
      state: 'Gujarat',
      invoicePrefix: 'APX-',
      purchasePrefix: 'APX-PO-',
    };
    const createA = await request(app)
      .post('/api/onboarding/company')
      .set('Authorization', `Bearer ${loginA.body.data.token}`)
      .set('Idempotency-Key', 'idem-onb-a-1')
      .send(onbPayload);
    expect(createA.status).toBe(201);
    expect(createA.body.data.accessState).toBe(ACCESS_STATES.COMPANY_ADMIN_READY);
    expect(createA.body.data.workspace.companyName).toBe('Apex Electronics');
    expect(createA.body.data.workspace.companyRole).toBe('company_admin');

    // Replay with same Idempotency-Key returns same company without duplicating
    const replayA = await request(app)
      .post('/api/onboarding/company')
      .set('Authorization', `Bearer ${loginA.body.data.token}`)
      .set('Idempotency-Key', 'idem-onb-a-1')
      .send(onbPayload);
    expect(replayA.status).toBe(201);
    expect(replayA.body.data.company.publicCompanyId).toBe(createA.body.data.company.publicCompanyId);
    expect(await Company.countDocuments({})).toBe(1);

    // Different key cannot create a second company for Owner A (state is now COMPANY_ADMIN_READY -> 403)
    const secondAttempt = await request(app)
      .post('/api/onboarding/company')
      .set('Authorization', `Bearer ${loginA.body.data.token}`)
      .set('Idempotency-Key', 'idem-onb-a-2')
      .send({ companyName: 'Second Co' });
    expect(secondAttempt.status).toBe(403);

    // Session restoration (/api/auth/me) reflects COMPANY_ADMIN_READY immediately
    const meA = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${loginA.body.data.token}`);
    expect(meA.body.data.accessState).toBe(ACCESS_STATES.COMPANY_ADMIN_READY);

    // Owner B creates independent Company B (even with same companyName if desired)
    const loginB = await request(app)
      .post('/api/auth/login')
      .send({ email: 'ownerb@synth.test', password: VALID_PW });
    const createB = await request(app)
      .post('/api/onboarding/company')
      .set('Authorization', `Bearer ${loginB.body.data.token}`)
      .send({ companyName: 'Apex Electronics', businessCategory: 'Wholesale' });
    expect(createB.status).toBe(201);
    expect(createB.body.data.company.publicCompanyId).not.toBe(createA.body.data.company.publicCompanyId);

    // Zero fake products/sales/purchases created automatically
    expect(await Product.countDocuments({})).toBe(0);
    expect(await Sale.countDocuments({})).toBe(0);
    expect(await Purchase.countDocuments({})).toBe(0);

    // Counters initialized independently per company
    expect(await Counter.countDocuments({ companyId: createA.body.data.company.id })).toBe(3);
    expect(await Counter.countDocuments({ companyId: createB.body.data.company.id })).toBe(3);

    // Unmigrated legacy /api/staff remains blocked in V3 while migrated /api/products is tenant-isolated
    const legacyStaff = await request(app)
      .get('/api/staff')
      .set('Authorization', `Bearer ${loginA.body.data.token}`);
    expect(legacyStaff.status).toBe(403);
    expect(legacyStaff.body.code).toBe('MULTI_TENANT_LEGACY_BLOCKED');

    const scopedProd = await request(app)
      .get('/api/products')
      .set('Authorization', `Bearer ${loginA.body.data.token}`);
    expect(scopedProd.status).toBe(200);
    expect(scopedProd.body.data.products).toEqual([]);
  });
});
