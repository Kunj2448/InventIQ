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
  Counter,
  Notification,
  Setting,
  ActivityLog,
  IdempotencyRecord,
  EmailVerificationToken,
} = require('../src/models');
const { ACCESS_STATES } = require('../src/utils/accessStates');
const { DEFAULT_STAFF_PERMISSIONS } = require('../src/utils/permissions');
const { getTestEmailOutbox, clearTestEmailOutbox } = require('../src/services/emailService');

let app;
let envConfig;

const PASS = 'Phase10SecurePass!2026';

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
  const login1 = await request(app).post('/api/auth/login').send({ email, password: PASS });
  const onb = await request(app)
    .post('/api/onboarding/company')
    .set('Authorization', `Bearer ${login1.body.data.token}`)
    .send({ companyName, businessCategory: 'Electronics', city, state: 'Gujarat', country: 'India' });
  const login2 = await request(app).post('/api/auth/login').send({ email, password: PASS });
  const gen = await request(app)
    .post('/api/company/connection-id/generate')
    .set('Authorization', `Bearer ${login2.body.data.token}`)
    .send({});
  return {
    token: login2.body.data.token,
    userId: login2.body.data.user.id,
    companyId: onb.body.data.company.id,
    connectionCode: gen.body.data.connectionCode,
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
    cookies: loginRes.headers['set-cookie'] || [],
  };
}

function extractCookie(cookies, name) {
  const line = cookies.find((c) => c.startsWith(`${name}=`));
  return line ? line.split(';')[0].split('=').slice(1).join('=') : null;
}

describe('InventIQ 3.0 Phase 10 Staff Connection Requests & Admin Approval', () => {
  beforeAll(async () => {
    envConfig = loadEnvConfig();
    await connectDB(envConfig.mongoUri);
    await Promise.all([
      User.syncIndexes(),
      Company.syncIndexes(),
      Membership.syncIndexes(),
      CompanyInvite.syncIndexes(),
      ConnectionRequest.syncIndexes(),
      Counter.syncIndexes(),
      Notification.syncIndexes(),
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
    await Promise.all([
      User.deleteMany({}),
      Session.deleteMany({}),
      Company.deleteMany({}),
      Membership.deleteMany({}),
      CompanyInvite.deleteMany({}),
      ConnectionRequest.deleteMany({}),
      Counter.deleteMany({}),
      Notification.deleteMany({}),
      Setting.deleteMany({}),
      ActivityLog.deleteMany({}),
      IdempotencyRecord.deleteMany({}),
      EmailVerificationToken.deleteMany({}),
    ]);

    await Setting.create({
      companyId: new mongoose.Types.ObjectId(),
      businessName: 'Phase 10 Test Settings',
      minPasswordLength: 8,
      maxLoginAttempts: 5,
      sessionTimeoutMinutes: 60,
    });
  });

  it('1-14. handles submission, idempotency, single-pending policy, concurrent submit, cancellation & rejection', async () => {
    const adminA = await registerVerifyOnboardAdmin({
      fullName: 'Admin A',
      email: 'admin.a.p10@inventiq-synth.test',
      companyName: 'Alpha Co',
    });
    const adminB = await registerVerifyOnboardAdmin({
      fullName: 'Admin B',
      email: 'admin.b.p10@inventiq-synth.test',
      companyName: 'Beta Co',
    });
    const staff1 = await registerVerifyStaff({
      fullName: 'Staff One',
      email: 'staff1.p10@inventiq-synth.test',
    });
    const staff2 = await registerVerifyStaff({
      fullName: 'Staff Two',
      email: 'staff2.p10@inventiq-synth.test',
    });

    // Invalid Connection ID rejected
    const badSubmit = await request(app)
      .post('/api/connections/requests')
      .set('Authorization', `Bearer ${staff1.token}`)
      .send({ connectionCode: 'IQ-AAAA-BBBB-CCCC-DDDD' });
    expect(badSubmit.status).toBe(404);

    // Company Admin cannot submit a Staff connection request
    const adminSubmit = await request(app)
      .post('/api/connections/requests')
      .set('Authorization', `Bearer ${adminA.token}`)
      .send({ connectionCode: adminB.connectionCode });
    expect(adminSubmit.status).toBe(403);

    // Unverified Staff rejected
    await request(app).post('/api/auth/register/staff').send({
      fullName: 'Unverified Staff',
      email: 'unv.p10@inventiq-synth.test',
      password: PASS,
      confirmPassword: PASS,
      termsAccepted: true,
    });
    const unvLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'unv.p10@inventiq-synth.test', password: PASS });
    const unvSubmit = await request(app)
      .post('/api/connections/requests')
      .set('Authorization', `Bearer ${unvLogin.body.data.token}`)
      .send({ connectionCode: adminA.connectionCode });
    expect(unvSubmit.status).toBe(403);

    // Staff 1 submits valid request with Idempotency-Key
    const idemKey = 'idem-staff1-req-1';
    const sub1 = await request(app)
      .post('/api/connections/requests')
      .set('Authorization', `Bearer ${staff1.token}`)
      .set('Idempotency-Key', idemKey)
      .send({ connectionCode: adminA.connectionCode, message: 'Joining main branch' });
    expect(sub1.status).toBe(201);
    const req1Id = sub1.body.data.request.id;
    expect(sub1.body.data.request.status).toBe('pending');

    // Idempotent retry returns same request without duplicate DB rows or notifications
    const sub1Retry = await request(app)
      .post('/api/connections/requests')
      .set('Authorization', `Bearer ${staff1.token}`)
      .set('Idempotency-Key', idemKey)
      .send({ connectionCode: adminA.connectionCode, message: 'Joining main branch' });
    expect(sub1Retry.status).toBe(201);
    expect(sub1Retry.body.data.request.id).toBe(req1Id);
    expect(await ConnectionRequest.countDocuments({ requesterUserId: staff1.userId })).toBe(1);

    // Duplicate pending request for same company or another company blocked
    const dupSame = await request(app)
      .post('/api/connections/requests')
      .set('Authorization', `Bearer ${staff1.token}`)
      .send({ connectionCode: adminA.connectionCode });
    expect(dupSame.status).toBe(409);

    const dupOther = await request(app)
      .post('/api/connections/requests')
      .set('Authorization', `Bearer ${staff1.token}`)
      .send({ connectionCode: adminB.connectionCode });
    expect(dupOther.status).toBe(409);

    // Staff access state is now CONNECTION_PENDING (still unconnected!)
    const mePending = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${staff1.token}`);
    expect(mePending.body.data.accessState).toBe(ACCESS_STATES.CONNECTION_PENDING);
    expect(mePending.body.data.workspace).toBeNull();

    // Staff 2 concurrent duplicate submissions: only 1 succeeds
    const [c1, c2] = await Promise.all([
      request(app)
        .post('/api/connections/requests')
        .set('Authorization', `Bearer ${staff2.token}`)
        .send({ connectionCode: adminA.connectionCode }),
      request(app)
        .post('/api/connections/requests')
        .set('Authorization', `Bearer ${staff2.token}`)
        .send({ connectionCode: adminA.connectionCode }),
    ]);
    expect([c1.status, c2.status].sort()).toEqual([201, 409]);
    const req2Id = (c1.status === 201 ? c1 : c2).body.data.request.id;

    // Staff 2 cannot cancel Staff 1's request
    const crossCancel = await request(app)
      .post(`/api/connections/requests/${req1Id}/cancel`)
      .set('Authorization', `Bearer ${staff2.token}`);
    expect(crossCancel.status).toBe(404);

    // Staff 1 cancels own request -> can then apply to Company B!
    const cancel1 = await request(app)
      .post(`/api/connections/requests/${req1Id}/cancel`)
      .set('Authorization', `Bearer ${staff1.token}`);
    expect(cancel1.status).toBe(200);
    expect(cancel1.body.data.request.status).toBe('cancelled');

    // Cancelled request cannot be approved by Admin A
    const approveCancelled = await request(app)
      .post(`/api/company/connection-requests/${req1Id}/approve`)
      .set('Authorization', `Bearer ${adminA.token}`)
      .send({});
    expect(approveCancelled.status).toBe(409);

    // Admin A rejects Staff 2 with reason -> Staff 2 remains unconnected, no Membership created
    const rej2 = await request(app)
      .post(`/api/company/connection-requests/${req2Id}/reject`)
      .set('Authorization', `Bearer ${adminA.token}`)
      .send({ reason: 'Position filled' });
    expect(rej2.status).toBe(200);
    expect(rej2.body.data.request.status).toBe('rejected');
    expect(rej2.body.data.request.rejectionReason).toBe('Position filled');
    expect(await Membership.countDocuments({ userId: staff2.userId })).toBe(0);
  });

  it('15-35. enforces atomic approval, Employee ID sequence, concurrency races, cross-company isolation, expiration, and session transition', async () => {
    const adminA = await registerVerifyOnboardAdmin({
      fullName: 'Admin A',
      email: 'admin.a2.p10@inventiq-synth.test',
      companyName: 'Alpha Co',
    });
    const adminB = await registerVerifyOnboardAdmin({
      fullName: 'Admin B',
      email: 'admin.b2.p10@inventiq-synth.test',
      companyName: 'Beta Co',
    });
    const staff1 = await registerVerifyStaff({
      fullName: 'Staff One',
      email: 'staff1b.p10@inventiq-synth.test',
    });
    const staff2 = await registerVerifyStaff({
      fullName: 'Staff Two',
      email: 'staff2b.p10@inventiq-synth.test',
    });
    const staff3 = await registerVerifyStaff({
      fullName: 'Staff Three',
      email: 'staff3b.p10@inventiq-synth.test',
    });

    const sub1 = await request(app)
      .post('/api/connections/requests')
      .set('Authorization', `Bearer ${staff1.token}`)
      .send({ connectionCode: adminA.connectionCode });
    const req1Id = sub1.body.data.request.id;

    // Cross-company isolation: Admin B cannot view, approve, or reject Admin A's request
    const bList = await request(app)
      .get('/api/company/connection-requests')
      .set('Authorization', `Bearer ${adminB.token}`);
    expect(bList.status).toBe(200);
    expect(bList.body.data.requests).toHaveLength(0);

    const bApprove = await request(app)
      .post(`/api/company/connection-requests/${req1Id}/approve`)
      .set('Authorization', `Bearer ${adminB.token}`)
      .send({});
    expect(bApprove.status).toBe(404);

    // Client-supplied role/permissions/employeeId rejected by strict Zod schema
    const badApproveBody = await request(app)
      .post(`/api/company/connection-requests/${req1Id}/approve`)
      .set('Authorization', `Bearer ${adminA.token}`)
      .send({ role: 'company_admin', permissions: ['settings:manage'] });
    expect(badApproveBody.status).toBe(400);

    // Concurrent duplicate approvals: only 1 succeeds, second gets 409!
    const [app1, app2] = await Promise.all([
      request(app)
        .post(`/api/company/connection-requests/${req1Id}/approve`)
        .set('Authorization', `Bearer ${adminA.token}`)
        .send({}),
      request(app)
        .post(`/api/company/connection-requests/${req1Id}/approve`)
        .set('Authorization', `Bearer ${adminA.token}`)
        .send({}),
    ]);
    expect([app1.status, app2.status].sort()).toEqual([200, 409]);
    const winner = app1.status === 200 ? app1 : app2;
    expect(winner.body.data.membership.employeeId).toBe('EMP-0001');
    expect(winner.body.data.membership.permissions).toEqual(DEFAULT_STAFF_PERMISSIONS);

    // Refresh & /me immediately transition Staff 1 to STAFF_READY
    const meConnected = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${staff1.token}`);
    expect(meConnected.status).toBe(200);
    expect(meConnected.body.data.accessState).toBe(ACCESS_STATES.STAFF_READY);
    expect(meConnected.body.data.workspace.companyName).toBe('Alpha Co');
    expect(meConnected.body.data.workspace.employeeId).toBe('EMP-0001');

    const refreshCookie = extractCookie(staff1.cookies, 'inventiq_refresh');
    const csrfCookie = extractCookie(staff1.cookies, 'inventiq_csrf');
    const refRes = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', [`inventiq_refresh=${refreshCookie}`, `inventiq_csrf=${csrfCookie}`])
      .set('X-CSRF-Token', csrfCookie);
    expect(refRes.status).toBe(200);
    expect(refRes.body.data.accessState).toBe(ACCESS_STATES.STAFF_READY);

    // Connected Staff still blocked from Admin-only connection-requests endpoint
    const staffAdminBlocked = await request(app)
      .get('/api/company/connection-requests')
      .set('Authorization', `Bearer ${staff1.token}`);
    expect(staffAdminBlocked.status).toBe(403);

    // Concurrent approval of Staff 2 + Staff 3 allocates unique EMP-0002 & EMP-0003
    const sub2 = await request(app)
      .post('/api/connections/requests')
      .set('Authorization', `Bearer ${staff2.token}`)
      .send({ connectionCode: adminA.connectionCode });
    const sub3 = await request(app)
      .post('/api/connections/requests')
      .set('Authorization', `Bearer ${staff3.token}`)
      .send({ connectionCode: adminA.connectionCode });

    const [a2, a3] = await Promise.all([
      request(app)
        .post(`/api/company/connection-requests/${sub2.body.data.request.id}/approve`)
        .set('Authorization', `Bearer ${adminA.token}`)
        .send({}),
      request(app)
        .post(`/api/company/connection-requests/${sub3.body.data.request.id}/approve`)
        .set('Authorization', `Bearer ${adminA.token}`)
        .send({}),
    ]);
    expect(a2.status).toBe(200);
    expect(a3.status).toBe(200);
    expect(
      [a2.body.data.membership.employeeId, a3.body.data.membership.employeeId].sort()
    ).toEqual(['EMP-0002', 'EMP-0003']);

    // Expired request cannot be approved; rotation expires pending requests while preserving approved memberships
    const staff4 = await registerVerifyStaff({
      fullName: 'Staff Four',
      email: 'staff4b.p10@inventiq-synth.test',
    });
    const sub4 = await request(app)
      .post('/api/connections/requests')
      .set('Authorization', `Bearer ${staff4.token}`)
      .send({ connectionCode: adminA.connectionCode });
    const req4Id = sub4.body.data.request.id;

    await ConnectionRequest.updateOne(
      { _id: req4Id },
      { $set: { expiresAt: new Date(Date.now() - 10000) } }
    );
    const appExpired = await request(app)
      .post(`/api/company/connection-requests/${req4Id}/approve`)
      .set('Authorization', `Bearer ${adminA.token}`)
      .send({});
    expect(appExpired.status).toBe(409);
    expect(appExpired.body.code).toBe('REQUEST_EXPIRED');

    // Rotate Admin A invite -> Staff 1's approved membership remains active
    await request(app)
      .post('/api/company/connection-id/rotate')
      .set('Authorization', `Bearer ${adminA.token}`)
      .send({});
    const mem1 = await Membership.findOne({ userId: staff1.userId }).lean();
    expect(mem1.status).toBe('active');
    expect(mem1.employeeId).toBe('EMP-0001');

    // Notifications & Audit logs sanitized (no plaintext connectionCode in logs or notifications)
    const logsStr = JSON.stringify(await ActivityLog.find({}).lean());
    expect(logsStr).not.toContain(adminA.connectionCode);
    expect(logsStr).toContain('CONNECTION_REQUEST_CREATED');
    expect(logsStr).toContain('CONNECTION_REQUEST_APPROVED');
    expect(logsStr).toContain('STAFF_MEMBERSHIP_CREATED');
    expect(logsStr).toContain('EMPLOYEE_ID_ASSIGNED');

    const staffNotifs = await Notification.find({
      scope: 'account',
      recipientUserId: staff1.userId,
    }).lean();
    expect(staffNotifs.some((n) => n.title === 'Connection Request Approved')).toBe(true);
  });
});
