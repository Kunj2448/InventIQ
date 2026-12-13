import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import crypto from 'crypto';
import mongoose from 'mongoose';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const { loadEnvConfig } = require('../src/config/env');
const { createApp } = require('../src/app');
const { User, Company, Membership, Setting, CompanyInvite } = require('../src/models');
const { hashRecoveryCode } = require('../src/utils/recoveryCodes');

describe('InventIQ 3.0 — Email-Free Authentication & Recovery Codes', () => {
  let app;
  const PASS = 'StrongEmailFree!2026';
  const PASS_NEW = 'RotatedEmailFree!2026';

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.INVENTIQ_RUNTIME_ARCHITECTURE = 'v3';
    process.env.JWT_SECRET = 'email-free-test-jwt-secret-min-32-chars!!';
    process.env.JWT_REFRESH_SECRET = 'email-free-test-refresh-min-32-chars!!';
    process.env.MONGODB_URI = 'mongodb://127.0.0.1:27018/inventiq_v3_test?replicaSet=rs0';
    await mongoose.connect(process.env.MONGODB_URI);
    app = createApp();
  });

  beforeEach(async () => {
    const db = mongoose.connection.db;
    const cols = await db.listCollections().toArray();
    for (const c of cols) {
      await db.collection(c.name).deleteMany({});
    }
  });

  afterAll(async () => {
    const db = mongoose.connection.db;
    const cols = await db.listCollections().toArray();
    for (const c of cols) {
      await db.collection(c.name).deleteMany({});
    }
    await mongoose.disconnect();
  });

  it('1. loads production env config without EMAIL_TRANSPORT, BREVO_API_KEY, or EMAIL_FROM_ADDRESS', () => {
    const saved = {
      NODE_ENV: process.env.NODE_ENV,
      APP_ENV: process.env.APP_ENV,
      MONGODB_URI: process.env.MONGODB_URI,
      JWT_SECRET: process.env.JWT_SECRET,
      MFA_ENCRYPTION_KEY: process.env.MFA_ENCRYPTION_KEY,
      CLIENT_URL: process.env.CLIENT_URL,
      EMAIL_TRANSPORT: process.env.EMAIL_TRANSPORT,
      BREVO_API_KEY: process.env.BREVO_API_KEY,
    };
    try {
      process.env.NODE_ENV = 'production';
      process.env.APP_ENV = 'production';
      process.env.MONGODB_URI = 'mongodb+srv://inventiq_app:pass@cluster.mongodb.net/inventiq?retryWrites=true&w=majority';
      process.env.JWT_SECRET = 'prod-strong-jwt-secret-at-least-32-characters-long';
      process.env.MFA_ENCRYPTION_KEY = 'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90';
      process.env.CLIENT_URL = 'https://inventiq-5gk1.onrender.com';
      delete process.env.EMAIL_TRANSPORT;
      delete process.env.BREVO_API_KEY;
      const cfg = loadEnvConfig();
      expect(cfg.isLiveProduction).toBe(true);
    } finally {
      Object.entries(saved).forEach(([k, v]) => {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      });
    }
  });

  it('2. registers Company Admin with inline company workspace, owner membership, settings, connection ID, and hashed recovery codes', async () => {
    const res = await request(app).post('/api/auth/register/company-admin').send({
      fullName: 'Inline Owner',
      email: 'inline.owner@inventiq.test',
      phone: '9876500001',
      password: PASS,
      confirmPassword: PASS,
      termsAccepted: true,
      companyName: 'Inline Retail Pvt Ltd',
      businessCategory: 'Electronics',
      city: 'Ahmedabad',
      state: 'Gujarat',
      country: 'India',
    });
    expect(res.status).toBe(201);
    expect(res.body.data.emailVerificationRequired).toBe(false);
    expect(res.body.data.company.companyName).toBe('Inline Retail Pvt Ltd');
    expect(res.body.data.connectionCode).toMatch(/^IQ-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    expect(res.body.data.recoveryCodes).toHaveLength(8);

    const userDoc = await User.findOne({ email: 'inline.owner@inventiq.test' })
      .select('+passwordRecoveryCodeHashes')
      .lean();
    expect(userDoc.emailVerifiedAt).toBeNull();
    expect(userDoc.passwordRecoveryCodeHashes).toHaveLength(8);
    expect(userDoc.passwordRecoveryCodeHashes[0]).toBe(hashRecoveryCode(res.body.data.recoveryCodes[0]));
    expect(await Company.countDocuments({ ownerUserId: userDoc._id })).toBe(1);
    expect(await Membership.countDocuments({ userId: userDoc._id, employeeId: 'OWN-0001' })).toBe(1);
    expect(await Setting.countDocuments({ companyId: res.body.data.company.id })).toBe(1);
    expect(await CompanyInvite.countDocuments({ companyId: res.body.data.company.id })).toBe(1);

    // Immediate login goes straight to COMPANY_ADMIN_READY
    const loginRes = await request(app).post('/api/auth/login').send({
      email: 'inline.owner@inventiq.test',
      password: PASS,
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.data.accessState).toBe('COMPANY_ADMIN_READY');
  });

  it('3. enforces atomic single-use recovery code under concurrent requests and regenerates with password reauth', async () => {
    const reg = await request(app).post('/api/auth/register/staff').send({
      fullName: 'Staff User',
      email: 'staff.rec@inventiq.test',
      password: PASS,
      confirmPassword: PASS,
      termsAccepted: true,
    });
    expect(reg.status).toBe(201);
    const code1 = reg.body.data.recoveryCodes[0];
    const code2 = reg.body.data.recoveryCodes[1];

    // Concurrent recovery using code1: only one succeeds
    const [r1, r2] = await Promise.all([
      request(app).post('/api/auth/recover-password').send({
        email: 'staff.rec@inventiq.test',
        recoveryCode: code1,
        newPassword: PASS_NEW,
        confirmPassword: PASS_NEW,
      }),
      request(app).post('/api/auth/recover-password').send({
        email: 'staff.rec@inventiq.test',
        recoveryCode: code1,
        newPassword: PASS_NEW,
        confirmPassword: PASS_NEW,
      }),
    ]);
    expect([r1.status, r2.status].sort()).toEqual([200, 400]);

    // Login with new password and regenerate recovery codes
    const login = await request(app).post('/api/auth/login').send({
      email: 'staff.rec@inventiq.test',
      password: PASS_NEW,
    });
    expect(login.status).toBe(200);
    const token = login.body.data.token;

    const regenFail = await request(app)
      .post('/api/auth/recovery-codes/regenerate')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: 'wrong-password' });
    expect(regenFail.status).toBe(401);

    const regenOk = await request(app)
      .post('/api/auth/recovery-codes/regenerate')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: PASS_NEW });
    expect(regenOk.status).toBe(200);
    expect(regenOk.body.data.recoveryCodes).toHaveLength(8);

    // Old unused code2 is now invalidated
    const oldCodeUse = await request(app).post('/api/auth/recover-password').send({
      email: 'staff.rec@inventiq.test',
      recoveryCode: code2,
      newPassword: PASS,
      confirmPassword: PASS,
    });
    expect(oldCodeUse.status).toBe(400);
  });

  it('4. returns 404 for obsolete email verification and email password reset endpoints', async () => {
    for (const ep of [
      '/api/auth/email/verify',
      '/api/auth/email/resend',
      '/api/auth/forgot-password',
      '/api/auth/reset-password',
    ]) {
      const res = await request(app).post(ep).send({});
      expect(res.status).toBe(404);
    }
  });

  it('5. tracks invalid password recovery attempts atomically under concurrency and locks account', async () => {
    const reg = await request(app).post('/api/auth/register/staff').send({
      fullName: 'Staff Lock User',
      email: 'staff.rec.lock@inventiq.test',
      password: PASS,
      confirmPassword: PASS,
      termsAccepted: true,
    });
    expect(reg.status).toBe(201);

    const attempts = await Promise.all(
      Array.from({ length: 5 }, () =>
        request(app).post('/api/auth/recover-password').send({
          email: 'staff.rec.lock@inventiq.test',
          recoveryCode: '0000-0000-0000-0000',
          newPassword: PASS_NEW,
          confirmPassword: PASS_NEW,
        })
      )
    );
    attempts.forEach((res) => expect(res.status).toBe(400));

    const lockedRes = await request(app).post('/api/auth/recover-password').send({
      email: 'staff.rec.lock@inventiq.test',
      recoveryCode: '0000-0000-0000-0000',
      newPassword: PASS_NEW,
      confirmPassword: PASS_NEW,
    });
    expect(lockedRes.status).toBe(429);
    const User = require('../src/models/User');
    const lockedUser = await User.findOne({ email: 'staff.rec.lock@inventiq.test' })
      .select('+passwordRecoveryLockUntil')
      .lean();
    expect(lockedUser.passwordRecoveryLockUntil).toBeTruthy();
  });
});
