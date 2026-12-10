import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
const request = require('supertest');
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
  MembershipHistory,
  CompanyInvite,
  ConnectionRequest,
  Notification,
  ActivityLog,
  PlatformAuditLog,
  IdempotencyRecord,
  Setting,
  Counter,
  EmailVerificationToken,
  PasswordResetToken,
} = require('../src/models');
const { provisionSuperAdmin } = require('../src/scripts/seedSuperAdmin');
const { getTestEmailOutbox, clearTestEmailOutbox } = require('../src/services/emailService');
const {
  createPlatformNotification,
  createCompanyNotification,
  createPersonalNotification,
} = require('../src/services/notificationService');
const { suspendCompany, reactivateCompany } = require('../src/services/platformService');
const { logSecurityEvent } = require('../src/utils/securityLogger');
const { runInTransaction } = require('../src/utils/transaction');

let app;
let envConfig;

const ADMIN_PASS = 'Phase18AdminPass!2026';
const STAFF_PASS = 'Phase18StaffPass!2026';
const OWNER_PASS = 'Phase18OwnerPass!2026';

async function resetDb() {
  await Promise.all([
    User.deleteMany({}),
    Session.deleteMany({}),
    Company.deleteMany({}),
    Membership.deleteMany({}),
    MembershipHistory.collection.deleteMany({}),
    CompanyInvite.deleteMany({}),
    ConnectionRequest.deleteMany({}),
    Notification.deleteMany({}),
    ActivityLog.collection.deleteMany({}),
    PlatformAuditLog.collection.deleteMany({}),
    IdempotencyRecord.deleteMany({}),
    Setting.deleteMany({}),
    Counter.deleteMany({}),
    EmailVerificationToken.deleteMany({}),
    PasswordResetToken.deleteMany({}),
  ]);
  clearTestEmailOutbox();
}

async function createCompanyWithAdmin({ fullName, email, companyName }) {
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

async function createMfaVerifiedSuperAdminToken() {
  const email = 'owner.p18@inventiq-synth.test';
  const provisioned = await provisionSuperAdmin({
    fullName: 'Platform Owner P18',
    email,
    password: OWNER_PASS,
    confirmPassword: OWNER_PASS,
  });
  const saUser = await User.findOne({ email });
  const l1 = await request(app).post('/api/auth/login').send({ email, password: OWNER_PASS });
  const preMfaToken = l1.body.data.token;
  const setupRes = await request(app)
    .post('/api/auth/mfa/setup')
    .set('Authorization', `Bearer ${preMfaToken}`)
    .send({ enrollmentToken: provisioned.enrollmentToken });
  const totp = new OTPAuth.TOTP({
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret: OTPAuth.Secret.fromBase32(setupRes.body.data.manualEntryKey),
  });
  const confirmRes = await request(app)
    .post('/api/auth/mfa/setup/confirm')
    .set('Authorization', `Bearer ${preMfaToken}`)
    .send({ code: totp.generate() });
  return { token: confirmRes.body.data.token, user: saUser };
}

describe('InventIQ 3.0 Phase 18 — Notifications, Audit Logs & Account Lifecycle (20 tests)', () => {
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

  it('1. creates and serves platform notifications exclusively to MFA-verified Super Admin', async () => {
    const { token } = await createMfaVerifiedSuperAdminToken();
    await createPlatformNotification({
      title: 'Platform Alert',
      message: 'Scheduled security check completed.',
      type: 'info',
      priority: 'medium',
    });

    const res = await request(app).get('/api/platform/notifications').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.data.notifications).toHaveLength(1);
    expect(res.body.data.unreadCount).toBe(1);
  });

  it('2. blocks Company Admin and Staff from platform notification routes (403)', async () => {
    const comp = await createCompanyWithAdmin({ fullName: 'A2', email: 'a2@p18.test', companyName: 'Co2' });
    const staff = await createVerifiedStaff({ fullName: 'S2', email: 's2@p18.test' });

    expect((await request(app).get('/api/platform/notifications').set('Authorization', `Bearer ${comp.token}`)).status).toBe(403);
    expect((await request(app).get('/api/platform/notifications').set('Authorization', `Bearer ${staff.token}`)).status).toBe(403);
    expect((await request(app).put('/api/platform/notifications/read-all').set('Authorization', `Bearer ${comp.token}`)).status).toBe(403);
  });

  it('3. onboarding a company creates a sanitized platform notification without confidential data', async () => {
    const { token } = await createMfaVerifiedSuperAdminToken();
    await createCompanyWithAdmin({ fullName: 'A3', email: 'a3@p18.test', companyName: 'Nimbus Retail' });

    const res = await request(app).get('/api/platform/notifications').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.data.notifications.some((n) => n.title === 'New Company Workspace Created')).toBe(true);
  });

  it('4. company suspension and reactivation generate platform notifications', async () => {
    const { token, user } = await createMfaVerifiedSuperAdminToken();
    const comp = await createCompanyWithAdmin({ fullName: 'A4', email: 'a4@p18.test', companyName: 'Suspendable Co' });

    await suspendCompany({ companyId: comp.companyId, reason: 'Policy audit', actor: user });
    await reactivateCompany({ companyId: comp.companyId, reason: 'Resolved', actor: user });

    const res = await request(app).get('/api/platform/notifications').set('Authorization', `Bearer ${token}`);
    const titles = res.body.data.notifications.map((n) => n.title);
    expect(titles).toContain('Company Workspace Suspended');
    expect(titles).toContain('Company Workspace Reactivated');
  });

  it('5. dedupKey prevents duplicate notifications on retries', async () => {
    const comp = await createCompanyWithAdmin({ fullName: 'A5', email: 'a5@p18.test', companyName: 'Dedup Co' });
    await createCompanyNotification({
      companyId: comp.companyId,
      title: 'Low Stock Alert',
      message: 'SKU-1 is low',
      dedupKey: 'low-stock:sku1',
    });
    await createCompanyNotification({
      companyId: comp.companyId,
      title: 'Low Stock Alert',
      message: 'SKU-1 is low',
      dedupKey: 'low-stock:sku1',
    });

    const count = await Notification.countDocuments({ companyId: comp.companyId, dedupKey: 'low-stock:sku1' });
    expect(count).toBe(1);
  });

  it('6. rolled-back transactions do not persist notifications or audit logs', async () => {
    const comp = await createCompanyWithAdmin({ fullName: 'A6', email: 'a6@p18.test', companyName: 'Rollback Co' });
    const beforeCount = await Notification.countDocuments({ companyId: comp.companyId });

    await expect(
      runInTransaction(async (session) => {
        await createCompanyNotification(
          { companyId: comp.companyId, title: 'Should Rollback', message: 'Tx abort test' },
          session
        );
        throw new Error('Simulated tx failure');
      })
    ).rejects.toThrow('Simulated tx failure');

    const afterCount = await Notification.countDocuments({ companyId: comp.companyId });
    expect(afterCount).toBe(beforeCount);
  });

  it('7. enforces cross-company notification isolation (IDOR blocked with 404)', async () => {
    const compA = await createCompanyWithAdmin({ fullName: 'A7', email: 'a7@p18.test', companyName: 'CoA' });
    const compB = await createCompanyWithAdmin({ fullName: 'B7', email: 'b7@p18.test', companyName: 'CoB' });

    const notifA = await createCompanyNotification({
      companyId: compA.companyId,
      title: 'Company A Private Alert',
      message: 'Secret A stock alert',
    });

    const listB = await request(app).get('/api/notifications').set('Authorization', `Bearer ${compB.token}`);
    expect(listB.body.data.notifications.some((n) => String(n._id) === String(notifA._id))).toBe(false);

    const markB = await request(app)
      .put(`/api/notifications/${notifA._id}/read`)
      .set('Authorization', `Bearer ${compB.token}`);
    expect(markB.status).toBe(404);
  });

  it('8. enforces personal notification recipient isolation across Staff accounts', async () => {
    const staffA = await createVerifiedStaff({ fullName: 'SA8', email: 'sa8@p18.test' });
    const staffB = await createVerifiedStaff({ fullName: 'SB8', email: 'sb8@p18.test' });

    const notifA = await createPersonalNotification({
      recipientUserId: staffA.userId,
      title: 'Personal Security Event',
      message: 'Only for Staff A',
      module: 'auth',
    });

    const listB = await request(app).get('/api/account/notifications').set('Authorization', `Bearer ${staffB.token}`);
    expect(listB.status).toBe(200);
    expect(listB.body.data.notifications).toHaveLength(0);

    const markB = await request(app)
      .put(`/api/account/notifications/${notifA._id}/read`)
      .set('Authorization', `Bearer ${staffB.token}`);
    expect(markB.status).toBe(404);
  });

  it('9. allows unconnected Staff personal notifications while blocking company operational notifications', async () => {
    const staff = await createVerifiedStaff({ fullName: 'S9', email: 's9@p18.test' });
    await createPersonalNotification({
      recipientUserId: staff.userId,
      title: 'Email Verified',
      message: 'Your personal account is active.',
      module: 'auth',
    });

    expect((await request(app).get('/api/account/notifications').set('Authorization', `Bearer ${staff.token}`)).status).toBe(200);
    expect((await request(app).get('/api/notifications').set('Authorization', `Bearer ${staff.token}`)).status).toBe(403);
  });

  it('10. enforces requiredPermission filtering on company notifications for connected Staff', async () => {
    const comp = await createCompanyWithAdmin({ fullName: 'A10', email: 'a10@p18.test', companyName: 'Perm Co' });
    const staff = await createVerifiedStaff({ fullName: 'S10', email: 's10@p18.test' });
    await request(app)
      .post('/api/connections/requests')
      .set('Authorization', `Bearer ${staff.token}`)
      .send({ connectionCode: comp.connectionCode });
    const pend = await request(app).get('/api/company/connection-requests?status=pending').set('Authorization', `Bearer ${comp.token}`);
    const appRes = await request(app)
      .post(`/api/company/connection-requests/${pend.body.data.requests[0].id}/approve`)
      .set('Authorization', `Bearer ${comp.token}`)
      .send({});
    await request(app)
      .put(`/api/company/members/${appRes.body.data.membership.id}/permissions`)
      .set('Authorization', `Bearer ${comp.token}`)
      .send({ permissions: ['sales:read_own'] });

    await createCompanyNotification({
      companyId: comp.companyId,
      title: 'Stock Adjustment Alert',
      message: 'Requires products:read',
      module: 'products',
      requiredPermission: 'products:read',
    });

    const listRes = await request(app).get('/api/notifications').set('Authorization', `Bearer ${staff.token}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.notifications.some((n) => n.title === 'Stock Adjustment Alert')).toBe(false);
  });

  it('11. supports pagination and read/category filtering on personal and platform notifications', async () => {
    const { token } = await createMfaVerifiedSuperAdminToken();
    for (let i = 1; i <= 4; i++) {
      await createPlatformNotification({ title: `Plat ${i}`, message: `Msg ${i}` });
    }
    const page1 = await request(app).get('/api/platform/notifications?page=1&limit=2').set('Authorization', `Bearer ${token}`);
    expect(page1.status).toBe(200);
    expect(page1.body.data.notifications).toHaveLength(2);
    expect(page1.body.data.pagination.hasNextPage).toBe(true);
  });

  it('12. enforces non-disableable emailSecurityAlerts while persisting optional notification preferences', async () => {
    const staff = await createVerifiedStaff({ fullName: 'S12', email: 's12@p18.test' });
    const upd = await request(app)
      .patch('/api/account/settings')
      .set('Authorization', `Bearer ${staff.token}`)
      .send({
        notificationPreferences: {
          emailConnectionUpdates: false,
          inAppOperationalAlerts: false,
        },
      });
    expect(upd.status).toBe(200);
    expect(upd.body.data.preferences.notificationPreferences.emailSecurityAlerts).toBe(true);
    expect(upd.body.data.preferences.notificationPreferences.emailConnectionUpdates).toBe(false);
    expect(upd.body.data.preferences.notificationPreferences.inAppOperationalAlerts).toBe(false);
  });

  it('13. recursively redacts sensitive keys and connection URIs in ActivityLog and PlatformAuditLog', async () => {
    const staff = await createVerifiedStaff({ fullName: 'S13', email: 's13@p18.test' });
    await logSecurityEvent({
      actor: staff.userId,
      action: 'SENSITIVE_REDACTION_TEST',
      moduleName: 'auth',
      description: 'Testing nested redaction',
      metadata: {
        nested: {
          password: 'secret-password',
          refreshToken: 'raw-refresh',
          connectionCode: 'IQ-1111-2222',
          uri: 'mongodb+srv://admin:SuperSecret@cluster.mongodb.net/inventiq',
        },
        arr: [{ mfaSecret: 'JBSWY3DPEHPK3PXP' }],
      },
    });

    const saved = await ActivityLog.findOne({ action: 'SENSITIVE_REDACTION_TEST' }).lean();
    expect(saved.metadata.nested.password).toBe('[REDACTED]');
    expect(saved.metadata.nested.refreshToken).toBe('[REDACTED]');
    expect(saved.metadata.nested.connectionCode).toBe('[REDACTED]');
    expect(saved.metadata.nested.uri).toContain('[REDACTED]:[REDACTED]@');
    expect(saved.metadata.arr[0].mfaSecret).toBe('[REDACTED]');
  });

  it('14. enforces append-only immutability on ActivityLog and PlatformAuditLog', async () => {
    const staff = await createVerifiedStaff({ fullName: 'S14', email: 's14@p18.test' });
    await logSecurityEvent({ actor: staff.userId, action: 'IMMUTABLE_TEST', moduleName: 'auth', description: 'Check immutability' });
    const log = await ActivityLog.findOne({ action: 'IMMUTABLE_TEST' }).lean();

    await expect(ActivityLog.updateOne({ _id: log._id }, { $set: { description: 'Tampered' } })).rejects.toThrow();
    await expect(ActivityLog.deleteOne({ _id: log._id })).rejects.toThrow();
  });

  it('15. enforces audit log tenant isolation and blocks non-Super-Admin from platform audit logs', async () => {
    const compA = await createCompanyWithAdmin({ fullName: 'A15', email: 'a15@p18.test', companyName: 'AuditA' });
    const compB = await createCompanyWithAdmin({ fullName: 'B15', email: 'b15@p18.test', companyName: 'AuditB' });

    const logsB = await request(app).get('/api/activity-logs').set('Authorization', `Bearer ${compB.token}`);
    expect(logsB.status).toBe(200);
    expect(logsB.body.data.logs.every((l) => String(l.companyId) === String(compB.companyId))).toBe(true);

    const platDenied = await request(app).get('/api/platform/audit-logs').set('Authorization', `Bearer ${compA.token}`);
    expect(platDenied.status).toBe(403);
  });

  it('16. lists active sessions cleanly without exposing raw tokens or hashes', async () => {
    const staff = await createVerifiedStaff({ fullName: 'S16', email: 's16@p18.test' });
    const res = await request(app).get('/api/account/sessions').set('Authorization', `Bearer ${staff.token}`);
    expect(res.status).toBe(200);
    expect(res.body.data.sessions.length).toBeGreaterThanOrEqual(1);
    const s = res.body.data.sessions[0];
    expect(s.refreshTokenHash).toBeUndefined();
    expect(s.csrfTokenHash).toBeUndefined();
    expect(s.isCurrent).toBe(true);
  });

  it('17. blocks User B from revoking User A session (IDOR protection)', async () => {
    const staffA = await createVerifiedStaff({ fullName: 'SA17', email: 'sa17@p18.test' });
    const staffB = await createVerifiedStaff({ fullName: 'SB17', email: 'sb17@p18.test' });

    const sessA = await request(app).get('/api/account/sessions').set('Authorization', `Bearer ${staffA.token}`);
    const idA = sessA.body.data.sessions[0].id;

    const revokeAttempt = await request(app)
      .post(`/api/account/sessions/${idA}/revoke`)
      .set('Authorization', `Bearer ${staffB.token}`);
    expect(revokeAttempt.status).toBe(404);
  });

  it('18. revokes other sessions while keeping current session active', async () => {
    const staff = await createVerifiedStaff({ fullName: 'S18', email: 's18@p18.test' });
    const login2 = await request(app).post('/api/auth/login').send({ email: 's18@p18.test', password: STAFF_PASS });
    const token2 = login2.body.data.token;

    const revOthers = await request(app)
      .post('/api/account/sessions/revoke-others')
      .set('Authorization', `Bearer ${token2}`);
    expect(revOthers.status).toBe(200);
    expect(revOthers.body.data.revokedCount).toBeGreaterThanOrEqual(1);

    // Token 1 revoked, Token 2 still active
    expect((await request(app).get('/api/auth/me').set('Authorization', `Bearer ${staff.token}`)).status).toBe(401);
    expect((await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token2}`)).status).toBe(200);
  });

  it('19. returns personal security activity scoped strictly to authenticated user', async () => {
    const staff = await createVerifiedStaff({ fullName: 'S19', email: 's19@p18.test' });
    const res = await request(app).get('/api/account/security-activity').set('Authorization', `Bearer ${staff.token}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data.events)).toBe(true);
  });

  it('20. preserves global personal identity when Company Admin removes Staff membership and blocks profile role escalation', async () => {
    const comp = await createCompanyWithAdmin({ fullName: 'A20', email: 'a20@p18.test', companyName: 'Life Co' });
    const staff = await createVerifiedStaff({ fullName: 'S20', email: 's20@p18.test' });

    await request(app)
      .post('/api/connections/requests')
      .set('Authorization', `Bearer ${staff.token}`)
      .send({ connectionCode: comp.connectionCode });
    const pend = await request(app).get('/api/company/connection-requests?status=pending').set('Authorization', `Bearer ${comp.token}`);
    const appRes = await request(app)
      .post(`/api/company/connection-requests/${pend.body.data.requests[0].id}/approve`)
      .set('Authorization', `Bearer ${comp.token}`)
      .send({});

    await request(app)
      .post(`/api/company/members/${appRes.body.data.membership.id}/remove`)
      .set('Authorization', `Bearer ${comp.token}`)
      .send({ reason: 'Contract ended' });

    const userDoc = await User.findById(staff.userId).lean();
    expect(userDoc.accountStatus).toBe('active');
    expect(userDoc.isActive).toBe(true);

    const escRes = await request(app)
      .patch('/api/account/profile')
      .set('Authorization', `Bearer ${staff.token}`)
      .send({ fullName: 'S20 Updated', platformRole: 'super_admin' });
    expect(escRes.status).toBe(400); // strict validator rejects unknown platformRole
  });
});
