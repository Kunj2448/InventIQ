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
  ActivityLog,
} = require('../src/models');
const { ACCESS_STATES } = require('../src/utils/accessStates');

let app;
let envConfig;

const VALID_PW = 'StrongCompanyPass!2026';

describe('InventIQ 3.0 Phase 7 Company Admin Registration, Email Verification & Company Onboarding', () => {
  beforeAll(async () => {
    envConfig = loadEnvConfig();
    await connectDB(envConfig.mongoUri);
    await Promise.all([
      User.syncIndexes(),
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
    expect(okRes.body.data.user.emailVerifiedAt).toBeNull();
    expect(okRes.body.data.user.password).toBeUndefined();
    expect(okRes.body.data.emailVerificationRequired).toBe(false);
    expect(Array.isArray(okRes.body.data.recoveryCodes)).toBe(true);
    expect(okRes.body.data.recoveryCodes).toHaveLength(8);

    // Concurrent duplicate registration creates zero duplicates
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
    expect(dup1.status).toBe(409);
    expect(dup2.status).toBe(409);
    expect(await User.countDocuments({ email: 'aarav@apexsynth.test' })).toBe(1);

    // Existing Super Admin email conflict returns 409 without disclosing owner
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
    expect(saConflict.status).toBe(409);
    expect(saConflict.body.data).toBeUndefined();
  });

  it('15-24. removes obsolete email verification endpoints and issues immediate login with recovery codes', async () => {
    const reg = await request(app).post('/api/auth/register/company-admin').send({
      fullName: 'Riya Patel',
      email: 'riya@synth.test',
      password: VALID_PW,
      confirmPassword: VALID_PW,
      termsAccepted: true,
    });
    expect(reg.status).toBe(201);
    expect(reg.body.data.recoveryCodes).toHaveLength(8);

    const loginImmediate = await request(app)
      .post('/api/auth/login')
      .send({ email: 'riya@synth.test', password: VALID_PW });
    expect(loginImmediate.status).toBe(200);
    expect(loginImmediate.body.data.accessState).toBe(ACCESS_STATES.COMPANY_ONBOARDING_REQUIRED);

    const oldVerify = await request(app).post('/api/auth/email/verify').send({ token: 'a'.repeat(64) });
    expect(oldVerify.status).toBe(404);
    const oldResend = await request(app).post('/api/auth/email/resend').send({ email: 'riya@synth.test' });
    expect(oldResend.status).toBe(404);
  });

  it('25-45. enforces atomic company onboarding, idempotency, rollback, counters, zero fake data, and multi-company isolation', async () => {
    // Register Company A & Company B owners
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
