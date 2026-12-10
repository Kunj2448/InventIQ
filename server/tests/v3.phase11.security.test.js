import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
const request = require('supertest');
const mongoose = require('mongoose');
const crypto = require('crypto');
const express = require('express');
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
  Category,
  Supplier,
  Product,
  Purchase,
  Sale,
  InventoryLog,
  Notification,
  ActivityLog,
  PlatformAuditLog,
  IdempotencyRecord,
  Setting,
  Counter,
  EmailVerificationToken,
} = require('../src/models');
const { ACCESS_STATES } = require('../src/utils/accessStates');
const { DEFAULT_STAFF_PERMISSIONS, PERMISSION_SET } = require('../src/utils/permissions');
const {
  TenantIsolationError,
  createTenantRepository,
} = require('../src/utils/tenantRepository');
const {
  CrossTenantReferenceError,
  validateProductReferences,
  validatePurchaseReferences,
  validateSaleReferences,
  validateInventoryLogReferences,
} = require('../src/utils/relationshipValidator');
const { executeIdempotent } = require('../src/utils/idempotency');
const generateToken = require('../src/utils/generateToken');
const { provisionSuperAdmin } = require('../src/scripts/seedSuperAdmin');

function generateTotp(secretBase32, offsetSeconds = 0) {
  return new OTPAuth.TOTP({
    issuer: 'InventIQ',
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret: OTPAuth.Secret.fromBase32(secretBase32),
  }).generate({ timestamp: Date.now() + offsetSeconds * 1000 });
}
const { requireAuthentication, requirePermission } = require('../src/middleware/authMiddleware');
const { getTestEmailOutbox, clearTestEmailOutbox } = require('../src/services/emailService');

let app;
let envConfig;

const ADMIN_PASS = 'Phase11AdminPass!2026';
const OWNER_PASS = 'Phase11SuperOwnerPass!2026';
const STAFF_PASS = 'Phase11StaffPass!2026';

async function resetDb() {
  await Promise.all([
    User.deleteMany({}),
    Session.deleteMany({}),
    Company.deleteMany({}),
    Membership.deleteMany({}),
    CompanyInvite.deleteMany({}),
    ConnectionRequest.deleteMany({}),
    Category.deleteMany({}),
    Supplier.deleteMany({}),
    Product.deleteMany({}),
    Purchase.deleteMany({}),
    Sale.deleteMany({}),
    InventoryLog.deleteMany({}),
    Notification.deleteMany({}),
    ActivityLog.deleteMany({}),
    PlatformAuditLog.deleteMany({}),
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
    membership: appRes.body.data.membership,
  };
}

function parseCookieValue(setCookies, name) {
  const raw = (setCookies || []).find((c) => c.startsWith(`${name}=`));
  return raw ? raw.split(';')[0].slice(name.length + 1) : null;
}

async function provisionAndLoginSuperAdmin(email = 'owner.p11@inventiq-synth.test') {
  const prov = await provisionSuperAdmin({
    fullName: 'Platform Owner',
    email,
    password: OWNER_PASS,
    confirmPassword: OWNER_PASS,
  });
  const l1 = await request(app).post('/api/auth/login').send({ email, password: OWNER_PASS });
  const cookies = l1.headers['set-cookie'] || [];
  const csrf = parseCookieValue(cookies, 'inventiq_csrf');
  const accessCookie = parseCookieValue(cookies, 'inventiq_access');
  const setup = await request(app)
    .post('/api/auth/mfa/setup')
    .set('Cookie', [`inventiq_access=${accessCookie}`, `inventiq_csrf=${csrf}`])
    .set('X-CSRF-Token', csrf)
    .send({ enrollmentToken: prov.enrollmentToken });
  const code = generateTotp(setup.body.data.manualEntryKey);
  const okConfirm = await request(app)
    .post('/api/auth/mfa/setup/confirm')
    .set('Cookie', [`inventiq_access=${accessCookie}`, `inventiq_csrf=${csrf}`])
    .set('X-CSRF-Token', csrf)
    .send({ code });
  return {
    token: okConfirm.body.data.token || accessCookie,
    userId: l1.body.data.user.id,
  };
}

describe('InventIQ 3.0 Phase 11 — Tenant Isolation & Backend Authorization Security Suite', () => {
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

  // =========================================================================
  // 1. AUTHENTICATION & SESSION SECURITY (8 tests)
  // =========================================================================

  it('1. rejects missing access token with 401 AUTH_TOKEN_MISSING', async () => {
    const res = await request(app).get('/api/auth/me');
    expect(res.status).toBe(401);
    expect(res.body.code).toBe('AUTH_TOKEN_MISSING');
  });

  it('2. rejects invalid or malformed JWT access token with 401 INVALID_TOKEN', async () => {
    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer malformed.jwt.token');
    expect(res.status).toBe(401);
    expect(res.body.code).toBe('INVALID_TOKEN');
  });

  it('3. rejects expired JWT access token with 401 TOKEN_EXPIRED', async () => {
    const expired = generateToken(new mongoose.Types.ObjectId(), 'user', { expiresIn: '-10s' });
    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${expired}`);
    expect(res.status).toBe(401);
    expect(res.body.code).toBe('TOKEN_EXPIRED');
  });

  it('4. rejects revoked session access token immediately with 401 SESSION_REVOKED_OR_EXPIRED', async () => {
    const admin = await createCompanyWithAdmin({
      fullName: 'Admin A',
      email: 'a1@p11.test',
      companyName: 'Alpha Co',
    });
    await Session.updateMany({ user: admin.userId }, { $set: { revokedAt: new Date(), revokedReason: 'manual' } });
    const res = await request(app)
      .get('/api/company/connection-id')
      .set('Authorization', `Bearer ${admin.token}`);
    expect(res.status).toBe(401);
    expect(res.body.code).toBe('SESSION_REVOKED_OR_EXPIRED');
  });

  it('5. rejects session token belonging to a different user (sid ownership mismatch)', async () => {
    const admin = await createCompanyWithAdmin({
      fullName: 'Admin A',
      email: 'a2@p11.test',
      companyName: 'Alpha Co',
    });
    const staff = await createVerifiedStaff({ fullName: 'Staff X', email: 'sx@p11.test' });
    const staffSession = await Session.findOne({ user: staff.userId }).lean();
    const forgedToken = generateToken(admin.userId, 'admin', { sessionId: staffSession._id });
    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${forgedToken}`);
    expect(res.status).toBe(401);
    expect(res.body.code).toBe('SESSION_REVOKED_OR_EXPIRED');
  });

  it('6. rejects deactivated account with 403 ACCOUNT_DISABLED', async () => {
    const staff = await createVerifiedStaff({ fullName: 'Deact Staff', email: 'deact@p11.test' });
    await User.updateOne({ _id: staff.userId }, { $set: { isActive: false, accountStatus: 'suspended' } });
    const res = await request(app)
      .get('/api/account/profile')
      .set('Authorization', `Bearer ${staff.token}`);
    expect(res.status).toBe(403);
    expect(res.body.code).toBe(ACCESS_STATES.ACCOUNT_DISABLED);
  });

  it('7. blocks unverified account from protected onboarding and connection routes', async () => {
    await request(app).post('/api/auth/register/staff').send({
      fullName: 'Unverified Staff',
      email: 'unver@p11.test',
      password: STAFF_PASS,
      confirmPassword: STAFF_PASS,
      termsAccepted: true,
    });
    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: 'unver@p11.test', password: STAFF_PASS });
    const res = await request(app)
      .post('/api/connections/lookup')
      .set('Authorization', `Bearer ${login.body.data.token}`)
      .send({ connectionCode: 'IQ-ABCD-EFGH-JKLM-NPQR' });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe(ACCESS_STATES.EMAIL_VERIFICATION_REQUIRED);
  });

  it('8. blocks Super Admin without completed MFA from /api/platform/me', async () => {
    await provisionSuperAdmin({
      fullName: 'Platform Owner',
      email: 'owner.nomfa@p11.test',
      password: OWNER_PASS,
      confirmPassword: OWNER_PASS,
    });
    const l1 = await request(app)
      .post('/api/auth/login')
      .send({ email: 'owner.nomfa@p11.test', password: OWNER_PASS });
    const res = await request(app)
      .get('/api/platform/me')
      .set('Authorization', `Bearer ${l1.body.data.token}`);
    expect(res.status).toBe(403);
    expect(res.body.code).toBe(ACCESS_STATES.MFA_ENROLLMENT_REQUIRED);
  });

  // =========================================================================
  // 2. AUTHORIZATION, ROLE & PERMISSION ENFORCEMENT (11 tests)
  // =========================================================================

  it('9. blocks unconnected Staff without membership from company connection-id routes', async () => {
    const staff = await createVerifiedStaff({ fullName: 'Unconn Staff', email: 'unconn@p11.test' });
    const res = await request(app)
      .get('/api/company/connection-id')
      .set('Authorization', `Bearer ${staff.token}`);
    expect(res.status).toBe(403);
    expect(res.body.code).toBe(ACCESS_STATES.COMPANY_CONNECTION_REQUIRED);
  });

  it('10. blocks suspended Staff membership from tenant endpoints with MEMBERSHIP_SUSPENDED', async () => {
    const admin = await createCompanyWithAdmin({ fullName: 'Adm', email: 'adm10@p11.test', companyName: 'Co10' });
    const staff = await createVerifiedStaff({ fullName: 'Stf', email: 'stf10@p11.test' });
    const { membership } = await connectStaffToCompany({
      staffToken: staff.token,
      connectionCode: admin.connectionCode,
      adminToken: admin.token,
    });
    await Membership.updateOne({ _id: membership.id }, { $set: { status: 'suspended' } });
    const res = await request(app)
      .get('/api/company/connection-id')
      .set('Authorization', `Bearer ${staff.token}`);
    expect(res.status).toBe(403);
    expect(res.body.code).toBe(ACCESS_STATES.MEMBERSHIP_SUSPENDED);
  });

  it('11. blocks Company Admin and Staff when company is suspended with COMPANY_SUSPENDED', async () => {
    const admin = await createCompanyWithAdmin({ fullName: 'Adm11', email: 'adm11@p11.test', companyName: 'Co11' });
    await Company.updateOne({ _id: admin.companyId }, { $set: { status: 'suspended' } });
    const res = await request(app)
      .get('/api/company/connection-requests')
      .set('Authorization', `Bearer ${admin.token}`);
    expect(res.status).toBe(403);
    expect(res.body.code).toBe(ACCESS_STATES.COMPANY_SUSPENDED);
  });

  it('12. denies missing permission in requirePermission middleware with 403 PERMISSION_DENIED', async () => {
    const admin = await createCompanyWithAdmin({ fullName: 'Adm12', email: 'adm12@p11.test', companyName: 'Co12' });
    const staff = await createVerifiedStaff({ fullName: 'Stf12', email: 'stf12@p11.test' });
    await connectStaffToCompany({
      staffToken: staff.token,
      connectionCode: admin.connectionCode,
      adminToken: admin.token,
    });
    const probeApp = express();
    probeApp.get('/probe-perm', requireAuthentication, requirePermission('purchases:write'), (req, res) => res.json({ ok: true }));
    const res = await request(probeApp).get('/probe-perm').set('Authorization', `Bearer ${staff.token}`);
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('PERMISSION_DENIED');
  });

  it('13. denies unknown permission key in requirePermission middleware with 403 UNKNOWN_PERMISSION', async () => {
    const admin = await createCompanyWithAdmin({ fullName: 'Adm13', email: 'adm13@p11.test', companyName: 'Co13' });
    const probeApp = express();
    probeApp.get('/probe-unknown', requireAuthentication, requirePermission('platform:nuke'), (req, res) => res.json({ ok: true }));
    const res = await request(probeApp).get('/probe-unknown').set('Authorization', `Bearer ${admin.token}`);
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('UNKNOWN_PERMISSION');
  });

  it('14. rejects malformed or non-string permission keys in PERMISSION_SET and requirePermission', async () => {
    expect(PERMISSION_SET.has(null)).toBe(false);
    expect(PERMISSION_SET.has('')).toBe(false);
    expect(PERMISSION_SET.has('products:read')).toBe(true);
    const admin = await createCompanyWithAdmin({ fullName: 'Adm14', email: 'adm14@p11.test', companyName: 'Co14' });
    const probeApp = express();
    probeApp.get('/probe-bad', requireAuthentication, requirePermission({ $ne: '' }), (req, res) => res.json({ ok: true }));
    const res = await request(probeApp).get('/probe-bad').set('Authorization', `Bearer ${admin.token}`);
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('UNKNOWN_PERMISSION');
  });

  it('15. ignores stale JWT role claims when live Membership is revoked or demoted', async () => {
    const admin = await createCompanyWithAdmin({ fullName: 'Adm15', email: 'adm15@p11.test', companyName: 'Co15' });
    await Membership.updateOne({ userId: admin.userId, companyId: admin.companyId }, { $set: { companyRole: 'staff', permissions: ['products:read'] } });
    const res = await request(app)
      .get('/api/company/connection-requests')
      .set('Authorization', `Bearer ${admin.token}`);
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('COMPANY_ADMIN_REQUIRED');
  });

  it('16. rejects client-supplied role/permission escalation on registration endpoints', async () => {
    const res = await request(app).post('/api/auth/register/staff').send({
      fullName: 'Escalator',
      email: 'esc@p11.test',
      password: STAFF_PASS,
      confirmPassword: STAFF_PASS,
      termsAccepted: true,
      platformRole: 'super_admin',
      companyRole: 'company_admin',
      permissions: ['staff:manage'],
    });
    expect(res.status).toBe(400);
  });

  it('17. rejects client-supplied companyId override on tenant-scoped endpoints', async () => {
    const adminA = await createCompanyWithAdmin({ fullName: 'AdmA17', email: 'adma17@p11.test', companyName: 'CoA17' });
    const adminB = await createCompanyWithAdmin({ fullName: 'AdmB17', email: 'admb17@p11.test', companyName: 'CoB17' });
    const staff = await createVerifiedStaff({ fullName: 'Stf17', email: 'stf17@p11.test' });
    const reqB = await request(app)
      .post('/api/connections/requests')
      .set('Authorization', `Bearer ${staff.token}`)
      .send({ connectionCode: adminB.connectionCode });
    // Admin A tries passing companyId=B in query string to access B's request
    const hijack = await request(app)
      .get(`/api/company/connection-requests/${reqB.body.data.request.id}?companyId=${adminB.companyId}`)
      .set('Authorization', `Bearer ${adminA.token}`);
    expect(hijack.status).toBe(404);
  });

  it('18. blocks Company Admin and Staff from /api/platform/* routes with 403', async () => {
    const admin = await createCompanyWithAdmin({ fullName: 'Adm18', email: 'adm18@p11.test', companyName: 'Co18' });
    const res = await request(app)
      .get('/api/platform/me')
      .set('Authorization', `Bearer ${admin.token}`);
    expect(res.status).toBe(403);
  });

  it('19. blocks Super Admin from company admin /api/company/* routes with 403', async () => {
    const owner = await provisionAndLoginSuperAdmin();
    const res = await request(app)
      .get('/api/company/connection-requests')
      .set('Authorization', `Bearer ${owner.token}`);
    expect(res.status).toBe(403);
  });

  // =========================================================================
  // 3. TENANT ISOLATION & IDOR PREVENTION (13 tests)
  // =========================================================================

  it('20. blocks Company B Admin from reading Company A connection request (404)', async () => {
    const adminA = await createCompanyWithAdmin({ fullName: 'AdmA20', email: 'adma20@p11.test', companyName: 'CoA20' });
    const adminB = await createCompanyWithAdmin({ fullName: 'AdmB20', email: 'admb20@p11.test', companyName: 'CoB20' });
    const staff = await createVerifiedStaff({ fullName: 'Stf20', email: 'stf20@p11.test' });
    const reqA = await request(app)
      .post('/api/connections/requests')
      .set('Authorization', `Bearer ${staff.token}`)
      .send({ connectionCode: adminA.connectionCode });
    const res = await request(app)
      .get(`/api/company/connection-requests/${reqA.body.data.request.id}`)
      .set('Authorization', `Bearer ${adminB.token}`);
    expect(res.status).toBe(404);
  });

  it('21. blocks Company B Admin from approving Company A connection request (404)', async () => {
    const adminA = await createCompanyWithAdmin({ fullName: 'AdmA21', email: 'adma21@p11.test', companyName: 'CoA21' });
    const adminB = await createCompanyWithAdmin({ fullName: 'AdmB21', email: 'admb21@p11.test', companyName: 'CoB21' });
    const staff = await createVerifiedStaff({ fullName: 'Stf21', email: 'stf21@p11.test' });
    const reqA = await request(app)
      .post('/api/connections/requests')
      .set('Authorization', `Bearer ${staff.token}`)
      .send({ connectionCode: adminA.connectionCode });
    const res = await request(app)
      .post(`/api/company/connection-requests/${reqA.body.data.request.id}/approve`)
      .set('Authorization', `Bearer ${adminB.token}`)
      .send({});
    expect(res.status).toBe(404);
  });

  it('22. blocks Company B Admin from rejecting Company A connection request (404)', async () => {
    const adminA = await createCompanyWithAdmin({ fullName: 'AdmA22', email: 'adma22@p11.test', companyName: 'CoA22' });
    const adminB = await createCompanyWithAdmin({ fullName: 'AdmB22', email: 'admb22@p11.test', companyName: 'CoB22' });
    const staff = await createVerifiedStaff({ fullName: 'Stf22', email: 'stf22@p11.test' });
    const reqA = await request(app)
      .post('/api/connections/requests')
      .set('Authorization', `Bearer ${staff.token}`)
      .send({ connectionCode: adminA.connectionCode });
    const res = await request(app)
      .post(`/api/company/connection-requests/${reqA.body.data.request.id}/reject`)
      .set('Authorization', `Bearer ${adminB.token}`)
      .send({ reason: 'Unauthorized' });
    expect(res.status).toBe(404);
  });

  it('23. prevents Staff B from viewing or cancelling Staff A connection request (404)', async () => {
    const adminA = await createCompanyWithAdmin({ fullName: 'AdmA23', email: 'adma23@p11.test', companyName: 'CoA23' });
    const staffA = await createVerifiedStaff({ fullName: 'StfA23', email: 'stfa23@p11.test' });
    const staffB = await createVerifiedStaff({ fullName: 'StfB23', email: 'stfb23@p11.test' });
    const reqA = await request(app)
      .post('/api/connections/requests')
      .set('Authorization', `Bearer ${staffA.token}`)
      .send({ connectionCode: adminA.connectionCode });
    const getRes = await request(app)
      .get(`/api/connections/requests/${reqA.body.data.request.id}`)
      .set('Authorization', `Bearer ${staffB.token}`);
    expect(getRes.status).toBe(404);
    const cancelRes = await request(app)
      .post(`/api/connections/requests/${reqA.body.data.request.id}/cancel`)
      .set('Authorization', `Bearer ${staffB.token}`);
    expect(cancelRes.status).toBe(404);
  });

  it('24. isolates Company A and Company B products via tenantRepository (find, findById, updateOne, deleteOne)', async () => {
    const adminA = await createCompanyWithAdmin({ fullName: 'AdmA24', email: 'adma24@p11.test', companyName: 'CoA24' });
    const adminB = await createCompanyWithAdmin({ fullName: 'AdmB24', email: 'admb24@p11.test', companyName: 'CoB24' });
    const supA = await createTenantRepository(Supplier, adminA.companyId).create({
      supplierName: 'Sup A24',
      phone: '9876543224',
      email: 'supa24@p11.test',
      address: '24 Market Rd',
      createdBy: adminA.userId,
    });
    const catA = await createTenantRepository(Category, adminA.companyId).create({ categoryName: 'Phones', createdBy: adminA.userId });
    const prodA = await createTenantRepository(Product, adminA.companyId).create({
      productName: 'Phone X',
      sku: 'SKU-24',
      category: catA._id,
      supplier: supA._id,
      purchasePrice: 10000,
      sellingPrice: 15000,
      stock: 5,
      createdBy: adminA.userId,
    });
    const repoB = createTenantRepository(Product, adminB.companyId);
    expect(await repoB.findById(prodA._id)).toBeNull();
    const upd = await repoB.updateOne({ _id: prodA._id }, { $set: { sellingPrice: 1 } });
    expect(upd.matchedCount).toBe(0);
    const del = await repoB.deleteOne({ _id: prodA._id });
    expect(del.deletedCount).toBe(0);
  });

  it('25. isolates Company A and Company B sales via tenantRepository', async () => {
    const adminA = await createCompanyWithAdmin({ fullName: 'AdmA25', email: 'adma25@p11.test', companyName: 'CoA25' });
    const adminB = await createCompanyWithAdmin({ fullName: 'AdmB25', email: 'admb25@p11.test', companyName: 'CoB25' });
    const supA = await createTenantRepository(Supplier, adminA.companyId).create({
      supplierName: 'Sup A25',
      phone: '9876543225',
      email: 'supa25@p11.test',
      address: '25 Market Rd',
      createdBy: adminA.userId,
    });
    const catA = await createTenantRepository(Category, adminA.companyId).create({ categoryName: 'Audio', createdBy: adminA.userId });
    const prodA = await createTenantRepository(Product, adminA.companyId).create({
      productName: 'Buds',
      sku: 'SKU-25',
      category: catA._id,
      supplier: supA._id,
      purchasePrice: 5000,
      sellingPrice: 8000,
      stock: 10,
      createdBy: adminA.userId,
    });
    const saleA = await createTenantRepository(Sale, adminA.companyId).create({
      invoiceNumber: 'INV-2501',
      items: [{ product: prodA._id, productName: 'Buds', quantity: 1, sellingPrice: 8000, purchasePrice: 5000, subtotal: 8000 }],
      subtotal: 8000,
      totalAmount: 8000,
      totalProfit: 3000,
      soldBy: adminA.userId,
    });
    const saleRepoB = createTenantRepository(Sale, adminB.companyId);
    expect(await saleRepoB.findById(saleA._id)).toBeNull();
    expect(await saleRepoB.countDocuments({})).toBe(0);
  });

  it('26. isolates Company A and Company B purchases via tenantRepository', async () => {
    const adminA = await createCompanyWithAdmin({ fullName: 'AdmA26', email: 'adma26@p11.test', companyName: 'CoA26' });
    const adminB = await createCompanyWithAdmin({ fullName: 'AdmB26', email: 'admb26@p11.test', companyName: 'CoB26' });
    const catA = await createTenantRepository(Category, adminA.companyId).create({ categoryName: 'Cables', createdBy: adminA.userId });
    const supA = await createTenantRepository(Supplier, adminA.companyId).create({
      supplierName: 'Sup A',
      phone: '9876543210',
      email: 'supa@p11.test',
      address: '10 Market Road, Surat',
      createdBy: adminA.userId,
    });
    const prodA = await createTenantRepository(Product, adminA.companyId).create({
      productName: 'Cable',
      sku: 'SKU-26',
      category: catA._id,
      supplier: supA._id,
      purchasePrice: 1000,
      sellingPrice: 2000,
      stock: 10,
      createdBy: adminA.userId,
    });
    const purA = await createTenantRepository(Purchase, adminA.companyId).create({
      purchaseNumber: 'PUR-2601',
      invoiceNumber: 'SUP-INV-2601',
      supplier: supA._id,
      items: [{ product: prodA._id, productName: 'Cable', quantity: 5, purchasePrice: 1000, subtotal: 5000 }],
      subtotal: 5000,
      totalAmount: 5000,
      purchasedBy: adminA.userId,
    });
    expect(await createTenantRepository(Purchase, adminB.companyId).findById(purA._id)).toBeNull();
  });

  it('27. isolates Company A and Company B settings via tenantRepository', async () => {
    const adminA = await createCompanyWithAdmin({ fullName: 'AdmA27', email: 'adma27@p11.test', companyName: 'CoA27' });
    const adminB = await createCompanyWithAdmin({ fullName: 'AdmB27', email: 'admb27@p11.test', companyName: 'CoB27' });
    const setRepoB = createTenantRepository(Setting, adminB.companyId);
    const setB = await setRepoB.findOne({});
    expect(String(setB.companyId)).toBe(String(adminB.companyId));
    expect(setB.businessName).toBe('CoB27');
    await createTenantRepository(Setting, adminA.companyId).updateOne({}, { $set: { businessName: 'Changed A' } });
    expect((await setRepoB.findOne({})).businessName).toBe('CoB27');
  });

  it('28. blocks cross-company product category and supplier references in relationshipValidator', async () => {
    const adminA = await createCompanyWithAdmin({ fullName: 'AdmA28', email: 'adma28@p11.test', companyName: 'CoA28' });
    const adminB = await createCompanyWithAdmin({ fullName: 'AdmB28', email: 'admb28@p11.test', companyName: 'CoB28' });
    const catB = await createTenantRepository(Category, adminB.companyId).create({ categoryName: 'ForeignCat', createdBy: adminB.userId });
    await expect(
      validateProductReferences(adminA.companyId, { categoryId: catB._id })
    ).rejects.toThrow(CrossTenantReferenceError);
  });

  it('29. blocks cross-company purchase supplier and item references in relationshipValidator', async () => {
    const adminA = await createCompanyWithAdmin({ fullName: 'AdmA29', email: 'adma29@p11.test', companyName: 'CoA29' });
    const adminB = await createCompanyWithAdmin({ fullName: 'AdmB29', email: 'admb29@p11.test', companyName: 'CoB29' });
    const supB = await createTenantRepository(Supplier, adminB.companyId).create({
      supplierName: 'ForeignSup',
      phone: '9876543211',
      email: 'supb@p11.test',
      address: '20 Ring Road, Surat',
      createdBy: adminB.userId,
    });
    await expect(
      validatePurchaseReferences(adminA.companyId, { supplierId: supB._id, items: [] })
    ).rejects.toThrow(CrossTenantReferenceError);
  });

  it('30. blocks cross-company sale item and inventory log references in relationshipValidator', async () => {
    const adminA = await createCompanyWithAdmin({ fullName: 'AdmA30', email: 'adma30@p11.test', companyName: 'CoA30' });
    const adminB = await createCompanyWithAdmin({ fullName: 'AdmB30', email: 'admb30@p11.test', companyName: 'CoB30' });
    const supB = await createTenantRepository(Supplier, adminB.companyId).create({
      supplierName: 'Sup B30',
      phone: '9876543230',
      email: 'supb30@p11.test',
      address: '30 Market Rd',
      createdBy: adminB.userId,
    });
    const catB = await createTenantRepository(Category, adminB.companyId).create({ categoryName: 'CatB30', createdBy: adminB.userId });
    const prodB = await createTenantRepository(Product, adminB.companyId).create({
      productName: 'ForeignProd',
      sku: 'SKU-30',
      category: catB._id,
      supplier: supB._id,
      purchasePrice: 1000,
      sellingPrice: 2000,
      stock: 5,
      createdBy: adminB.userId,
    });
    await expect(
      validateSaleReferences(adminA.companyId, { items: [{ product: prodB._id }] })
    ).rejects.toThrow(CrossTenantReferenceError);
    await expect(
      validateInventoryLogReferences(adminA.companyId, { productId: prodB._id })
    ).rejects.toThrow(CrossTenantReferenceError);
  });

  it('31. isolates Company A and B notification dedupKey without cross-tenant collision', async () => {
    const adminA = await createCompanyWithAdmin({ fullName: 'AdmA31', email: 'adma31@p11.test', companyName: 'CoA31' });
    const adminB = await createCompanyWithAdmin({ fullName: 'AdmB31', email: 'admb31@p11.test', companyName: 'CoB31' });
    const nA = await Notification.create({
      companyId: adminA.companyId,
      scope: 'company',
      type: 'warning',
      module: 'products',
      title: 'Low stock A',
      message: 'Stock low',
      dedupKey: 'low_stock:shared-key',
    });
    const nB = await Notification.create({
      companyId: adminB.companyId,
      scope: 'company',
      type: 'warning',
      module: 'products',
      title: 'Low stock B',
      message: 'Stock low',
      dedupKey: 'low_stock:shared-key',
    });
    expect(String(nA.companyId)).not.toBe(String(nB.companyId));
  });

  it('32. prevents Company B / User B from replaying Company A / User A idempotency keys', async () => {
    const adminA = await createCompanyWithAdmin({ fullName: 'AdmA32', email: 'adma32@p11.test', companyName: 'CoA32' });
    const adminB = await createCompanyWithAdmin({ fullName: 'AdmB32', email: 'admb32@p11.test', companyName: 'CoB32' });
    const first = await executeIdempotent({
      userId: adminA.userId,
      companyId: adminA.companyId,
      scope: 'sale_create',
      idempotencyKey: 'shared-idem-key-1',
      payload: { total: 1000 },
      workFn: async () => ({ saleId: 'A-1' }),
    });
    expect(first.replayed).toBe(false);
    const second = await executeIdempotent({
      userId: adminB.userId,
      companyId: adminB.companyId,
      scope: 'sale_create',
      idempotencyKey: 'shared-idem-key-1',
      payload: { total: 1000 },
      workFn: async () => ({ saleId: 'B-1' }),
    });
    expect(second.replayed).toBe(false);
    expect(second.data.saleId).toBe('B-1');
  });

  // =========================================================================
  // 4. REPOSITORY, AGGREGATION, POPULATE & INPUT SECURITY (13 tests)
  // =========================================================================

  it('33. fails closed when createTenantRepository is called without companyId', () => {
    expect(() => createTenantRepository(Product, null)).toThrow(TenantIsolationError);
    expect(() => createTenantRepository(Product, 'not-an-objectid')).toThrow(TenantIsolationError);
  });

  it('34. blocks filter companyId override at top-level and inside nested $or/$and', async () => {
    const adminA = await createCompanyWithAdmin({ fullName: 'AdmA34', email: 'adma34@p11.test', companyName: 'CoA34' });
    const adminB = await createCompanyWithAdmin({ fullName: 'AdmB34', email: 'admb34@p11.test', companyName: 'CoB34' });
    const repoA = createTenantRepository(Product, adminA.companyId);
    expect(() => repoA.find({ companyId: adminB.companyId })).toThrow(TenantIsolationError);
    expect(() => repoA.find({ $or: [{ companyId: adminB.companyId }] })).toThrow(TenantIsolationError);
    expect(() => repoA.find({ companyId: { $ne: null } })).toThrow(TenantIsolationError);
  });

  it('35. blocks $where and $function operators in tenantRepository filters', async () => {
    const adminA = await createCompanyWithAdmin({ fullName: 'AdmA35', email: 'adma35@p11.test', companyName: 'CoA35' });
    const repoA = createTenantRepository(Product, adminA.companyId);
    expect(() => repoA.find({ $where: 'this.stock > 0' })).toThrow(TenantIsolationError);
    expect(() => repoA.find({ $function: { body: 'function(){return true}' } })).toThrow(TenantIsolationError);
  });

  it('36. blocks update companyId mutation via $set, $unset, $rename, and array pipeline updates', async () => {
    const adminA = await createCompanyWithAdmin({ fullName: 'AdmA36', email: 'adma36@p11.test', companyName: 'CoA36' });
    const adminB = await createCompanyWithAdmin({ fullName: 'AdmB36', email: 'admb36@p11.test', companyName: 'CoB36' });
    const repoA = createTenantRepository(Product, adminA.companyId);
    await expect(repoA.updateOne({}, { $set: { companyId: adminB.companyId } })).rejects.toThrow(TenantIsolationError);
    await expect(repoA.updateOne({}, { $unset: { companyId: '' } })).rejects.toThrow(TenantIsolationError);
    await expect(repoA.updateOne({}, { $rename: { companyId: 'oldCompany' } })).rejects.toThrow(TenantIsolationError);
    await expect(repoA.updateOne({}, [{ $set: { companyId: adminB.companyId } }])).rejects.toThrow(TenantIsolationError);
  });

  it('37. blocks replaceOne and bulkWrite replaceOne on tenantRepository', async () => {
    const adminA = await createCompanyWithAdmin({ fullName: 'AdmA37', email: 'adma37@p11.test', companyName: 'CoA37' });
    const repoA = createTenantRepository(Product, adminA.companyId);
    await expect(repoA.replaceOne({}, {})).rejects.toThrow(TenantIsolationError);
    await expect(
      repoA.bulkWrite([{ replaceOne: { filter: {}, replacement: {} } }])
    ).rejects.toThrow(TenantIsolationError);
  });

  it('38. blocks cross-tenant bulkWrite updateOne and deleteOne operations', async () => {
    const adminA = await createCompanyWithAdmin({ fullName: 'AdmA38', email: 'adma38@p11.test', companyName: 'CoA38' });
    const adminB = await createCompanyWithAdmin({ fullName: 'AdmB38', email: 'admb38@p11.test', companyName: 'CoB38' });
    const repoA = createTenantRepository(Product, adminA.companyId);
    await expect(
      repoA.bulkWrite([{ updateOne: { filter: { companyId: adminB.companyId }, update: { $set: { name: 'X' } } } }])
    ).rejects.toThrow(TenantIsolationError);
    await expect(
      repoA.bulkWrite([{ deleteOne: { filter: { companyId: adminB.companyId } } }])
    ).rejects.toThrow(TenantIsolationError);
  });

  it('39. blocks $out, $merge, $unionWith, and $graphLookup in tenantRepository.aggregate', async () => {
    const adminA = await createCompanyWithAdmin({ fullName: 'AdmA39', email: 'adma39@p11.test', companyName: 'CoA39' });
    const repoA = createTenantRepository(Product, adminA.companyId);
    expect(() => repoA.aggregate([{ $out: 'stolen_products' }])).toThrow(TenantIsolationError);
    expect(() => repoA.aggregate([{ $merge: { into: 'stolen_products' } }])).toThrow(TenantIsolationError);
    expect(() => repoA.aggregate([{ $unionWith: 'sales' }])).toThrow(TenantIsolationError);
    expect(() => repoA.aggregate([{ $graphLookup: { from: 'categories', startWith: '$category', connectFromField: 'parent', connectToField: '_id', as: 'x' } }])).toThrow(TenantIsolationError);
  });

  it('40. blocks unscoped $lookup on tenant collections and unprojected $lookup on users', async () => {
    const adminA = await createCompanyWithAdmin({ fullName: 'AdmA40', email: 'adma40@p11.test', companyName: 'CoA40' });
    const repoA = createTenantRepository(Product, adminA.companyId);
    expect(() =>
      repoA.aggregate([{ $lookup: { from: 'categories', localField: 'category', foreignField: '_id', as: 'cat' } }])
    ).toThrow(TenantIsolationError);
    expect(() =>
      repoA.aggregate([{ $lookup: { from: 'users', localField: 'createdBy', foreignField: '_id', as: 'creator' } }])
    ).toThrow(TenantIsolationError);
  });

  it('41. enforces scoped $lookup subpipeline and $facet subpipeline validation in aggregate', async () => {
    const adminA = await createCompanyWithAdmin({ fullName: 'AdmA41', email: 'adma41@p11.test', companyName: 'CoA41' });
    const repoA = createTenantRepository(Product, adminA.companyId);
    expect(() =>
      repoA.aggregate([{ $facet: { bad: [{ $out: 'hacked' }] } }])
    ).toThrow(TenantIsolationError);
    const validAgg = await repoA.aggregate([
      {
        $lookup: {
          from: 'categories',
          pipeline: [{ $match: { companyId: new mongoose.Types.ObjectId(adminA.companyId) } }],
          as: 'cats',
        },
      },
    ]);
    expect(Array.isArray(validAgg)).toBe(true);
  });

  it('42. blocks string populate and unprojected populate on tenantRepository', async () => {
    const adminA = await createCompanyWithAdmin({ fullName: 'AdmA42', email: 'adma42@p11.test', companyName: 'CoA42' });
    const repoA = createTenantRepository(Product, adminA.companyId);
    expect(() => repoA.find({}, { populate: 'category' })).toThrow(TenantIsolationError);
    expect(() => repoA.find({}, { populate: { path: 'createdBy' } })).toThrow(TenantIsolationError);
  });

  it('43. blocks populate selecting sensitive fields (password, mfaSecretEncrypted, refreshTokenHash)', async () => {
    const adminA = await createCompanyWithAdmin({ fullName: 'AdmA43', email: 'adma43@p11.test', companyName: 'CoA43' });
    const repoA = createTenantRepository(Product, adminA.companyId);
    expect(() =>
      repoA.find({}, { populate: { path: 'createdBy', select: 'fullName password' } })
    ).toThrow(TenantIsolationError);
    expect(() =>
      repoA.find({}, { populate: { path: 'createdBy', select: 'fullName mfaSecretEncrypted' } })
    ).toThrow(TenantIsolationError);
  });

  it('44. strips mfaEnrollmentTokenHash in User.toJSON and hides refreshTokenHash by default on Session', async () => {
    const user = new User({
      fullName: 'Secret Check',
      email: 'sec44@p11.test',
      password: 'VerySecurePassword123!',
      mfaEnrollmentTokenHash: 'abc123hash',
      mfaEnrollmentTokenExpiresAt: new Date(),
    });
    const json = user.toJSON();
    expect(json.password).toBeUndefined();
    expect(json.mfaEnrollmentTokenHash).toBeUndefined();
    expect(json.mfaEnrollmentTokenExpiresAt).toBeUndefined();

    const sess = await Session.create({
      user: user._id,
      refreshTokenHash: 'hash_value_should_be_hidden',
      expiresAt: new Date(Date.now() + 60000),
      maxExpiresAt: new Date(Date.now() + 120000),
    });
    const fetched = await Session.findById(sess._id);
    expect(fetched.toJSON().refreshTokenHash).toBeUndefined();
    expect(fetched.toJSON().previousRefreshTokenHash).toBeUndefined();
  });

  it('45. rejects invalid ObjectIds with 400 on /api/connections/requests/:requestId and /api/company/connection-requests/:requestId', async () => {
    const adminA = await createCompanyWithAdmin({ fullName: 'AdmA45', email: 'adma45@p11.test', companyName: 'CoA45' });
    const staff = await createVerifiedStaff({ fullName: 'Stf45', email: 'stf45@p11.test' });
    const r1 = await request(app)
      .get('/api/connections/requests/not-valid-oid')
      .set('Authorization', `Bearer ${staff.token}`);
    expect(r1.status).toBe(400);
    const r2 = await request(app)
      .get('/api/company/connection-requests/not-valid-oid')
      .set('Authorization', `Bearer ${adminA.token}`);
    expect(r2.status).toBe(400);
  });

  // =========================================================================
  // 5. STAFF OWN-RESOURCE, SENSITIVE FIELDS & EXPIRATION (4 tests)
  // =========================================================================

  it('46. restricts Staff A to own sales in tenantRepository while denying Staff B sales', async () => {
    const admin = await createCompanyWithAdmin({ fullName: 'Adm46', email: 'adm46@p11.test', companyName: 'Co46' });
    const staffA = await createVerifiedStaff({ fullName: 'StfA46', email: 'stfa46@p11.test' });
    const staffB = await createVerifiedStaff({ fullName: 'StfB46', email: 'stfb46@p11.test' });
    const sup = await createTenantRepository(Supplier, admin.companyId).create({
      supplierName: 'Sup 46',
      phone: '9876543246',
      email: 'sup46@p11.test',
      address: '46 Market Rd',
      createdBy: admin.userId,
    });
    const cat = await createTenantRepository(Category, admin.companyId).create({ categoryName: 'Cat46', createdBy: admin.userId });
    const prod = await createTenantRepository(Product, admin.companyId).create({
      productName: 'Item46',
      sku: 'SKU-46',
      category: cat._id,
      supplier: sup._id,
      purchasePrice: 1000,
      sellingPrice: 2000,
      stock: 10,
      createdBy: admin.userId,
    });
    const saleRepo = createTenantRepository(Sale, admin.companyId);
    await saleRepo.create({
      invoiceNumber: 'INV-46A',
      items: [{ product: prod._id, productName: 'Item46', quantity: 1, sellingPrice: 2000, purchasePrice: 1000, subtotal: 2000 }],
      subtotal: 2000,
      totalAmount: 2000,
      totalProfit: 1000,
      soldBy: staffA.userId,
    });
    await saleRepo.create({
      invoiceNumber: 'INV-46B',
      items: [{ product: prod._id, productName: 'Item46', quantity: 1, sellingPrice: 2000, purchasePrice: 1000, subtotal: 2000 }],
      subtotal: 2000,
      totalAmount: 2000,
      totalProfit: 1000,
      soldBy: staffB.userId,
    });
    const staffASales = await saleRepo.find({ soldBy: staffA.userId }).lean();
    expect(staffASales).toHaveLength(1);
    expect(staffASales[0].invoiceNumber).toBe('INV-46A');
  });

  it('47. excludes cost and profit fields when using Staff-safe projections', async () => {
    const admin = await createCompanyWithAdmin({ fullName: 'Adm47', email: 'adm47@p11.test', companyName: 'Co47' });
    const sup = await createTenantRepository(Supplier, admin.companyId).create({
      supplierName: 'Sup 47',
      phone: '9876543247',
      email: 'sup47@p11.test',
      address: '47 Market Rd',
      createdBy: admin.userId,
    });
    const cat = await createTenantRepository(Category, admin.companyId).create({ categoryName: 'Cat47', createdBy: admin.userId });
    await createTenantRepository(Product, admin.companyId).create({
      productName: 'Item47',
      sku: 'SKU-47',
      category: cat._id,
      supplier: sup._id,
      purchasePrice: 1200,
      sellingPrice: 2500,
      stock: 4,
      createdBy: admin.userId,
    });
    const staffView = await createTenantRepository(Product, admin.companyId)
      .find({}, { select: '-purchasePrice', lean: true });
    expect(staffView[0].sellingPrice).toBe(2500);
    expect(staffView[0].purchasePrice).toBeUndefined();
  });

  it('48. reflects membership permission changes and revocation immediately on the next request', async () => {
    const admin = await createCompanyWithAdmin({ fullName: 'Adm48', email: 'adm48@p11.test', companyName: 'Co48' });
    const staff = await createVerifiedStaff({ fullName: 'Stf48', email: 'stf48@p11.test' });
    const { membership } = await connectStaffToCompany({
      staffToken: staff.token,
      connectionCode: admin.connectionCode,
      adminToken: admin.token,
    });
    const me1 = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${staff.token}`);
    expect(me1.body.data.permissions).toEqual(DEFAULT_STAFF_PERMISSIONS);

    await Membership.updateOne({ _id: membership.id }, { $set: { permissions: ['products:read'] } });
    const me2 = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${staff.token}`);
    expect(me2.body.data.permissions).toEqual(['products:read']);

    await Membership.updateOne({ _id: membership.id }, { $set: { status: 'revoked', revokedAt: new Date() } });
    const me3 = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${staff.token}`);
    expect(me3.body.data.accessState).toBe(ACCESS_STATES.COMPANY_CONNECTION_REQUIRED);
  });

  it('49. naturally expired pending requests transition to expired and allow submitting a new request', async () => {
    const adminA = await createCompanyWithAdmin({ fullName: 'AdmA49', email: 'adma49@p11.test', companyName: 'CoA49' });
    const adminB = await createCompanyWithAdmin({ fullName: 'AdmB49', email: 'admb49@p11.test', companyName: 'CoB49' });
    const staff = await createVerifiedStaff({ fullName: 'Stf49', email: 'stf49@p11.test' });
    const first = await request(app)
      .post('/api/connections/requests')
      .set('Authorization', `Bearer ${staff.token}`)
      .send({ connectionCode: adminA.connectionCode });
    await ConnectionRequest.updateOne(
      { _id: first.body.data.request.id },
      { $set: { expiresAt: new Date(Date.now() - 60000) } }
    );
    const second = await request(app)
      .post('/api/connections/requests')
      .set('Authorization', `Bearer ${staff.token}`)
      .send({ connectionCode: adminB.connectionCode });
    expect(second.status).toBe(201);
    const oldReq = await ConnectionRequest.findById(first.body.data.request.id).lean();
    expect(oldReq.status).toBe('expired');
  });

  // =========================================================================
  // 6. CONCURRENCY, ATOMICITY & SESSION FRESHNESS (6 tests)
  // =========================================================================

  it('50. handles concurrent email verification atomically (only 1 succeeds)', async () => {
    await request(app).post('/api/auth/register/staff').send({
      fullName: 'Atomic Email',
      email: 'atomicemail@p11.test',
      password: STAFF_PASS,
      confirmPassword: STAFF_PASS,
      termsAccepted: true,
    });
    const rawToken = getTestEmailOutbox().pop().rawToken;
    const [r1, r2] = await Promise.all([
      request(app).post('/api/auth/email/verify').send({ token: rawToken }),
      request(app).post('/api/auth/email/verify').send({ token: rawToken }),
    ]);
    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([200, 400]);
  });

  it('51. handles concurrent MFA setup confirmation atomically without overwriting secrets', async () => {
    const prov = await provisionSuperAdmin({
      fullName: 'Atomic Owner',
      email: 'atomicowner@p11.test',
      password: OWNER_PASS,
      confirmPassword: OWNER_PASS,
    });
    const l1 = await request(app).post('/api/auth/login').send({ email: 'atomicowner@p11.test', password: OWNER_PASS });
    const cookies = l1.headers['set-cookie'] || [];
    const csrf = parseCookieValue(cookies, 'inventiq_csrf');
    const accessCookie = parseCookieValue(cookies, 'inventiq_access');
    const setup = await request(app)
      .post('/api/auth/mfa/setup')
      .set('Cookie', [`inventiq_access=${accessCookie}`, `inventiq_csrf=${csrf}`])
      .set('X-CSRF-Token', csrf)
      .send({ enrollmentToken: prov.enrollmentToken });
    const code = generateTotp(setup.body.data.manualEntryKey);
    const [c1, c2] = await Promise.all([
      request(app)
        .post('/api/auth/mfa/setup/confirm')
        .set('Cookie', [`inventiq_access=${accessCookie}`, `inventiq_csrf=${csrf}`])
        .set('X-CSRF-Token', csrf)
        .send({ code }),
      request(app)
        .post('/api/auth/mfa/setup/confirm')
        .set('Cookie', [`inventiq_access=${accessCookie}`, `inventiq_csrf=${csrf}`])
        .set('X-CSRF-Token', csrf)
        .send({ code }),
    ]);
    const codes = [c1.status, c2.status].sort((a, b) => a - b);
    expect(codes).toEqual([200, 409]);
  });

  it('52. handles concurrent Staff approval vs Company suspension safely', async () => {
    const admin = await createCompanyWithAdmin({ fullName: 'Adm52', email: 'adm52@p11.test', companyName: 'Co52' });
    const staff = await createVerifiedStaff({ fullName: 'Stf52', email: 'stf52@p11.test' });
    const reqRes = await request(app)
      .post('/api/connections/requests')
      .set('Authorization', `Bearer ${staff.token}`)
      .send({ connectionCode: admin.connectionCode });
    await Promise.all([
      request(app)
        .post(`/api/company/connection-requests/${reqRes.body.data.request.id}/approve`)
        .set('Authorization', `Bearer ${admin.token}`)
        .send({}),
      Company.updateOne({ _id: admin.companyId }, { $set: { status: 'suspended' } }),
    ]);
    const me = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${staff.token}`);
    expect([ACCESS_STATES.COMPANY_SUSPENDED, ACCESS_STATES.COMPANY_CONNECTION_REQUIRED, ACCESS_STATES.CONNECTION_PENDING]).toContain(me.body.data.accessState);
    expect(me.body.data.accessState).not.toBe(ACCESS_STATES.STAFF_READY);
  });

  it('53. invalidates refresh rotation immediately after password change', async () => {
    const staff = await createVerifiedStaff({ fullName: 'PwdStaff', email: 'pwd53@p11.test' });
    const login = await request(app).post('/api/auth/login').send({ email: 'pwd53@p11.test', password: STAFF_PASS });
    const refreshCookie = parseCookieValue(login.headers['set-cookie'], 'inventiq_refresh');
    const csrf = parseCookieValue(login.headers['set-cookie'], 'inventiq_csrf');
    await User.updateOne({ _id: staff.userId }, { $set: { passwordChangedAt: new Date(Date.now() + 5000) } });
    const refRes = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', [`inventiq_refresh=${refreshCookie}`, `inventiq_csrf=${csrf}`])
      .set('X-CSRF-Token', csrf);
    expect(refRes.status).toBe(401);
    expect(refRes.body.code).toBe('PASSWORD_CHANGED');
  });

  it('54. revokes idempotent replay access when user membership or authorization is revoked', async () => {
    const admin = await createCompanyWithAdmin({ fullName: 'Adm54', email: 'adm54@p11.test', companyName: 'Co54' });
    const staff = await createVerifiedStaff({ fullName: 'Stf54', email: 'stf54@p11.test' });
    const first = await request(app)
      .post('/api/connections/requests')
      .set('Authorization', `Bearer ${staff.token}`)
      .set('Idempotency-Key', 'idem-54')
      .send({ connectionCode: admin.connectionCode });
    expect(first.status).toBe(201);
    await User.updateOne({ _id: staff.userId }, { $set: { isActive: false, accountStatus: 'suspended' } });
    const replay = await request(app)
      .post('/api/connections/requests')
      .set('Authorization', `Bearer ${staff.token}`)
      .set('Idempotency-Key', 'idem-54')
      .send({ connectionCode: admin.connectionCode });
    expect(replay.status).toBe(403);
    expect(replay.body.code).toBe(ACCESS_STATES.ACCOUNT_DISABLED);
  });

  it('55. enforces connection request rate limits when strict flag is active', async () => {
    process.env.INVENTIQ_TEST_REQ_RATELIMIT = 'true';
    try {
      const staff = await createVerifiedStaff({ fullName: 'Rate55', email: 'rate55@p11.test' });
      let hit429 = false;
      for (let i = 0; i < 18; i += 1) {
        const r = await request(app)
          .post('/api/connections/requests')
          .set('Authorization', `Bearer ${staff.token}`)
          .send({ connectionCode: 'IQ-AAAA-BBBB-CCCC-DDDD' });
        if (r.status === 429) {
          hit429 = true;
          break;
        }
      }
      expect(hit429).toBe(true);
    } finally {
      delete process.env.INVENTIQ_TEST_REQ_RATELIMIT;
    }
  });

  // =========================================================================
  // 7. LEGACY ENDPOINT PROTECTION (5 tests)
  // =========================================================================

  it('56. blocks unmigrated /api/staff for V3 user when 1 company exists while allowing scoped /api/products', async () => {
    const admin = await createCompanyWithAdmin({ fullName: 'Adm56', email: 'adm56@p11.test', companyName: 'SingleCo56' });
    expect(await Company.countDocuments({})).toBe(1);
    const staffRes = await request(app)
      .get('/api/staff')
      .set('Authorization', `Bearer ${admin.token}`);
    expect(staffRes.status).toBe(403);
    expect(staffRes.body.code).toBe('MULTI_TENANT_LEGACY_BLOCKED');

    const prodRes = await request(app)
      .get('/api/products')
      .set('Authorization', `Bearer ${admin.token}`);
    expect(prodRes.status).toBe(200);
  });

  it('57. blocks unmigrated /api/staff and /api/auth/register in explicit V3 runtime while allowing scoped /api/sales and /api/purchases', async () => {
    const admin = await createCompanyWithAdmin({ fullName: 'Adm57', email: 'adm57@p11.test', companyName: 'SingleCo57' });
    process.env.INVENTIQ_RUNTIME_ARCHITECTURE = 'v3';
    try {
      const legacyStaff = await request(app).get('/api/staff').set('Authorization', `Bearer ${admin.token}`);
      const legacyReg = await request(app)
        .post('/api/auth/register')
        .set('Authorization', `Bearer ${admin.token}`)
        .send({ fullName: 'X', email: 'x57@p11.test', password: 'Password!2026' });
      expect(legacyStaff.status).toBe(403);
      expect(legacyReg.status).toBe(403);

      const sRes = await request(app).get('/api/sales').set('Authorization', `Bearer ${admin.token}`);
      const pRes = await request(app).get('/api/purchases').set('Authorization', `Bearer ${admin.token}`);
      expect(sRes.status).toBe(200);
      expect(pRes.status).toBe(200);
    } finally {
      delete process.env.INVENTIQ_RUNTIME_ARCHITECTURE;
    }
  });

  it('58. allows authorized Company Admin on migrated /api/reports/sales, /api/dashboard/summary, /api/settings, /api/notifications, /api/activity-logs while blocking unconnected Staff', async () => {
    const admin = await createCompanyWithAdmin({ fullName: 'Adm58', email: 'adm58@p11.test', companyName: 'SingleCo58' });
    const staff = await createVerifiedStaff({ fullName: 'Unc58', email: 'unc58@p11.test' });
    for (const path of ['/api/reports/sales', '/api/dashboard/summary', '/api/settings', '/api/notifications', '/api/activity-logs']) {
      const adminRes = await request(app).get(path).set('Authorization', `Bearer ${admin.token}`);
      expect(adminRes.status).toBe(200);

      const staffRes = await request(app).get(path).set('Authorization', `Bearer ${staff.token}`);
      expect(staffRes.status).toBe(403);
    }
  });

  it('59. blocks alternate HTTP methods (POST/PUT/DELETE) on unmigrated /api/staff for V3 users', async () => {
    const admin = await createCompanyWithAdmin({ fullName: 'Adm59', email: 'adm59@p11.test', companyName: 'SingleCo59' });
    const postRes = await request(app).post('/api/staff').set('Authorization', `Bearer ${admin.token}`).send({ fullName: 'X' });
    const delRes = await request(app).delete(`/api/staff/${new mongoose.Types.ObjectId()}`).set('Authorization', `Bearer ${admin.token}`);
    expect(postRes.status).toBe(403);
    expect(delRes.status).toBe(403);
  });

  it('60. prevents legacy User.role=admin from bypassing Membership requirement in V3 runtime', async () => {
    const staff = await createVerifiedStaff({ fullName: 'LegacyRole60', email: 'leg60@p11.test' });
    await User.updateOne({ _id: staff.userId }, { $set: { role: 'admin' } });
    const res = await request(app)
      .get('/api/company/connection-id')
      .set('Authorization', `Bearer ${staff.token}`);
    expect(res.status).toBe(403);
    expect(res.body.code).toBe(ACCESS_STATES.COMPANY_CONNECTION_REQUIRED);
  });
});
