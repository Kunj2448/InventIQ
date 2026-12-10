import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
const request = require('supertest');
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
  MembershipHistory,
  CompanyInvite,
  ConnectionRequest,
  PlatformAuditLog,
  IdempotencyRecord,
  Setting,
  Counter,
  EmailVerificationToken,
  PasswordResetToken,
} = require('../src/models');
const { provisionSuperAdmin } = require('../src/scripts/seedSuperAdmin');
const { getTestEmailOutbox, clearTestEmailOutbox } = require('../src/services/emailService');

let app;
let envConfig;

const PASS_1 = 'Phase17InitialPass!2026';
const PASS_2 = 'Phase17RotatedPass!2026';

async function resetDb() {
  await Promise.all([
    User.deleteMany({}),
    Session.deleteMany({}),
    Company.deleteMany({}),
    Membership.deleteMany({}),
    MembershipHistory.collection.deleteMany({}),
    CompanyInvite.deleteMany({}),
    ConnectionRequest.deleteMany({}),
    PlatformAuditLog.collection.deleteMany({}),
    IdempotencyRecord.deleteMany({}),
    Setting.deleteMany({}),
    Counter.deleteMany({}),
    EmailVerificationToken.deleteMany({}),
    PasswordResetToken.deleteMany({}),
  ]);
  clearTestEmailOutbox();
}

describe('InventIQ 3.0 Phase 17 — Registration, Onboarding & Password Recovery', () => {
  beforeAll(async () => {
    envConfig = loadEnvConfig();
    await connectDB(envConfig.mongoUri, { dbName: envConfig.dbName });
    app = createApp(envConfig);
  });

  beforeEach(async () => {
    await resetDb();
  });

  afterAll(async () => {
    await resetDb();
    await disconnectDB();
  });

  it('handles forgot-password without account enumeration, enforces single-use expiring tokens, and revokes sessions on reset', async () => {
    await request(app).post('/api/auth/register/company-admin').send({
      fullName: 'Recovery Owner',
      email: 'recover.owner@inventiq-synth.test',
      password: PASS_1,
      confirmPassword: PASS_1,
      termsAccepted: true,
    });
    const verifyTok = getTestEmailOutbox().pop().rawToken;
    await request(app).post('/api/auth/email/verify').send({ token: verifyTok });

    // Login to create an active session
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'recover.owner@inventiq-synth.test', password: PASS_1 });
    expect(loginRes.status).toBe(200);
    const oldToken = loginRes.body.data.token;

    // Unknown email returns identical generic 200 without sending email
    clearTestEmailOutbox();
    const unknownRes = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'nobody@inventiq-synth.test' });
    expect(unknownRes.status).toBe(200);
    expect(getTestEmailOutbox()).toHaveLength(0);

    // Valid verified email returns identical 200 and queues reset token
    const knownRes = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'recover.owner@inventiq-synth.test' });
    expect(knownRes.status).toBe(200);
    expect(knownRes.body.message).toBe(unknownRes.body.message);
    const resetEntry = getTestEmailOutbox().pop();
    expect(resetEntry.rawToken).toBeTruthy();

    // Weak password rejected
    const weakRes = await request(app)
      .post('/api/auth/reset-password')
      .send({ token: resetEntry.rawToken, newPassword: 'short', confirmPassword: 'short' });
    expect(weakRes.status).toBe(400);

    // Valid reset succeeds and revokes prior session
    const okRes = await request(app)
      .post('/api/auth/reset-password')
      .send({ token: resetEntry.rawToken, newPassword: PASS_2, confirmPassword: PASS_2 });
    expect(okRes.status).toBe(200);

    // Reused token rejected
    const reuseRes = await request(app)
      .post('/api/auth/reset-password')
      .send({ token: resetEntry.rawToken, newPassword: PASS_1, confirmPassword: PASS_1 });
    expect(reuseRes.status).toBe(400);

    // Old session revoked
    const meOld = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${oldToken}`);
    expect(meOld.status).toBe(401);

    // New password works
    const loginNew = await request(app)
      .post('/api/auth/login')
      .send({ email: 'recover.owner@inventiq-synth.test', password: PASS_2 });
    expect(loginNew.status).toBe(200);
  });

  it('never bypasses Super Admin MFA during password recovery', async () => {
    const ownerEmail = 'sa.recover@inventiq-synth.test';
    await provisionSuperAdmin({
      fullName: 'Platform Owner',
      email: ownerEmail,
      password: PASS_1,
      confirmPassword: PASS_1,
    });
    await User.updateOne({ email: ownerEmail }, { $set: { mfaEnabled: true } });

    await request(app).post('/api/auth/forgot-password').send({ email: ownerEmail });
    const resetEntry = getTestEmailOutbox().pop();
    const resetRes = await request(app)
      .post('/api/auth/reset-password')
      .send({ token: resetEntry.rawToken, newPassword: PASS_2, confirmPassword: PASS_2 });
    expect(resetRes.status).toBe(200);

    const saLogin = await request(app).post('/api/auth/login').send({ email: ownerEmail, password: PASS_2 });
    expect(saLogin.status).toBe(200);
    expect(saLogin.body.data.accessState).toBe('MFA_VERIFICATION_REQUIRED');
  });

  it('prevents privilege escalation on public registration and keeps company onboarding idempotent', async () => {
    const reg = await request(app).post('/api/auth/register/company-admin').send({
      fullName: 'Idem Owner',
      email: 'idem.owner@inventiq-synth.test',
      password: PASS_1,
      confirmPassword: PASS_1,
      termsAccepted: true,
      platformRole: 'super_admin',
      companyRole: 'company_admin',
      permissions: ['settings:manage'],
    });
    expect([201, 400]).toContain(reg.status);

    if (reg.status === 201) {
      const userDoc = await User.findOne({ email: 'idem.owner@inventiq-synth.test' }).lean();
      expect(userDoc.platformRole).toBe('user');
      expect(userDoc.emailVerifiedAt).toBeNull();
    } else {
      // Strict schema rejected unknown fields — register cleanly
      const cleanReg = await request(app).post('/api/auth/register/company-admin').send({
        fullName: 'Idem Owner',
        email: 'idem.owner@inventiq-synth.test',
        password: PASS_1,
        confirmPassword: PASS_1,
        termsAccepted: true,
      });
      expect(cleanReg.status).toBe(201);
    }

    const tok = getTestEmailOutbox().pop().rawToken;
    await request(app).post('/api/auth/email/verify').send({ token: tok });
    const l1 = await request(app)
      .post('/api/auth/login')
      .send({ email: 'idem.owner@inventiq-synth.test', password: PASS_1 });

    const idemKey = crypto.randomUUID();
    const onb1 = await request(app)
      .post('/api/onboarding/company')
      .set('Authorization', `Bearer ${l1.body.data.token}`)
      .set('Idempotency-Key', idemKey)
      .send({
        companyName: 'Idempotent Traders',
        businessCategory: 'Electronics',
        city: 'Surat',
        state: 'Gujarat',
        country: 'India',
      });
    expect(onb1.status).toBe(201);

    const onb2 = await request(app)
      .post('/api/onboarding/company')
      .set('Authorization', `Bearer ${l1.body.data.token}`)
      .set('Idempotency-Key', idemKey)
      .send({
        companyName: 'Idempotent Traders',
        businessCategory: 'Electronics',
        city: 'Surat',
        state: 'Gujarat',
        country: 'India',
      });
    expect([200, 201]).toContain(onb2.status);
    expect(await Company.countDocuments({ ownerUserId: l1.body.data.user.id })).toBe(1);
  });
});
