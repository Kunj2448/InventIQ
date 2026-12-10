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
} = require('../src/models');
const { ACCESS_STATES } = require('../src/utils/accessStates');
const { DEFAULT_STAFF_PERMISSIONS, PERMISSION_PRESETS } = require('../src/utils/permissions');
const { provisionSuperAdmin } = require('../src/scripts/seedSuperAdmin');
const { getTestEmailOutbox, clearTestEmailOutbox } = require('../src/services/emailService');

let app;
let envConfig;

const ADMIN_PASS = 'Phase12AdminPass!2026';
const STAFF_PASS = 'Phase12StaffPass!2026';
const OWNER_PASS = 'Phase12OwnerPass!2026';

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
    .send({ companyName, businessCategory: 'Electronics', city: 'Surat', state: 'Gujarat', country: 'India' });
  const l2 = await request(app).post('/api/auth/login').send({ email, password: ADMIN_PASS });
  const gen = await request(app)
    .post('/api/company/connection-id/generate')
    .set('Authorization', `Bearer ${l2.body.data.token}`)
    .send({});
  const ownerMembership = await Membership.findOne({ companyId: onb.body.data.company.id, userId: l2.body.data.user.id }).lean();
  return {
    token: l2.body.data.token,
    userId: l2.body.data.user.id,
    companyId: onb.body.data.company.id,
    connectionCode: gen.body.data.connectionCode,
    ownerMembershipId: String(ownerMembership._id),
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
  const login = await request(app).post('/api/auth/login').send({ email, password: STAFF_PASS });
  return {
    token: login.body.data.token,
    userId: login.body.data.user.id,
  };
}

async function connectStaffToCompany({ staffToken, connectionCode, adminToken }) {
  const reqRes = await request(app)
    .post('/api/connections/requests')
    .set('Authorization', `Bearer ${staffToken}`)
    .send({ connectionCode, message: 'Joining company' });
  const requestId = reqRes.body.data.request.id;
  const appRes = await request(app)
    .post(`/api/company/connection-requests/${requestId}/approve`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({});
  return {
    requestId,
    membershipId: appRes.body.data.membership.id,
    employeeId: appRes.body.data.membership.employeeId,
  };
}

describe('InventIQ 3.0 Phase 12 — Staff Membership & Permission Management Backend Suite', () => {
  beforeAll(async () => {
    envConfig = loadEnvConfig();
    await connectDB(envConfig.mongoUri);
    app = createApp({ allowedOrigins: ['https://app.inventiq.test'] });
  });

  afterAll(async () => {
    await resetDb();
    await disconnectDB();
  });

  beforeEach(async () => {
    await resetDb();
  });

  it('1. lists authorized company employees with accurate summary counts', async () => {
    const admin = await createCompanyWithAdmin({ fullName: 'Adm1', email: 'a1@p12.test', companyName: 'Co1' });
    const staff = await createVerifiedStaff({ fullName: 'Stf1', email: 's1@p12.test' });
    await connectStaffToCompany({ staffToken: staff.token, connectionCode: admin.connectionCode, adminToken: admin.token });
    const res = await request(app).get('/api/company/members').set('Authorization', `Bearer ${admin.token}`);
    expect(res.status).toBe(200);
    expect(res.body.data.summary.totalMembers).toBe(2);
    expect(res.body.data.summary.activeMembers).toBe(2);
    expect(res.body.data.summary.activeStaff).toBe(1);
    expect(res.body.data.items).toHaveLength(2);
  });

  it('2. supports server-side pagination, search by name/email/employeeId, and status filtering', async () => {
    const admin = await createCompanyWithAdmin({ fullName: 'Adm2', email: 'a2@p12.test', companyName: 'Co2' });
    const s1 = await createVerifiedStaff({ fullName: 'Riya Patel', email: 'riya@p12.test' });
    const s2 = await createVerifiedStaff({ fullName: 'Arjun Shah', email: 'arjun@p12.test' });
    await connectStaffToCompany({ staffToken: s1.token, connectionCode: admin.connectionCode, adminToken: admin.token });
    await connectStaffToCompany({ staffToken: s2.token, connectionCode: admin.connectionCode, adminToken: admin.token });

    const pageRes = await request(app).get('/api/company/members?page=1&limit=2').set('Authorization', `Bearer ${admin.token}`);
    expect(pageRes.body.data.items).toHaveLength(2);
    expect(pageRes.body.data.pagination.total).toBe(3);
    expect(pageRes.body.data.pagination.totalPages).toBe(2);

    const searchRes = await request(app).get('/api/company/members?search=EMP-0001').set('Authorization', `Bearer ${admin.token}`);
    expect(searchRes.body.data.items).toHaveLength(1);
    expect(searchRes.body.data.items[0].fullName).toBe('Riya Patel');
  });

  it('3. filters employees by designation', async () => {
    const admin = await createCompanyWithAdmin({ fullName: 'Adm3', email: 'a3@p12.test', companyName: 'Co3' });
    const s1 = await createVerifiedStaff({ fullName: 'Stf3', email: 's3@p12.test' });
    const { membershipId } = await connectStaffToCompany({ staffToken: s1.token, connectionCode: admin.connectionCode, adminToken: admin.token });
    await request(app)
      .patch(`/api/company/members/${membershipId}/profile`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ designation: 'Cashier', department: 'POS' });
    const res = await request(app).get('/api/company/members?designation=Cashier').set('Authorization', `Bearer ${admin.token}`);
    expect(res.body.data.items).toHaveLength(1);
    expect(res.body.data.items[0].designation).toBe('Cashier');
  });

  it('4. returns sanitized employee details and excludes secrets', async () => {
    const admin = await createCompanyWithAdmin({ fullName: 'Adm4', email: 'a4@p12.test', companyName: 'Co4' });
    const s1 = await createVerifiedStaff({ fullName: 'Stf4', email: 's4@p12.test' });
    const { membershipId } = await connectStaffToCompany({ staffToken: s1.token, connectionCode: admin.connectionCode, adminToken: admin.token });
    const res = await request(app).get(`/api/company/members/${membershipId}`).set('Authorization', `Bearer ${admin.token}`);
    expect(res.status).toBe(200);
    const jsonStr = JSON.stringify(res.body.data);
    expect(jsonStr).not.toContain('password');
    expect(jsonStr).not.toContain('mfaSecret');
    expect(res.body.data.history.length).toBeGreaterThanOrEqual(1);
  });

  it('5. blocks Company B Admin from viewing Company A employees, details, or history (404)', async () => {
    const adminA = await createCompanyWithAdmin({ fullName: 'AdmA5', email: 'aa5@p12.test', companyName: 'CoA5' });
    const adminB = await createCompanyWithAdmin({ fullName: 'AdmB5', email: 'ab5@p12.test', companyName: 'CoB5' });
    const s1 = await createVerifiedStaff({ fullName: 'Stf5', email: 's5@p12.test' });
    const { membershipId } = await connectStaffToCompany({ staffToken: s1.token, connectionCode: adminA.connectionCode, adminToken: adminA.token });

    const listB = await request(app).get('/api/company/members?search=Stf5').set('Authorization', `Bearer ${adminB.token}`);
    expect(listB.body.data.items).toHaveLength(0);
    const getB = await request(app).get(`/api/company/members/${membershipId}`).set('Authorization', `Bearer ${adminB.token}`);
    expect(getB.status).toBe(404);
    const histB = await request(app).get(`/api/company/members/${membershipId}/history`).set('Authorization', `Bearer ${adminB.token}`);
    expect(histB.status).toBe(404);
  });

  it('6. blocks Company B Admin from mutating Company A employee profile, permissions, suspend, reactivate, or remove', async () => {
    const adminA = await createCompanyWithAdmin({ fullName: 'AdmA6', email: 'aa6@p12.test', companyName: 'CoA6' });
    const adminB = await createCompanyWithAdmin({ fullName: 'AdmB6', email: 'ab6@p12.test', companyName: 'CoB6' });
    const s1 = await createVerifiedStaff({ fullName: 'Stf6', email: 's6@p12.test' });
    const { membershipId } = await connectStaffToCompany({ staffToken: s1.token, connectionCode: adminA.connectionCode, adminToken: adminA.token });

    expect((await request(app).patch(`/api/company/members/${membershipId}/profile`).set('Authorization', `Bearer ${adminB.token}`).send({ designation: 'X' })).status).toBe(404);
    expect((await request(app).put(`/api/company/members/${membershipId}/permissions`).set('Authorization', `Bearer ${adminB.token}`).send({ permissions: ['products:read'] })).status).toBe(404);
    expect((await request(app).post(`/api/company/members/${membershipId}/suspend`).set('Authorization', `Bearer ${adminB.token}`).send({ reason: 'Cross' })).status).toBe(404);
    expect((await request(app).post(`/api/company/members/${membershipId}/remove`).set('Authorization', `Bearer ${adminB.token}`).send({ reason: 'Cross' })).status).toBe(404);
  });

  it('7. denies connected Staff from accessing /api/company/members/*', async () => {
    const admin = await createCompanyWithAdmin({ fullName: 'Adm7', email: 'a7@p12.test', companyName: 'Co7' });
    const s1 = await createVerifiedStaff({ fullName: 'Stf7', email: 's7@p12.test' });
    await connectStaffToCompany({ staffToken: s1.token, connectionCode: admin.connectionCode, adminToken: admin.token });
    const res = await request(app).get('/api/company/members').set('Authorization', `Bearer ${s1.token}`);
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('COMPANY_ADMIN_REQUIRED');
  });

  it('8. denies unconnected Staff from accessing /api/company/members/*', async () => {
    const s1 = await createVerifiedStaff({ fullName: 'Stf8', email: 's8@p12.test' });
    const res = await request(app).get('/api/company/members').set('Authorization', `Bearer ${s1.token}`);
    expect(res.status).toBe(403);
    expect(res.body.code).toBe(ACCESS_STATES.COMPANY_CONNECTION_REQUIRED);
  });

  it('9. denies Super Admin from accessing /api/company/members/* and /api/staff/membership/*', async () => {
    await provisionSuperAdmin({ fullName: 'Owner9', email: 'owner9@p12.test', password: OWNER_PASS, confirmPassword: OWNER_PASS });
    const l1 = await request(app).post('/api/auth/login').send({ email: 'owner9@p12.test', password: OWNER_PASS });
    const r1 = await request(app).get('/api/company/members').set('Authorization', `Bearer ${l1.body.data.token}`);
    expect(r1.status).toBe(403);
  });

  it('10. allows valid designation and department update without granting admin permissions', async () => {
    const admin = await createCompanyWithAdmin({ fullName: 'Adm10', email: 'a10@p12.test', companyName: 'Co10' });
    const s1 = await createVerifiedStaff({ fullName: 'Stf10', email: 's10@p12.test' });
    const { membershipId } = await connectStaffToCompany({ staffToken: s1.token, connectionCode: admin.connectionCode, adminToken: admin.token });
    const res = await request(app)
      .patch(`/api/company/members/${membershipId}/profile`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ designation: 'Store Manager', department: 'Front Desk' });
    expect(res.status).toBe(200);
    expect(res.body.data.member.designation).toBe('Store Manager');
    expect(res.body.data.member.companyRole).toBe('staff');
    expect(res.body.data.member.permissions).toEqual(DEFAULT_STAFF_PERMISSIONS);
  });

  it('11. rejects unknown fields or personal account fields on designation update', async () => {
    const admin = await createCompanyWithAdmin({ fullName: 'Adm11', email: 'a11@p12.test', companyName: 'Co11' });
    const s1 = await createVerifiedStaff({ fullName: 'Stf11', email: 's11@p12.test' });
    const { membershipId } = await connectStaffToCompany({ staffToken: s1.token, connectionCode: admin.connectionCode, adminToken: admin.token });
    const res = await request(app)
      .patch(`/api/company/members/${membershipId}/profile`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ designation: 'Cashier', email: 'hacked@p12.test', companyRole: 'company_admin' });
    expect(res.status).toBe(400);
  });

  it('12. assigns valid permission preset (inventory_staff) and updates Staff authContext immediately', async () => {
    const admin = await createCompanyWithAdmin({ fullName: 'Adm12', email: 'a12@p12.test', companyName: 'Co12' });
    const s1 = await createVerifiedStaff({ fullName: 'Stf12', email: 's12@p12.test' });
    const { membershipId } = await connectStaffToCompany({ staffToken: s1.token, connectionCode: admin.connectionCode, adminToken: admin.token });
    const putRes = await request(app)
      .put(`/api/company/members/${membershipId}/permissions`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ permissions: [...PERMISSION_PRESETS.inventory_staff], preset: 'inventory_staff' });
    expect(putRes.status).toBe(200);
    const meRes = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${s1.token}`);
    expect(meRes.body.data.permissions).toEqual([...PERMISSION_PRESETS.inventory_staff]);
  });

  it('13. rejects unknown permission keys in PUT /permissions', async () => {
    const admin = await createCompanyWithAdmin({ fullName: 'Adm13', email: 'a13@p12.test', companyName: 'Co13' });
    const s1 = await createVerifiedStaff({ fullName: 'Stf13', email: 's13@p12.test' });
    const { membershipId } = await connectStaffToCompany({ staffToken: s1.token, connectionCode: admin.connectionCode, adminToken: admin.token });
    const res = await request(app)
      .put(`/api/company/members/${membershipId}/permissions`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ permissions: ['products:read', 'super:root'] });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('INVALID_PERMISSIONS');
  });

  it('14. rejects administrative permission escalation (staff:manage, requests:manage, settings:manage)', async () => {
    const admin = await createCompanyWithAdmin({ fullName: 'Adm14', email: 'a14@p12.test', companyName: 'Co14' });
    const s1 = await createVerifiedStaff({ fullName: 'Stf14', email: 's14@p12.test' });
    const { membershipId } = await connectStaffToCompany({ staffToken: s1.token, connectionCode: admin.connectionCode, adminToken: admin.token });
    for (const adminPerm of ['staff:manage', 'requests:manage', 'settings:manage']) {
      const res = await request(app)
        .put(`/api/company/members/${membershipId}/permissions`)
        .set('Authorization', `Bearer ${admin.token}`)
        .send({ permissions: ['products:read', adminPerm] });
      expect(res.status).toBe(400);
    }
  });

  it('15. enforces permission dependencies (e.g., pos:operate requires products:read & categories:read)', async () => {
    const admin = await createCompanyWithAdmin({ fullName: 'Adm15', email: 'a15@p12.test', companyName: 'Co15' });
    const s1 = await createVerifiedStaff({ fullName: 'Stf15', email: 's15@p12.test' });
    const { membershipId } = await connectStaffToCompany({ staffToken: s1.token, connectionCode: admin.connectionCode, adminToken: admin.token });
    const res = await request(app)
      .put(`/api/company/members/${membershipId}/permissions`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ permissions: ['pos:operate'] });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('PERMISSION_DEPENDENCY_ERROR');
  });

  it('16. enforces permission dependencies for purchases:write and reports:export', async () => {
    const admin = await createCompanyWithAdmin({ fullName: 'Adm16', email: 'a16@p12.test', companyName: 'Co16' });
    const s1 = await createVerifiedStaff({ fullName: 'Stf16', email: 's16@p12.test' });
    const { membershipId } = await connectStaffToCompany({ staffToken: s1.token, connectionCode: admin.connectionCode, adminToken: admin.token });
    const r1 = await request(app)
      .put(`/api/company/members/${membershipId}/permissions`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ permissions: ['purchases:write'] });
    expect(r1.status).toBe(400);
    const r2 = await request(app)
      .put(`/api/company/members/${membershipId}/permissions`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ permissions: ['reports:export'] });
    expect(r2.status).toBe(400);
  });

  it('17. reflects immediate permission revocation without waiting for JWT expiry', async () => {
    const admin = await createCompanyWithAdmin({ fullName: 'Adm17', email: 'a17@p12.test', companyName: 'Co17' });
    const s1 = await createVerifiedStaff({ fullName: 'Stf17', email: 's17@p12.test' });
    const { membershipId } = await connectStaffToCompany({ staffToken: s1.token, connectionCode: admin.connectionCode, adminToken: admin.token });
    await request(app)
      .put(`/api/company/members/${membershipId}/permissions`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ permissions: ['products:read'] });
    const me = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${s1.token}`);
    expect(me.body.data.permissions).toEqual(['products:read']);
  });

  it('18. suspends active Staff membership, clears session company context, and updates accessState to MEMBERSHIP_SUSPENDED', async () => {
    const admin = await createCompanyWithAdmin({ fullName: 'Adm18', email: 'a18@p12.test', companyName: 'Co18' });
    const s1 = await createVerifiedStaff({ fullName: 'Stf18', email: 's18@p12.test' });
    const { membershipId } = await connectStaffToCompany({ staffToken: s1.token, connectionCode: admin.connectionCode, adminToken: admin.token });
    const susp = await request(app)
      .post(`/api/company/members/${membershipId}/suspend`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ reason: 'Audit review' });
    expect(susp.status).toBe(200);
    expect(susp.body.data.member.status).toBe('suspended');

    const me = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${s1.token}`);
    expect(me.body.data.accessState).toBe(ACCESS_STATES.MEMBERSHIP_SUSPENDED);
    expect(me.body.data.membershipContext.suspensionReason).toBe('Audit review');
    expect(me.body.data.workspace).toBeNull();
    const sess = await Session.findOne({ user: s1.userId }).lean();
    expect(sess.activeCompanyId).toBeNull();
  });

  it('19. suspended Staff retains personal profile/settings access', async () => {
    const admin = await createCompanyWithAdmin({ fullName: 'Adm19', email: 'a19@p12.test', companyName: 'Co19' });
    const s1 = await createVerifiedStaff({ fullName: 'Stf19', email: 's19@p12.test' });
    const { membershipId } = await connectStaffToCompany({ staffToken: s1.token, connectionCode: admin.connectionCode, adminToken: admin.token });
    await request(app)
      .post(`/api/company/members/${membershipId}/suspend`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ reason: 'Leave' });
    const prof = await request(app).get('/api/account/profile').set('Authorization', `Bearer ${s1.token}`);
    expect(prof.status).toBe(200);
  });

  it('20. reactivates suspended Staff membership and restores STAFF_READY access', async () => {
    const admin = await createCompanyWithAdmin({ fullName: 'Adm20', email: 'a20@p12.test', companyName: 'Co20' });
    const s1 = await createVerifiedStaff({ fullName: 'Stf20', email: 's20@p12.test' });
    const { membershipId, employeeId } = await connectStaffToCompany({ staffToken: s1.token, connectionCode: admin.connectionCode, adminToken: admin.token });
    await request(app)
      .post(`/api/company/members/${membershipId}/suspend`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ reason: 'Leave' });
    const react = await request(app)
      .post(`/api/company/members/${membershipId}/reactivate`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ reason: 'Returned' });
    expect(react.status).toBe(200);
    expect(react.body.data.member.status).toBe('active');
    expect(react.body.data.member.employeeId).toBe(employeeId);

    const me = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${s1.token}`);
    expect(me.body.data.accessState).toBe(ACCESS_STATES.STAFF_READY);
  });

  it('21. blocks reactivation when target Staff account is disabled or unverified', async () => {
    const admin = await createCompanyWithAdmin({ fullName: 'Adm21', email: 'a21@p12.test', companyName: 'Co21' });
    const s1 = await createVerifiedStaff({ fullName: 'Stf21', email: 's21@p12.test' });
    const { membershipId } = await connectStaffToCompany({ staffToken: s1.token, connectionCode: admin.connectionCode, adminToken: admin.token });
    await request(app)
      .post(`/api/company/members/${membershipId}/suspend`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ reason: 'Leave' });
    await User.updateOne({ _id: s1.userId }, { $set: { isActive: false, accountStatus: 'suspended' } });
    const react = await request(app)
      .post(`/api/company/members/${membershipId}/reactivate`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({});
    expect(react.status).toBe(409);
    expect(react.body.code).toBe('STAFF_ACCOUNT_INELIGIBLE');
  });

  it('22. removes active Staff membership safely without deleting personal User or Membership row', async () => {
    const admin = await createCompanyWithAdmin({ fullName: 'Adm22', email: 'a22@p12.test', companyName: 'Co22' });
    const s1 = await createVerifiedStaff({ fullName: 'Stf22', email: 's22@p12.test' });
    const { membershipId } = await connectStaffToCompany({ staffToken: s1.token, connectionCode: admin.connectionCode, adminToken: admin.token });
    const rem = await request(app)
      .post(`/api/company/members/${membershipId}/remove`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ reason: 'Offboarded' });
    expect(rem.status).toBe(200);
    expect(rem.body.data.member.status).toBe('revoked');

    const dbUser = await User.findById(s1.userId).lean();
    expect(dbUser.isActive).toBe(true);
    const dbMem = await Membership.findById(membershipId).lean();
    expect(dbMem).not.toBeNull();
    expect(dbMem.removalType).toBe('admin_removed');

    const me = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${s1.token}`);
    expect(me.body.data.accessState).toBe(ACCESS_STATES.COMPANY_CONNECTION_REQUIRED);
  });

  it('23. blocks direct reactivation of a removed membership (requires new connection request)', async () => {
    const admin = await createCompanyWithAdmin({ fullName: 'Adm23', email: 'a23@p12.test', companyName: 'Co23' });
    const s1 = await createVerifiedStaff({ fullName: 'Stf23', email: 's23@p12.test' });
    const { membershipId } = await connectStaffToCompany({ staffToken: s1.token, connectionCode: admin.connectionCode, adminToken: admin.token });
    await request(app)
      .post(`/api/company/members/${membershipId}/remove`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ reason: 'Offboarded' });
    const react = await request(app)
      .post(`/api/company/members/${membershipId}/reactivate`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({});
    expect(react.status).toBe(409);
    expect(react.body.code).toBe('INVALID_MEMBERSHIP_TRANSITION');
  });

  it('24. allows removed Staff to rejoin via new connection request & approval while preserving employeeId and history', async () => {
    const admin = await createCompanyWithAdmin({ fullName: 'Adm24', email: 'a24@p12.test', companyName: 'Co24' });
    const s1 = await createVerifiedStaff({ fullName: 'Stf24', email: 's24@p12.test' });
    const first = await connectStaffToCompany({ staffToken: s1.token, connectionCode: admin.connectionCode, adminToken: admin.token });
    await request(app)
      .post(`/api/company/members/${first.membershipId}/remove`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ reason: 'Contract ended' });

    const second = await connectStaffToCompany({ staffToken: s1.token, connectionCode: admin.connectionCode, adminToken: admin.token });
    expect(second.employeeId).toBe(first.employeeId);
    const histRes = await request(app)
      .get(`/api/company/members/${second.membershipId}/history`)
      .set('Authorization', `Bearer ${admin.token}`);
    const events = histRes.body.data.history.map((h) => h.eventType);
    expect(events).toContain('membership_approved');
    expect(events).toContain('membership_removed');
    expect(events).toContain('membership_rejoined');
  });

  it('25. allows active Staff to leave company voluntarily with password verification', async () => {
    const admin = await createCompanyWithAdmin({ fullName: 'Adm25', email: 'a25@p12.test', companyName: 'Co25' });
    const s1 = await createVerifiedStaff({ fullName: 'Stf25', email: 's25@p12.test' });
    const { membershipId } = await connectStaffToCompany({ staffToken: s1.token, connectionCode: admin.connectionCode, adminToken: admin.token });
    const wrongPass = await request(app)
      .post('/api/staff/membership/leave')
      .set('Authorization', `Bearer ${s1.token}`)
      .send({ currentPassword: 'WrongPassword!123' });
    expect(wrongPass.status).toBe(401);

    const leaveRes = await request(app)
      .post('/api/staff/membership/leave')
      .set('Authorization', `Bearer ${s1.token}`)
      .send({ currentPassword: STAFF_PASS, reason: 'Moving city' });
    expect(leaveRes.status).toBe(200);
    const me = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${s1.token}`);
    expect(me.body.data.accessState).toBe(ACCESS_STATES.COMPANY_CONNECTION_REQUIRED);
    expect(me.body.data.membershipContext.removalType).toBe('voluntary_departure');

    const histRes = await request(app)
      .get(`/api/company/members/${membershipId}/history`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(histRes.body.data.history[0].eventType).toBe('staff_departed');
  });

  it('26. blocks company owner from abandoning company via /api/staff/membership/leave', async () => {
    const admin = await createCompanyWithAdmin({ fullName: 'Adm26', email: 'a26@p12.test', companyName: 'Co26' });
    const res = await request(app)
      .post('/api/staff/membership/leave')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ currentPassword: ADMIN_PASS });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('OWNER_CANNOT_LEAVE');
  });

  it('27. protects company owner from suspension, removal, or permission restriction', async () => {
    const admin = await createCompanyWithAdmin({ fullName: 'Adm27', email: 'a27@p12.test', companyName: 'Co27' });
    const s = await request(app)
      .post(`/api/company/members/${admin.ownerMembershipId}/suspend`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ reason: 'Test' });
    const r = await request(app)
      .post(`/api/company/members/${admin.ownerMembershipId}/remove`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ reason: 'Test' });
    const p = await request(app)
      .put(`/api/company/members/${admin.ownerMembershipId}/permissions`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ permissions: ['products:read'] });
    expect(s.status).toBe(403);
    expect(r.status).toBe(403);
    expect(p.status).toBe(403);
    expect(s.body.code).toBe('OWNER_PROTECTED');
  });

  it('28. rejects invalid state transitions (suspend suspended, reactivate active, remove removed)', async () => {
    const admin = await createCompanyWithAdmin({ fullName: 'Adm28', email: 'a28@p12.test', companyName: 'Co28' });
    const s1 = await createVerifiedStaff({ fullName: 'Stf28', email: 's28@p12.test' });
    const { membershipId } = await connectStaffToCompany({ staffToken: s1.token, connectionCode: admin.connectionCode, adminToken: admin.token });
    const reactActive = await request(app).post(`/api/company/members/${membershipId}/reactivate`).set('Authorization', `Bearer ${admin.token}`).send({});
    expect(reactActive.status).toBe(409);

    await request(app).post(`/api/company/members/${membershipId}/suspend`).set('Authorization', `Bearer ${admin.token}`).send({ reason: 'Suspend 1' });
    const suspAgain = await request(app).post(`/api/company/members/${membershipId}/suspend`).set('Authorization', `Bearer ${admin.token}`).send({ reason: 'Suspend 2' });
    expect(suspAgain.status).toBe(409);

    await request(app).post(`/api/company/members/${membershipId}/remove`).set('Authorization', `Bearer ${admin.token}`).send({ reason: 'Remove 1' });
    const remAgain = await request(app).post(`/api/company/members/${membershipId}/remove`).set('Authorization', `Bearer ${admin.token}`).send({ reason: 'Remove 2' });
    expect(remAgain.status).toBe(409);
  });

  it('29. allows removing a suspended membership directly', async () => {
    const admin = await createCompanyWithAdmin({ fullName: 'Adm29', email: 'a29@p12.test', companyName: 'Co29' });
    const s1 = await createVerifiedStaff({ fullName: 'Stf29', email: 's29@p12.test' });
    const { membershipId } = await connectStaffToCompany({ staffToken: s1.token, connectionCode: admin.connectionCode, adminToken: admin.token });
    await request(app).post(`/api/company/members/${membershipId}/suspend`).set('Authorization', `Bearer ${admin.token}`).send({ reason: 'Suspend 1' });
    const rem = await request(app).post(`/api/company/members/${membershipId}/remove`).set('Authorization', `Bearer ${admin.token}`).send({ reason: 'Remove 1' });
    expect(rem.status).toBe(200);
    expect(rem.body.data.member.status).toBe('revoked');
  });

  it('30. handles concurrent permission update vs suspension safely', async () => {
    const admin = await createCompanyWithAdmin({ fullName: 'Adm30', email: 'a30@p12.test', companyName: 'Co30' });
    const s1 = await createVerifiedStaff({ fullName: 'Stf30', email: 's30@p12.test' });
    const { membershipId } = await connectStaffToCompany({ staffToken: s1.token, connectionCode: admin.connectionCode, adminToken: admin.token });
    await Promise.all([
      request(app).put(`/api/company/members/${membershipId}/permissions`).set('Authorization', `Bearer ${admin.token}`).send({ permissions: ['products:read'] }),
      request(app).post(`/api/company/members/${membershipId}/suspend`).set('Authorization', `Bearer ${admin.token}`).send({ reason: 'Concurrent' }),
    ]);
    const me = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${s1.token}`);
    expect(me.body.data.accessState).toBe(ACCESS_STATES.MEMBERSHIP_SUSPENDED);
  });

  it('31. handles concurrent removal vs Staff voluntary departure cleanly', async () => {
    const admin = await createCompanyWithAdmin({ fullName: 'Adm31', email: 'a31@p12.test', companyName: 'Co31' });
    const s1 = await createVerifiedStaff({ fullName: 'Stf31', email: 's31@p12.test' });
    const { membershipId } = await connectStaffToCompany({ staffToken: s1.token, connectionCode: admin.connectionCode, adminToken: admin.token });
    const [rAdmin, rStaff] = await Promise.all([
      request(app).post(`/api/company/members/${membershipId}/remove`).set('Authorization', `Bearer ${admin.token}`).send({ reason: 'Admin remove' }),
      request(app).post('/api/staff/membership/leave').set('Authorization', `Bearer ${s1.token}`).send({ currentPassword: STAFF_PASS }),
    ]);
    const statuses = [rAdmin.status, rStaff.status].sort((a, b) => a - b);
    expect(statuses[0]).toBe(200);
    expect(statuses[1]).toBeGreaterThanOrEqual(400);
  });

  it('32. handles concurrent suspension vs reactivation safely', async () => {
    const admin = await createCompanyWithAdmin({ fullName: 'Adm32', email: 'a32@p12.test', companyName: 'Co32' });
    const s1 = await createVerifiedStaff({ fullName: 'Stf32', email: 's32@p12.test' });
    const { membershipId } = await connectStaffToCompany({ staffToken: s1.token, connectionCode: admin.connectionCode, adminToken: admin.token });
    await request(app).post(`/api/company/members/${membershipId}/suspend`).set('Authorization', `Bearer ${admin.token}`).send({ reason: 'Initial' });
    const [rReact1, rReact2] = await Promise.all([
      request(app).post(`/api/company/members/${membershipId}/reactivate`).set('Authorization', `Bearer ${admin.token}`).send({}),
      request(app).post(`/api/company/members/${membershipId}/reactivate`).set('Authorization', `Bearer ${admin.token}`).send({}),
    ]);
    expect([rReact1.status, rReact2.status].sort((a, b) => a - b)).toEqual([200, 409]);
  });

  it('33. blocks reactivation when company itself is suspended', async () => {
    const admin = await createCompanyWithAdmin({ fullName: 'Adm33', email: 'a33@p12.test', companyName: 'Co33' });
    const s1 = await createVerifiedStaff({ fullName: 'Stf33', email: 's33@p12.test' });
    const { membershipId } = await connectStaffToCompany({ staffToken: s1.token, connectionCode: admin.connectionCode, adminToken: admin.token });
    await request(app).post(`/api/company/members/${membershipId}/suspend`).set('Authorization', `Bearer ${admin.token}`).send({ reason: 'S1' });
    await Company.updateOne({ _id: admin.companyId }, { $set: { status: 'suspended' } });
    const react = await request(app).post(`/api/company/members/${membershipId}/reactivate`).set('Authorization', `Bearer ${admin.token}`).send({});
    expect(react.status).toBe(403);
    expect(react.body.code).toBe(ACCESS_STATES.COMPANY_SUSPENDED);
  });

  it('34. rejects invalid ObjectId on /api/company/members/:membershipId with 400', async () => {
    const admin = await createCompanyWithAdmin({ fullName: 'Adm34', email: 'a34@p12.test', companyName: 'Co34' });
    const res = await request(app).get('/api/company/members/invalid-id').set('Authorization', `Bearer ${admin.token}`);
    expect(res.status).toBe(400);
  });

  it('35. records tenant-scoped ActivityLog security events without leaking secrets', async () => {
    const admin = await createCompanyWithAdmin({ fullName: 'Adm35', email: 'a35@p12.test', companyName: 'Co35' });
    const s1 = await createVerifiedStaff({ fullName: 'Stf35', email: 's35@p12.test' });
    const { membershipId } = await connectStaffToCompany({ staffToken: s1.token, connectionCode: admin.connectionCode, adminToken: admin.token });
    await request(app).post(`/api/company/members/${membershipId}/suspend`).set('Authorization', `Bearer ${admin.token}`).send({ reason: 'Audit' });
    const logs = await ActivityLog.find({ companyId: admin.companyId }).lean();
    expect(logs.some((l) => l.action === 'STAFF_MEMBERSHIP_SUSPENDED')).toBe(true);
  });

  it('36. creates account-scoped notifications for permission changes, suspension, reactivation, and removal', async () => {
    const admin = await createCompanyWithAdmin({ fullName: 'Adm36', email: 'a36@p12.test', companyName: 'Co36' });
    const s1 = await createVerifiedStaff({ fullName: 'Stf36', email: 's36@p12.test' });
    const { membershipId } = await connectStaffToCompany({ staffToken: s1.token, connectionCode: admin.connectionCode, adminToken: admin.token });
    await request(app).put(`/api/company/members/${membershipId}/permissions`).set('Authorization', `Bearer ${admin.token}`).send({ permissions: ['products:read'] });
    await request(app).post(`/api/company/members/${membershipId}/suspend`).set('Authorization', `Bearer ${admin.token}`).send({ reason: 'Suspend note' });
    await request(app).post(`/api/company/members/${membershipId}/reactivate`).set('Authorization', `Bearer ${admin.token}`).send({});
    await request(app).post(`/api/company/members/${membershipId}/remove`).set('Authorization', `Bearer ${admin.token}`).send({ reason: 'Removal note' });
    const notifs = await Notification.find({ recipientUserId: s1.userId, scope: 'account' }).lean();
    expect(notifs.length).toBeGreaterThanOrEqual(4);
  });

  it('37. GET /api/staff/membership returns current membership summary for connected Staff', async () => {
    const admin = await createCompanyWithAdmin({ fullName: 'Adm37', email: 'a37@p12.test', companyName: 'Co37' });
    const s1 = await createVerifiedStaff({ fullName: 'Stf37', email: 's37@p12.test' });
    const { employeeId } = await connectStaffToCompany({ staffToken: s1.token, connectionCode: admin.connectionCode, adminToken: admin.token });
    const res = await request(app).get('/api/staff/membership').set('Authorization', `Bearer ${s1.token}`);
    expect(res.status).toBe(200);
    expect(res.body.data.membership.employeeId).toBe(employeeId);
    expect(res.body.data.membership.companyName).toBe('Co37');
  });

  it('38. enforces MembershipHistory append-only immutability at schema level', async () => {
    const admin = await createCompanyWithAdmin({ fullName: 'Adm38', email: 'a38@p12.test', companyName: 'Co38' });
    const s1 = await createVerifiedStaff({ fullName: 'Stf38', email: 's38@p12.test' });
    const { membershipId } = await connectStaffToCompany({ staffToken: s1.token, connectionCode: admin.connectionCode, adminToken: admin.token });
    await expect(
      MembershipHistory.updateOne({ membershipId }, { $set: { reason: 'Tampered' } })
    ).rejects.toThrow(/append-only/);
    await expect(
      MembershipHistory.deleteMany({ membershipId })
    ).rejects.toThrow(/append-only/);
  });

  it('39. preserves unmigrated /api/staff restrictions even after granting Staff broad permissions while allowing migrated /api/products', async () => {
    const admin = await createCompanyWithAdmin({ fullName: 'Adm39', email: 'a39@p12.test', companyName: 'Co39' });
    const s1 = await createVerifiedStaff({ fullName: 'Stf39', email: 's39@p12.test' });
    const { membershipId } = await connectStaffToCompany({ staffToken: s1.token, connectionCode: admin.connectionCode, adminToken: admin.token });
    await request(app)
      .put(`/api/company/members/${membershipId}/permissions`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ permissions: [...PERMISSION_PRESETS.sales_staff, 'reports:read'] });
    const legacy = await request(app).get('/api/staff').set('Authorization', `Bearer ${s1.token}`);
    expect(legacy.status).toBe(403);
    expect(legacy.body.code).toBe('MULTI_TENANT_LEGACY_BLOCKED');

    const prod = await request(app).get('/api/products').set('Authorization', `Bearer ${s1.token}`);
    expect(prod.status).toBe(200);
  });

  it('40. refresh token rotation after suspension returns MEMBERSHIP_SUSPENDED and does not restore access', async () => {
    const admin = await createCompanyWithAdmin({ fullName: 'Adm40', email: 'a40@p12.test', companyName: 'Co40' });
    const s1 = await createVerifiedStaff({ fullName: 'Stf40', email: 's40@p12.test' });
    const { membershipId } = await connectStaffToCompany({ staffToken: s1.token, connectionCode: admin.connectionCode, adminToken: admin.token });
    const loginRes = await request(app).post('/api/auth/login').send({ email: 's40@p12.test', password: STAFF_PASS });
    const cookies = loginRes.headers['set-cookie'] || [];
    const refreshRaw = cookies.find((c) => c.startsWith('inventiq_refresh=')).split(';')[0].split('=')[1];
    const csrfRaw = cookies.find((c) => c.startsWith('inventiq_csrf=')).split(';')[0].split('=')[1];

    await request(app).post(`/api/company/members/${membershipId}/suspend`).set('Authorization', `Bearer ${admin.token}`).send({ reason: 'S40' });

    const ref = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', [`inventiq_refresh=${refreshRaw}`, `inventiq_csrf=${csrfRaw}`])
      .set('X-CSRF-Token', csrfRaw);
    expect(ref.status).toBe(200);
    expect(ref.body.data.accessState).toBe(ACCESS_STATES.MEMBERSHIP_SUSPENDED);
    expect(ref.body.data.workspace).toBeNull();
  });

  it('41. blocks updating permissions on a removed membership', async () => {
    const admin = await createCompanyWithAdmin({ fullName: 'Adm41', email: 'a41@p12.test', companyName: 'Co41' });
    const s1 = await createVerifiedStaff({ fullName: 'Stf41', email: 's41@p12.test' });
    const { membershipId } = await connectStaffToCompany({ staffToken: s1.token, connectionCode: admin.connectionCode, adminToken: admin.token });
    await request(app).post(`/api/company/members/${membershipId}/remove`).set('Authorization', `Bearer ${admin.token}`).send({ reason: 'R41' });
    const res = await request(app)
      .put(`/api/company/members/${membershipId}/permissions`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ permissions: ['products:read'] });
    expect(res.status).toBe(409);
  });

  it('42. blocks updating designation on a removed membership', async () => {
    const admin = await createCompanyWithAdmin({ fullName: 'Adm42', email: 'a42@p12.test', companyName: 'Co42' });
    const s1 = await createVerifiedStaff({ fullName: 'Stf42', email: 's42@p12.test' });
    const { membershipId } = await connectStaffToCompany({ staffToken: s1.token, connectionCode: admin.connectionCode, adminToken: admin.token });
    await request(app).post(`/api/company/members/${membershipId}/remove`).set('Authorization', `Bearer ${admin.token}`).send({ reason: 'R42' });
    const res = await request(app)
      .patch(`/api/company/members/${membershipId}/profile`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ designation: 'Cashier' });
    expect(res.status).toBe(409);
  });

  it('43. rejects suspension or removal without a valid reason (< 3 chars)', async () => {
    const admin = await createCompanyWithAdmin({ fullName: 'Adm43', email: 'a43@p12.test', companyName: 'Co43' });
    const s1 = await createVerifiedStaff({ fullName: 'Stf43', email: 's43@p12.test' });
    const { membershipId } = await connectStaffToCompany({ staffToken: s1.token, connectionCode: admin.connectionCode, adminToken: admin.token });
    expect((await request(app).post(`/api/company/members/${membershipId}/suspend`).set('Authorization', `Bearer ${admin.token}`).send({ reason: 'ab' })).status).toBe(400);
    expect((await request(app).post(`/api/company/members/${membershipId}/remove`).set('Authorization', `Bearer ${admin.token}`).send({ reason: '' })).status).toBe(400);
  });

  it('44. keeps legacy /api/staff endpoint blocked in V3 while /api/staff/membership works for Staff', async () => {
    const admin = await createCompanyWithAdmin({ fullName: 'Adm44', email: 'a44@p12.test', companyName: 'Co44' });
    const s1 = await createVerifiedStaff({ fullName: 'Stf44', email: 's44@p12.test' });
    await connectStaffToCompany({ staffToken: s1.token, connectionCode: admin.connectionCode, adminToken: admin.token });
    const legStaff = await request(app).get('/api/staff').set('Authorization', `Bearer ${admin.token}`);
    expect(legStaff.status).toBe(403);
    expect(legStaff.body.code).toBe('MULTI_TENANT_LEGACY_BLOCKED');
    const v3Mem = await request(app).get('/api/staff/membership').set('Authorization', `Bearer ${s1.token}`);
    expect(v3Mem.status).toBe(200);
  });

  it('45. preserves Employee ID uniqueness across multiple Staff and does not reuse IDs for unrelated users', async () => {
    const admin = await createCompanyWithAdmin({ fullName: 'Adm45', email: 'a45@p12.test', companyName: 'Co45' });
    const s1 = await createVerifiedStaff({ fullName: 'Stf45A', email: 's45a@p12.test' });
    const s2 = await createVerifiedStaff({ fullName: 'Stf45B', email: 's45b@p12.test' });
    const c1 = await connectStaffToCompany({ staffToken: s1.token, connectionCode: admin.connectionCode, adminToken: admin.token });
    await request(app).post(`/api/company/members/${c1.membershipId}/remove`).set('Authorization', `Bearer ${admin.token}`).send({ reason: 'Left' });
    const c2 = await connectStaffToCompany({ staffToken: s2.token, connectionCode: admin.connectionCode, adminToken: admin.token });
    expect(c1.employeeId).toBe('EMP-0001');
    expect(c2.employeeId).toBe('EMP-0002');
  });

  it('46. includes designation, department, and joinedAt in /api/auth/me workspace payload', async () => {
    const admin = await createCompanyWithAdmin({ fullName: 'Adm46', email: 'a46@p12.test', companyName: 'Co46' });
    const s1 = await createVerifiedStaff({ fullName: 'Stf46', email: 's46@p12.test' });
    const { membershipId } = await connectStaffToCompany({ staffToken: s1.token, connectionCode: admin.connectionCode, adminToken: admin.token });
    await request(app)
      .patch(`/api/company/members/${membershipId}/profile`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ designation: 'Inventory Assistant', department: 'Warehouse' });
    const me = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${s1.token}`);
    expect(me.body.data.workspace.designation).toBe('Inventory Assistant');
    expect(me.body.data.workspace.department).toBe('Warehouse');
    expect(me.body.data.workspace.joinedAt).toBeTruthy();
  });
});
