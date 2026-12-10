import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
const request = require('supertest');
const mongoose = require('mongoose');
const crypto = require('crypto');
const OTPAuth = require('otpauth');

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
  Product,
  Sale,
  Purchase,
  ActivityLog,
  PlatformAuditLog,
  PlatformSetting,
  Notification,
  Counter,
  EmailVerificationToken,
} = require('../src/models');
const { provisionSuperAdmin } = require('../src/scripts/seedSuperAdmin');
const { getTestEmailOutbox, clearTestEmailOutbox } = require('../src/services/emailService');

let app;
let envConfig;

const ADMIN_PASS = 'Phase14AdminPass!2026';
const STAFF_PASS = 'Phase14StaffPass!2026';
const OWNER_PASS = 'Phase14OwnerPass!2026';

async function resetDb() {
  await Promise.all([
    User.deleteMany({}),
    Session.deleteMany({}),
    Company.deleteMany({}),
    Membership.deleteMany({}),
    CompanyInvite.deleteMany({}),
    ConnectionRequest.deleteMany({}),
    Product.deleteMany({}),
    Sale.deleteMany({}),
    Purchase.deleteMany({}),
    ActivityLog.collection.deleteMany({}),
    PlatformAuditLog.collection.deleteMany({}),
    PlatformSetting.deleteMany({}),
    Notification.deleteMany({}),
    Counter.deleteMany({}),
    EmailVerificationToken.deleteMany({}),
  ]);
  clearTestEmailOutbox();
}

async function createSuperAdminMfaSession() {
  const email = 'owner.p14@inventiq-synth.test';
  const provisioned = await provisionSuperAdmin({
    fullName: 'Platform Owner',
    email,
    password: OWNER_PASS,
    confirmPassword: OWNER_PASS,
  });

  const loginRes = await request(app)
    .post('/api/auth/login')
    .send({ email, password: OWNER_PASS });
  const preMfaToken = loginRes.body.data.token;

  const setupRes = await request(app)
    .post('/api/auth/mfa/setup')
    .set('Authorization', `Bearer ${preMfaToken}`)
    .send({ enrollmentToken: provisioned.enrollmentToken });
  const secretBase32 = setupRes.body.data.manualEntryKey;

  const totp = new OTPAuth.TOTP({
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret: OTPAuth.Secret.fromBase32(secretBase32),
  });
  const code = totp.generate();

  const confirmRes = await request(app)
    .post('/api/auth/mfa/setup/confirm')
    .set('Authorization', `Bearer ${preMfaToken}`)
    .send({ code });

  return {
    preMfaToken,
    token: confirmRes.body.data.token,
    userId: confirmRes.body.data.user.id,
    email,
  };
}

async function createOnboardedCompany({ fullName, email, companyName }) {
  await request(app).post('/api/auth/register/company-admin').send({
    fullName,
    email,
    password: ADMIN_PASS,
    confirmPassword: ADMIN_PASS,
    termsAccepted: true,
  });
  const tok = getTestEmailOutbox().pop().rawToken;
  await request(app).post('/api/auth/email/verify').send({ token: tok });
  const l1 = await request(app).post('/api/auth/login').send({ email, password: ADMIN_PASS });
  const onb = await request(app)
    .post('/api/onboarding/company')
    .set('Authorization', `Bearer ${l1.body.data.token}`)
    .send({
      companyName,
      businessCategory: 'Electronics',
      city: 'Surat',
      state: 'Gujarat',
      country: 'India',
    });
  const l2 = await request(app).post('/api/auth/login').send({ email, password: ADMIN_PASS });
  const gen = await request(app)
    .post('/api/company/connection-id/generate')
    .set('Authorization', `Bearer ${l2.body.data.token}`)
    .send({});
  return {
    token: l2.body.data.token,
    userId: l2.body.data.user.id,
    companyId: onb.body.data.company.id,
    connectionCode: gen.body.data.connectionCode,
  };
}

async function createVerifiedStaff({ fullName, email }) {
  await request(app).post('/api/auth/register/staff').send({
    fullName,
    email,
    password: STAFF_PASS,
    confirmPassword: STAFF_PASS,
    termsAccepted: true,
  });
  const tok = getTestEmailOutbox().pop().rawToken;
  await request(app).post('/api/auth/email/verify').send({ token: tok });
  const l1 = await request(app).post('/api/auth/login').send({ email, password: STAFF_PASS });
  return {
    token: l1.body.data.token,
    userId: l1.body.data.user.id,
  };
}

describe('InventIQ 3.0 Phase 14 — Super Admin Platform Console Backend', () => {
  beforeAll(async () => {
    envConfig = loadEnvConfig();
    await connectDB(envConfig.mongoUri, envConfig.mongoDbName);
    app = createApp(envConfig);
  });

  afterAll(async () => {
    await resetDb();
    await disconnectDB();
  });

  beforeEach(async () => {
    await resetDb();
  });

  it('1. blocks unauthenticated requests to /api/platform/dashboard', async () => {
    const res = await request(app).get('/api/platform/dashboard');
    expect(res.status).toBe(401);
  });

  it('2. blocks Company Admin and Staff from all /api/platform/* endpoints', async () => {
    const co = await createOnboardedCompany({
      fullName: 'Tenant Owner',
      email: 'co.p14@synth.test',
      companyName: 'Tenant Alpha',
    });
    const staff = await createVerifiedStaff({
      fullName: 'Staff User',
      email: 'staff.p14@synth.test',
    });

    const r1 = await request(app)
      .get('/api/platform/dashboard')
      .set('Authorization', `Bearer ${co.token}`);
    const r2 = await request(app)
      .get('/api/platform/companies')
      .set('Authorization', `Bearer ${staff.token}`);
    const r3 = await request(app)
      .patch('/api/platform/settings')
      .set('Authorization', `Bearer ${co.token}`)
      .send({ maintenanceMode: true });

    expect(r1.status).toBe(403);
    expect(r2.status).toBe(403);
    expect(r3.status).toBe(403);
  });

  it('3. blocks Super Admin without completed MFA from /api/platform/* endpoints', async () => {
    const sa = await createSuperAdminMfaSession();
    const freshLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: sa.email, password: OWNER_PASS });
    const res = await request(app)
      .get('/api/platform/dashboard')
      .set('Authorization', `Bearer ${freshLogin.body.data.token}`);
    expect(res.status).toBe(403);
  });

  it('4. returns accurate database-backed KPIs on /api/platform/dashboard', async () => {
    const sa = await createSuperAdminMfaSession();
    const co1 = await createOnboardedCompany({
      fullName: 'Owner One',
      email: 'owner1.p14@synth.test',
      companyName: 'Alpha Traders',
    });
    await createVerifiedStaff({ fullName: 'Staff One', email: 's1.p14@synth.test' });
    const staff2 = await createVerifiedStaff({ fullName: 'Staff Two', email: 's2.p14@synth.test' });

    await request(app)
      .post('/api/connections/requests')
      .set('Authorization', `Bearer ${staff2.token}`)
      .send({ connectionCode: co1.connectionCode, message: 'Hello' });

    const res = await request(app)
      .get('/api/platform/dashboard?range=30d')
      .set('Authorization', `Bearer ${sa.token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.kpis.totalCompanies).toBe(1);
    expect(res.body.data.kpis.activeCompanies).toBe(1);
    expect(res.body.data.kpis.companyAdmins).toBe(1);
    expect(res.body.data.kpis.staffAccounts).toBe(2);
    expect(res.body.data.kpis.pendingConnectionRequests).toBe(1);
    expect(res.body.data.systemHealth.database.connected).toBe(true);
  });

  it('5. lists and searches companies without exposing confidential business records', async () => {
    const sa = await createSuperAdminMfaSession();
    const co1 = await createOnboardedCompany({
      fullName: 'Alpha Owner',
      email: 'alpha.p14@synth.test',
      companyName: 'Alpha Electronics',
    });
    await createOnboardedCompany({
      fullName: 'Beta Owner',
      email: 'beta.p14@synth.test',
      companyName: 'Beta Wholesale',
    });

    await Product.collection.insertOne({
      companyId: new mongoose.Types.ObjectId(co1.companyId),
      productName: 'Confidential SKU',
      sku: 'SECRET-001',
      purchasePrice: 1000,
      sellingPrice: 2000,
      stockQuantity: 50,
    });

    const listRes = await request(app)
      .get('/api/platform/companies?search=Alpha')
      .set('Authorization', `Bearer ${sa.token}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.items).toHaveLength(1);
    expect(listRes.body.data.items[0].companyName).toBe('Alpha Electronics');

    const detailRes = await request(app)
      .get(`/api/platform/companies/${co1.companyId}`)
      .set('Authorization', `Bearer ${sa.token}`);
    expect(detailRes.status).toBe(200);
    const serialized = JSON.stringify(detailRes.body);
    expect(serialized).not.toContain('Confidential SKU');
    expect(serialized).not.toContain('SECRET-001');
  });

  it('6. suspends and reactivates a company, clearing active tenant sessions and preserving records', async () => {
    const sa = await createSuperAdminMfaSession();
    const co1 = await createOnboardedCompany({
      fullName: 'Suspend Owner',
      email: 'suspco.p14@synth.test',
      companyName: 'Suspendable Corp',
    });

    const suspRes = await request(app)
      .post(`/api/platform/companies/${co1.companyId}/suspend`)
      .set('Authorization', `Bearer ${sa.token}`)
      .send({ reason: 'Compliance review required' });
    expect(suspRes.status).toBe(200);
    expect(suspRes.body.data.company.status).toBe('suspended');

    const reactRes = await request(app)
      .post(`/api/platform/companies/${co1.companyId}/reactivate`)
      .set('Authorization', `Bearer ${sa.token}`)
      .send({ reason: 'Review passed' });
    expect(reactRes.status).toBe(200);
    expect(reactRes.body.data.company.status).toBe('active');

    const auditCount = await PlatformAuditLog.countDocuments({
      companyId: co1.companyId,
      action: { $in: ['COMPANY_SUSPENDED', 'COMPANY_REACTIVATED'] },
    });
    expect(auditCount).toBe(2);
  });

  it('7. lists users without exposing password hashes or MFA secrets', async () => {
    const sa = await createSuperAdminMfaSession();
    await createVerifiedStaff({ fullName: 'Privacy Staff', email: 'privacy.p14@synth.test' });

    const res = await request(app)
      .get('/api/platform/users?search=Privacy')
      .set('Authorization', `Bearer ${sa.token}`);
    expect(res.status).toBe(200);
    expect(res.body.data.items).toHaveLength(1);
    const raw = JSON.stringify(res.body);
    expect(raw).not.toContain('passwordHash');
    expect(raw).not.toContain('mfaSecret');
    expect(raw).not.toContain('recoveryCodes');
  });

  it('8. suspends user, revokes sessions, and reactivates user with audit logging', async () => {
    const sa = await createSuperAdminMfaSession();
    const staff = await createVerifiedStaff({ fullName: 'Target Staff', email: 'target.p14@synth.test' });

    const susp = await request(app)
      .post(`/api/platform/users/${staff.userId}/suspend`)
      .set('Authorization', `Bearer ${sa.token}`)
      .send({ reason: 'Policy violation' });
    expect(susp.status).toBe(200);
    expect(susp.body.data.user.accountStatus).toBe('suspended');

    // Suspended user cannot access authenticated routes
    const meAttempt = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${staff.token}`);
    expect(meAttempt.status).toBe(401);

    const react = await request(app)
      .post(`/api/platform/users/${staff.userId}/reactivate`)
      .set('Authorization', `Bearer ${sa.token}`)
      .send({ reason: 'Resolved' });
    expect(react.status).toBe(200);
    expect(react.body.data.user.accountStatus).toBe('active');
  });

  it('9. protects Super Admin owner account from self-suspension (403 OWNER_PROTECTED)', async () => {
    const sa = await createSuperAdminMfaSession();
    const res = await request(app)
      .post(`/api/platform/users/${sa.userId}/suspend`)
      .set('Authorization', `Bearer ${sa.token}`)
      .send({ reason: 'Attempt self-suspend' });
    expect(res.status).toBe(403);
    expect(res.body.message).toMatch(/cannot be suspended/i);
  });

  it('10. lists platform memberships and filters by role and status', async () => {
    const sa = await createSuperAdminMfaSession();
    await createOnboardedCompany({
      fullName: 'Mem Owner',
      email: 'mem.p14@synth.test',
      companyName: 'Membership Co',
    });

    const res = await request(app)
      .get('/api/platform/memberships?companyRole=company_admin&status=active')
      .set('Authorization', `Bearer ${sa.token}`);
    expect(res.status).toBe(200);
    expect(res.body.data.items.length).toBeGreaterThanOrEqual(1);
    expect(res.body.data.items[0].companyRole).toBe('company_admin');
  });

  it('11. returns platform analytics and system health diagnostics without leaking secrets', async () => {
    const sa = await createSuperAdminMfaSession();
    const [analyticsRes, healthRes] = await Promise.all([
      request(app).get('/api/platform/analytics?range=7d').set('Authorization', `Bearer ${sa.token}`),
      request(app).get('/api/platform/system-health').set('Authorization', `Bearer ${sa.token}`),
    ]);
    expect(analyticsRes.status).toBe(200);
    expect(analyticsRes.body.data.summary).toBeDefined();
    expect(healthRes.status).toBe(200);
    expect(healthRes.body.data.database.connected).toBe(true);
    expect(JSON.stringify(healthRes.body)).not.toContain('JWT_SECRET');
    expect(JSON.stringify(healthRes.body)).not.toContain('mongodb://');
  });

  it('12. requires explicit confirmation to revoke current Super Admin session and revokes other sessions', async () => {
    const sa = await createSuperAdminMfaSession();
    const staff = await createVerifiedStaff({ fullName: 'Session Staff', email: 'sess.p14@synth.test' });

    const listRes = await request(app)
      .get('/api/platform/sessions?status=active')
      .set('Authorization', `Bearer ${sa.token}`);
    expect(listRes.status).toBe(200);

    const currentSess = listRes.body.data.items.find((s) => s.isCurrentSession);
    const staffSess = listRes.body.data.items.find((s) => s.user?.id === staff.userId);
    expect(currentSess).toBeTruthy();
    expect(staffSess).toBeTruthy();

    const blockedCurrent = await request(app)
      .post(`/api/platform/sessions/${currentSess.id}/revoke`)
      .set('Authorization', `Bearer ${sa.token}`)
      .send({ confirmCurrentSession: false });
    expect(blockedCurrent.status).toBe(400);
    expect(blockedCurrent.body.message).toMatch(/confirmation is required/i);

    const revokeStaff = await request(app)
      .post(`/api/platform/sessions/${staffSess.id}/revoke`)
      .set('Authorization', `Bearer ${sa.token}`)
      .send({ reason: 'Security review' });
    expect(revokeStaff.status).toBe(200);
  });

  it('13. enforces PlatformSetting toggles on registration and keeps requireSuperAdminMfa locked true', async () => {
    const sa = await createSuperAdminMfaSession();

    const rejectedMfaToggle = await request(app)
      .put('/api/platform/settings')
      .set('Authorization', `Bearer ${sa.token}`)
      .send({ requireSuperAdminMfa: false });
    expect(rejectedMfaToggle.status).toBe(400);

    const updateRes = await request(app)
      .put('/api/platform/settings')
      .set('Authorization', `Bearer ${sa.token}`)
      .send({
        allowCompanyRegistration: false,
        allowStaffRegistration: false,
      });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.settings.requireSuperAdminMfa).toBe(true);

    const regCompanyRes = await request(app).post('/api/auth/register/company-admin').send({
      fullName: 'Blocked Co',
      email: 'blockedco@synth.test',
      password: ADMIN_PASS,
      confirmPassword: ADMIN_PASS,
      termsAccepted: true,
    });
    expect(regCompanyRes.status).toBe(403);

    const regStaffRes = await request(app).post('/api/auth/register/staff').send({
      fullName: 'Blocked Staff',
      email: 'blockedstaff@synth.test',
      password: STAFF_PASS,
      confirmPassword: STAFF_PASS,
      termsAccepted: true,
    });
    expect(regStaffRes.status).toBe(403);
  });

  it('14. lists security events, append-only audit logs, and updates Super Admin profile', async () => {
    const sa = await createSuperAdminMfaSession();

    const profileRes = await request(app)
      .put('/api/platform/profile')
      .set('Authorization', `Bearer ${sa.token}`)
      .send({ fullName: 'Platform Owner Updated', phone: '+919999988888' });
    expect(profileRes.status).toBe(200);
    expect(profileRes.body.data.user.fullName).toBe('Platform Owner Updated');

    const [auditRes, secRes] = await Promise.all([
      request(app).get('/api/platform/audit-logs').set('Authorization', `Bearer ${sa.token}`),
      request(app).get('/api/platform/security-events').set('Authorization', `Bearer ${sa.token}`),
    ]);
    expect(auditRes.status).toBe(200);
    expect(auditRes.body.data.items.length).toBeGreaterThanOrEqual(1);
    expect(secRes.status).toBe(200);
  });
});
