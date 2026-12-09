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
  CompanyInvite,
  ConnectionRequest,
  Setting,
  Counter,
  ActivityLog,
  EmailVerificationToken,
} = require('../src/models');
const { getTestEmailOutbox, clearTestEmailOutbox } = require('../src/services/emailService');

let app;
let envConfig;

const PASS = 'Phase9SecurePass!2026';

async function registerVerifyOnboardAdmin({ fullName, email, companyName, city = 'Ahmedabad' }) {
  await request(app).post('/api/auth/register/company-admin').send({
    fullName,
    email,
    password: PASS,
    confirmPassword: PASS,
    termsAccepted: true,
  });
  const tok = getTestEmailOutbox().pop().rawToken;
  await request(app).post('/api/auth/email/verify').send({ token: tok });
  const loginRes = await request(app).post('/api/auth/login').send({ email, password: PASS });
  const accessToken = loginRes.body.data.token;
  const onbRes = await request(app)
    .post('/api/onboarding/company')
    .set('Authorization', `Bearer ${accessToken}`)
    .send({ companyName, businessCategory: 'Electronics', city, state: 'Gujarat', country: 'India' });
  const refreshLogin = await request(app).post('/api/auth/login').send({ email, password: PASS });
  return {
    token: refreshLogin.body.data.token,
    companyId: onbRes.body.data.company.id,
    publicCompanyId: onbRes.body.data.company.publicCompanyId,
  };
}

async function registerVerifyStaff({ fullName, email }) {
  await request(app).post('/api/auth/register/staff').send({
    fullName,
    email,
    password: PASS,
    confirmPassword: PASS,
    termsAccepted: true,
  });
  const tok = getTestEmailOutbox().pop().rawToken;
  await request(app).post('/api/auth/email/verify').send({ token: tok });
  const loginRes = await request(app).post('/api/auth/login').send({ email, password: PASS });
  return {
    token: loginRes.body.data.token,
    userId: loginRes.body.data.user.id,
  };
}

describe('InventIQ 3.0 Phase 9 Company Connection ID System', () => {
  beforeAll(async () => {
    envConfig = loadEnvConfig();
    await connectDB(envConfig.mongoUri);
    await Promise.all([
      User.syncIndexes(),
      Company.syncIndexes(),
      Membership.syncIndexes(),
      CompanyInvite.syncIndexes(),
      ConnectionRequest.syncIndexes(),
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
    await Promise.all([
      User.deleteMany({}),
      Session.deleteMany({}),
      Company.deleteMany({}),
      Membership.deleteMany({}),
      CompanyInvite.deleteMany({}),
      ConnectionRequest.deleteMany({}),
      Setting.deleteMany({}),
      Counter.deleteMany({}),
      ActivityLog.deleteMany({}),
      EmailVerificationToken.deleteMany({}),
    ]);

    await Setting.create({
      companyId: new mongoose.Types.ObjectId(),
      businessName: 'Phase 9 Test Settings',
      minPasswordLength: 8,
      maxLoginAttempts: 5,
      sessionTimeoutMinutes: 60,
    });
  });

  it('generates, masks, rotates, revokes Connection IDs and enforces Staff lookup isolation & security', async () => {
    const adminA = await registerVerifyOnboardAdmin({
      fullName: 'Admin Alpha',
      email: 'admin.a.p9@inventiq-synth.test',
      companyName: 'Alpha Electronics',
      city: 'Surat',
    });
    const adminB = await registerVerifyOnboardAdmin({
      fullName: 'Admin Beta',
      email: 'admin.b.p9@inventiq-synth.test',
      companyName: 'Beta Mobiles',
      city: 'Pune',
    });
    const staff = await registerVerifyStaff({
      fullName: 'Staff Riya',
      email: 'staff.p9@inventiq-synth.test',
    });

    // Staff cannot generate Connection ID
    const staffGen = await request(app)
      .post('/api/company/connection-id/generate')
      .set('Authorization', `Bearer ${staff.token}`)
      .send({});
    expect(staffGen.status).toBe(403);

    // Company A generates Connection ID
    const genA = await request(app)
      .post('/api/company/connection-id/generate')
      .set('Authorization', `Bearer ${adminA.token}`)
      .send({});
    expect(genA.status).toBe(201);
    expect(genA.headers['cache-control']).toContain('no-store');
    const codeA1 = genA.body.data.connectionCode;
    expect(codeA1).toMatch(/^IQ-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    expect(codeA1).not.toBe(adminA.companyId);
    expect(codeA1).not.toBe(adminA.publicCompanyId);

    // Duplicate generate rejected while active
    const dupGen = await request(app)
      .post('/api/company/connection-id/generate')
      .set('Authorization', `Bearer ${adminA.token}`)
      .send({});
    expect(dupGen.status).toBe(409);
    expect(dupGen.body.code).toBe('ACTIVE_CONNECTION_ID_EXISTS');

    // GET returns masked hint only, never plaintext code
    const getA = await request(app)
      .get('/api/company/connection-id')
      .set('Authorization', `Bearer ${adminA.token}`);
    expect(getA.status).toBe(200);
    expect(getA.body.data.hasActiveCode).toBe(true);
    expect(getA.body.data.activeInvite.codeHint).toContain('IQ-****');
    expect(JSON.stringify(getA.body)).not.toContain(codeA1);

    // Company B generates its own independent code
    const genB = await request(app)
      .post('/api/company/connection-id/generate')
      .set('Authorization', `Bearer ${adminB.token}`)
      .send({});
    expect(genB.status).toBe(201);
    const codeB = genB.body.data.connectionCode;

    // Invalid code rejected generically
    const badLookup = await request(app)
      .post('/api/connections/lookup')
      .set('Authorization', `Bearer ${staff.token}`)
      .send({ connectionCode: 'IQ-AAAA-BBBB-CCCC-DDDD' });
    expect(badLookup.status).toBe(404);
    expect(badLookup.body.code).toBe('INVALID_CONNECTION_ID');

    // Valid code normalized (lowercase, no hyphens) returns minimal preview and leaves Staff unconnected
    const normalizedInput = codeA1.toLowerCase().replace(/-/g, '');
    const okLookup = await request(app)
      .post('/api/connections/lookup')
      .set('Authorization', `Bearer ${staff.token}`)
      .send({ connectionCode: normalizedInput });
    expect(okLookup.status).toBe(200);
    expect(okLookup.body.data.connected).toBe(false);
    expect(okLookup.body.data.companyPreview.companyName).toBe('Alpha Electronics');
    expect(okLookup.body.data.companyPreview.companyId).toBeUndefined();
    expect(await Membership.countDocuments({ userId: staff.userId })).toBe(0);

    // Simulate pending ConnectionRequest linked to codeA1; rotation must expire it atomically
    const inviteA1 = await CompanyInvite.findOne({ companyId: adminA.companyId, status: 'active' });
    await ConnectionRequest.create({
      companyId: adminA.companyId,
      requesterUserId: staff.userId,
      companyInviteId: inviteA1._id,
      status: 'pending',
      expiresAt: new Date(Date.now() + 86400000),
    });

    const rotA = await request(app)
      .post('/api/company/connection-id/rotate')
      .set('Authorization', `Bearer ${adminA.token}`)
      .send({});
    expect(rotA.status).toBe(200);
    const codeA2 = rotA.body.data.connectionCode;
    expect(codeA2).not.toBe(codeA1);
    expect(rotA.body.data.expiredPendingRequestsCount).toBe(1);

    const expiredReq = await ConnectionRequest.findOne({ companyInviteId: inviteA1._id }).lean();
    expect(expiredReq.status).toBe('expired');

    // Old codeA1 is now invalid; new codeA2 works; Company B's codeB is unaffected
    const oldLookup = await request(app)
      .post('/api/connections/lookup')
      .set('Authorization', `Bearer ${staff.token}`)
      .send({ connectionCode: codeA1 });
    expect(oldLookup.status).toBe(404);

    const newLookup = await request(app)
      .post('/api/connections/lookup')
      .set('Authorization', `Bearer ${staff.token}`)
      .send({ connectionCode: codeA2 });
    expect(newLookup.status).toBe(200);

    const bLookup = await request(app)
      .post('/api/connections/lookup')
      .set('Authorization', `Bearer ${staff.token}`)
      .send({ connectionCode: codeB });
    expect(bLookup.status).toBe(200);
    expect(bLookup.body.data.companyPreview.companyName).toBe('Beta Mobiles');

    // Revoke Company A's Connection ID
    const revA = await request(app)
      .post('/api/company/connection-id/revoke')
      .set('Authorization', `Bearer ${adminA.token}`);
    expect(revA.status).toBe(200);

    const revLookup = await request(app)
      .post('/api/connections/lookup')
      .set('Authorization', `Bearer ${staff.token}`)
      .send({ connectionCode: codeA2 });
    expect(revLookup.status).toBe(404);

    // Company B remains active
    const bStillOk = await request(app)
      .post('/api/connections/lookup')
      .set('Authorization', `Bearer ${staff.token}`)
      .send({ connectionCode: codeB });
    expect(bStillOk.status).toBe(200);

    // Audit logs never contain raw codes
    const logs = JSON.stringify(await ActivityLog.find({}).lean());
    expect(logs).not.toContain(codeA1);
    expect(logs).not.toContain(codeA2);
    expect(logs).not.toContain(codeB);

    // Concurrent Connection ID generate race: only 1 succeeds
    const adminC = await registerVerifyOnboardAdmin({
      fullName: 'Admin Gamma',
      email: 'admin.c.p9@inventiq-synth.test',
      companyName: 'Gamma Co',
    });
    const [g1, g2] = await Promise.all([
      request(app).post('/api/company/connection-id/generate').set('Authorization', `Bearer ${adminC.token}`).send({}),
      request(app).post('/api/company/connection-id/generate').set('Authorization', `Bearer ${adminC.token}`).send({}),
    ]);
    expect([g1.status, g2.status].sort()).toEqual([201, 409]);
  });

  it('enforces lookup rate limiting when enabled', async () => {
    const staff = await registerVerifyStaff({
      fullName: 'Rate Limit Staff',
      email: 'rl.p9@inventiq-synth.test',
    });

    process.env.INVENTIQ_TEST_LOOKUP_RATELIMIT = 'true';
    try {
      const rlApp = createApp(envConfig);
      let hit429 = false;
      for (let i = 0; i < 12; i++) {
        const res = await request(rlApp)
          .post('/api/connections/lookup')
          .set('Authorization', `Bearer ${staff.token}`)
          .send({ connectionCode: 'IQ-AAAA-BBBB-CCCC-DDDD' });
        if (res.status === 429) {
          hit429 = true;
          break;
        }
      }
      expect(hit429).toBe(true);
    } finally {
      delete process.env.INVENTIQ_TEST_LOOKUP_RATELIMIT;
    }
  });
});
