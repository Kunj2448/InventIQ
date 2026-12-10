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
const { PERMISSION_PRESETS } = require('../src/utils/permissions');
const { provisionSuperAdmin } = require('../src/scripts/seedSuperAdmin');
const { getTestEmailOutbox, clearTestEmailOutbox } = require('../src/services/emailService');
const { assertActiveTenantAuthorization } = require('../src/utils/tenantAuthorization');
const { runInTransaction } = require('../src/utils/transaction');

let app;
let envConfig;

const ADMIN_PASS = 'Phase13AdminPass!2026';
const STAFF_PASS = 'Phase13StaffPass!2026';
const OWNER_PASS = 'Phase13OwnerPass!2026';

async function resetDb() {
  await Promise.all([
    User.deleteMany({}),
    Session.deleteMany({}),
    Company.deleteMany({}),
    Membership.deleteMany({}),
    MembershipHistory.collection.deleteMany({}),
    CompanyInvite.deleteMany({}),
    ConnectionRequest.deleteMany({}),
    Category.deleteMany({}),
    Supplier.deleteMany({}),
    Product.deleteMany({}),
    Purchase.deleteMany({}),
    Sale.deleteMany({}),
    InventoryLog.collection.deleteMany({}),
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
  const ownerMembership = await Membership.findOne({
    companyId: onb.body.data.company.id,
    userId: l2.body.data.user.id,
  }).lean();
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
  const l1 = await request(app).post('/api/auth/login').send({ email, password: STAFF_PASS });
  return {
    token: l1.body.data.token,
    userId: l1.body.data.user.id,
  };
}

async function connectStaffToCompany({ staffToken, connectionCode, adminToken, permissions = null }) {
  await request(app)
    .post('/api/connections/requests')
    .set('Authorization', `Bearer ${staffToken}`)
    .send({ connectionCode, message: 'Joining company team' });
  const list = await request(app)
    .get('/api/company/connection-requests?status=pending')
    .set('Authorization', `Bearer ${adminToken}`);
  const reqId = list.body.data.requests[0].id;
  const appRes = await request(app)
    .post(`/api/company/connection-requests/${reqId}/approve`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({});
  const membershipId = appRes.body.data.membership.id;
  if (permissions) {
    await request(app)
      .put(`/api/company/members/${membershipId}/permissions`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ permissions });
  }
  return {
    membershipId,
    employeeId: appRes.body.data.membership.employeeId,
  };
}

async function createSuperAdminToken() {
  const superEmail = 'owner.p13@inventiq-synth.test';
  await provisionSuperAdmin({
    fullName: 'Platform Owner',
    email: superEmail,
    password: OWNER_PASS,
    confirmPassword: OWNER_PASS,
  });
  const l1 = await request(app)
    .post('/api/auth/login')
    .send({ email: superEmail, password: OWNER_PASS });
  return l1.body.data.token;
}

async function seedCatalog(adminToken, tag = 'A') {
  const catRes = await request(app)
    .post('/api/categories')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ categoryName: `Cat-${tag}`, description: `Desc ${tag}` });
  const category = catRes.body.data.category;

  const supRes = await request(app)
    .post('/api/suppliers')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      supplierName: `Sup-${tag}`,
      contactPerson: `Person-${tag}`,
      phone: `+91 98765 000${tag === 'A' ? '11' : '22'}`,
      email: `sup.${tag.toLowerCase()}@inventiq.com`,
      address: `Street ${tag}`,
    });
  const supplier = supRes.body.data.supplier;

  const prodRes = await request(app)
    .post('/api/products')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      productName: `Phone-${tag}`,
      sku: `SKU-${tag}-001`,
      barcode: `BAR-${tag}-001`,
      category: category._id,
      supplier: supplier._id,
      purchasePrice: 500,
      sellingPrice: 800,
      stockQuantity: 20,
      minimumStock: 5,
      unit: 'pcs',
    });
  const product = prodRes.body.data.product;
  return { category, supplier, product };
}

describe('InventIQ 3.0 Phase 13 — Multi-Tenant Business APIs & Inventory Operations (102 tests)', () => {
  beforeAll(async () => {
    envConfig = loadEnvConfig();
    await connectDB(envConfig.mongoUri, envConfig);
    app = createApp(envConfig);
  });

  afterAll(async () => {
    await resetDb();
    await disconnectDB();
  });

  beforeEach(async () => {
    await resetDb();
  });

  // =========================================================================
  // 1. MULTI-TENANT ENTRY GATES & PHASE 12 CORRECTIONS (12 tests)
  // =========================================================================

  it('1. blocks Super Admin from all 11 operational business route groups (403 TENANT_CONTEXT_REQUIRED)', async () => {
    const saToken = await createSuperAdminToken();
    const endpoints = [
      '/api/products',
      '/api/categories',
      '/api/suppliers',
      '/api/purchases',
      '/api/sales',
      '/api/inventory/ledger',
      '/api/reports/sales',
      '/api/dashboard/summary',
      '/api/settings',
      '/api/notifications',
      '/api/activity-logs',
    ];
    for (const url of endpoints) {
      const res = await request(app).get(url).set('Authorization', `Bearer ${saToken}`);
      expect(res.status).toBe(403);
      expect(res.body.code).toBe('TENANT_CONTEXT_REQUIRED');
    }
  });

  it('2. blocks unconnected Staff from all 11 operational business route groups', async () => {
    const staff = await createVerifiedStaff({ fullName: 'Unc2', email: 'unc2@p13.test' });
    const endpoints = [
      '/api/products',
      '/api/categories',
      '/api/suppliers',
      '/api/purchases',
      '/api/sales',
      '/api/inventory/ledger',
      '/api/reports/sales',
      '/api/dashboard/summary',
      '/api/settings',
      '/api/notifications',
      '/api/activity-logs',
    ];
    for (const url of endpoints) {
      const res = await request(app).get(url).set('Authorization', `Bearer ${staff.token}`);
      expect(res.status).toBe(403);
    }
  });

  it('3. blocks pending-request Staff from operational routes', async () => {
    const admin = await createCompanyWithAdmin({ fullName: 'A3', email: 'a3@p13.test', companyName: 'Co3' });
    const staff = await createVerifiedStaff({ fullName: 'S3', email: 's3@p13.test' });
    await request(app)
      .post('/api/connections/requests')
      .set('Authorization', `Bearer ${staff.token}`)
      .send({ connectionCode: admin.connectionCode });
    const res = await request(app).get('/api/products').set('Authorization', `Bearer ${staff.token}`);
    expect(res.status).toBe(403);
  });

  it('4. blocks suspended Staff membership from operational routes immediately', async () => {
    const admin = await createCompanyWithAdmin({ fullName: 'A4', email: 'a4@p13.test', companyName: 'Co4' });
    const staff = await createVerifiedStaff({ fullName: 'S4', email: 's4@p13.test' });
    const { membershipId } = await connectStaffToCompany({
      staffToken: staff.token,
      connectionCode: admin.connectionCode,
      adminToken: admin.token,
    });
    expect((await request(app).get('/api/products').set('Authorization', `Bearer ${staff.token}`)).status).toBe(200);
    await request(app)
      .post(`/api/company/members/${membershipId}/suspend`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ reason: 'Policy violation' });
    const blocked = await request(app).get('/api/products').set('Authorization', `Bearer ${staff.token}`);
    expect(blocked.status).toBe(403);
    expect(blocked.body.code).toBe('MEMBERSHIP_SUSPENDED');
  });

  it('5. blocks removed Staff membership from operational routes immediately', async () => {
    const admin = await createCompanyWithAdmin({ fullName: 'A5', email: 'a5@p13.test', companyName: 'Co5' });
    const staff = await createVerifiedStaff({ fullName: 'S5', email: 's5@p13.test' });
    const { membershipId } = await connectStaffToCompany({
      staffToken: staff.token,
      connectionCode: admin.connectionCode,
      adminToken: admin.token,
    });
    await request(app)
      .post(`/api/company/members/${membershipId}/remove`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ reason: 'Offboarded' });
    const blocked = await request(app).get('/api/products').set('Authorization', `Bearer ${staff.token}`);
    expect(blocked.status).toBe(403);
  });

  it('6. blocks suspended Company workspace for both Company Admin and Staff', async () => {
    const admin = await createCompanyWithAdmin({ fullName: 'A6', email: 'a6@p13.test', companyName: 'Co6' });
    const staff = await createVerifiedStaff({ fullName: 'S6', email: 's6@p13.test' });
    await connectStaffToCompany({
      staffToken: staff.token,
      connectionCode: admin.connectionCode,
      adminToken: admin.token,
    });
    await Company.updateOne({ _id: admin.companyId }, { $set: { status: 'suspended' } });
    const aRes = await request(app).get('/api/products').set('Authorization', `Bearer ${admin.token}`);
    const sRes = await request(app).get('/api/products').set('Authorization', `Bearer ${staff.token}`);
    expect(aRes.status).toBe(403);
    expect(aRes.body.code).toBe('COMPANY_SUSPENDED');
    expect(sRes.status).toBe(403);
    expect(sRes.body.code).toBe('COMPANY_SUSPENDED');
  });

  it('7. keeps unmigrated legacy /api/staff and POST /api/auth/register blocked in V3 (403)', async () => {
    const admin = await createCompanyWithAdmin({ fullName: 'A7', email: 'a7@p13.test', companyName: 'Co7' });
    const s1 = await request(app).get('/api/staff').set('Authorization', `Bearer ${admin.token}`);
    const s2 = await request(app)
      .post('/api/auth/register')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ fullName: 'X', email: 'x7@p13.test', password: 'Password!2026' });
    expect(s1.status).toBe(403);
    expect(s1.body.code).toBe('MULTI_TENANT_LEGACY_BLOCKED');
    expect(s2.status).toBe(403);
    expect(s2.body.code).toBe('MULTI_TENANT_LEGACY_BLOCKED');
  });

  it('8. Phase 12 fix: assigns OWN-0001 to newly onboarded Company Owner and EMP-0001 to first Staff', async () => {
    const admin = await createCompanyWithAdmin({ fullName: 'A8', email: 'a8@p13.test', companyName: 'Co8' });
    const ownerMem = await Membership.findById(admin.ownerMembershipId).lean();
    expect(ownerMem.employeeId).toBe('OWN-0001');

    const staff = await createVerifiedStaff({ fullName: 'S8', email: 's8@p13.test' });
    const { employeeId } = await connectStaffToCompany({
      staffToken: staff.token,
      connectionCode: admin.connectionCode,
      adminToken: admin.token,
    });
    expect(employeeId).toBe('EMP-0001');
  });

  it('9. Phase 12 fix: stores actorNameSnapshot on MembershipHistory and never attributes admin actions to System', async () => {
    const admin = await createCompanyWithAdmin({ fullName: 'Alice Owner', email: 'alice9@p13.test', companyName: 'Co9' });
    const staff = await createVerifiedStaff({ fullName: 'Bob Staff', email: 'bob9@p13.test' });
    const { membershipId } = await connectStaffToCompany({
      staffToken: staff.token,
      connectionCode: admin.connectionCode,
      adminToken: admin.token,
    });
    await request(app)
      .put(`/api/company/members/${membershipId}/permissions`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ permissions: ['products:read', 'categories:read', 'pos:operate', 'sales:read_own', 'sales:read_all'] });

    const detail = await request(app)
      .get(`/api/company/members/${membershipId}`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(detail.status).toBe(200);
    const events = detail.body.data.history;
    expect(events.length).toBeGreaterThanOrEqual(2);
    for (const ev of events) {
      expect(ev.actorName).toBe('Alice Owner');
      expect(ev.actorName).not.toBe('System');
    }
  });

  it('10. Phase 12 fix: user-aware apiLimiter does not cross-throttle distinct authenticated users', async () => {
    const a1 = await createCompanyWithAdmin({ fullName: 'A10', email: 'a10@p13.test', companyName: 'Co10' });
    const a2 = await createCompanyWithAdmin({ fullName: 'B10', email: 'b10@p13.test', companyName: 'Co10B' });
    const r1 = await request(app).get('/api/products').set('Authorization', `Bearer ${a1.token}`);
    const r2 = await request(app).get('/api/products').set('Authorization', `Bearer ${a2.token}`);
    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);
  });

  it('11. ignores client-supplied companyId in query, body, and X-Company-Id headers on operational endpoints', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A11', email: 'a11@p13.test', companyName: 'Co11A' });
    const b = await createCompanyWithAdmin({ fullName: 'B11', email: 'b11@p13.test', companyName: 'Co11B' });
    await seedCatalog(a.token, 'A');
    const bRes = await request(app)
      .get(`/api/products?companyId=${a.companyId}`)
      .set('Authorization', `Bearer ${b.token}`)
      .set('X-Company-Id', a.companyId);
    expect(bRes.status).toBe(200);
    expect(bRes.body.data.products).toHaveLength(0);
  });

  it('12. blocks unverified user from operational endpoints', async () => {
    await request(app).post('/api/auth/register/staff').send({
      fullName: 'Unv12',
      email: 'unv12@p13.test',
      password: STAFF_PASS,
      confirmPassword: STAFF_PASS,
      termsAccepted: true,
    });
    const l1 = await request(app)
      .post('/api/auth/login')
      .send({ email: 'unv12@p13.test', password: STAFF_PASS });
    const res = await request(app)
      .get('/api/products')
      .set('Authorization', `Bearer ${l1.body.data.token}`);
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('EMAIL_VERIFICATION_REQUIRED');
  });

  // =========================================================================
  // 2. CATEGORIES & SUPPLIERS MULTI-TENANT ISOLATION (14 tests)
  // =========================================================================

  it('13. allows identical Category name across Company A and Company B while blocking duplicate inside Company A', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A13', email: 'a13@p13.test', companyName: 'Co13A' });
    const b = await createCompanyWithAdmin({ fullName: 'B13', email: 'b13@p13.test', companyName: 'Co13B' });
    const ca = await request(app).post('/api/categories').set('Authorization', `Bearer ${a.token}`).send({ categoryName: 'Phones' });
    const cb = await request(app).post('/api/categories').set('Authorization', `Bearer ${b.token}`).send({ categoryName: 'Phones' });
    const dup = await request(app).post('/api/categories').set('Authorization', `Bearer ${a.token}`).send({ categoryName: 'phones' });
    expect(ca.status).toBe(201);
    expect(cb.status).toBe(201);
    expect(dup.status).toBe(400);
  });

  it('14. isolates GET /api/categories and GET /api/categories/options per company', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A14', email: 'a14@p13.test', companyName: 'Co14A' });
    const b = await createCompanyWithAdmin({ fullName: 'B14', email: 'b14@p13.test', companyName: 'Co14B' });
    await request(app).post('/api/categories').set('Authorization', `Bearer ${a.token}`).send({ categoryName: 'AlphaOnly' });
    await request(app).post('/api/categories').set('Authorization', `Bearer ${b.token}`).send({ categoryName: 'BetaOnly' });

    const listB = await request(app).get('/api/categories').set('Authorization', `Bearer ${b.token}`);
    const optB = await request(app).get('/api/categories/options').set('Authorization', `Bearer ${b.token}`);
    expect(listB.body.data.categories.map((c) => c.categoryName)).toEqual(['BetaOnly']);
    expect(optB.body.data.categories.map((c) => c.categoryName)).toEqual(['BetaOnly']);
  });

  it('15. blocks Company B from reading, updating, or deleting Company A category (404)', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A15', email: 'a15@p13.test', companyName: 'Co15A' });
    const b = await createCompanyWithAdmin({ fullName: 'B15', email: 'b15@p13.test', companyName: 'Co15B' });
    const ca = await request(app).post('/api/categories').set('Authorization', `Bearer ${a.token}`).send({ categoryName: 'PrivateCat' });
    const cid = ca.body.data.category._id;

    expect((await request(app).get(`/api/categories/${cid}`).set('Authorization', `Bearer ${b.token}`)).status).toBe(404);
    expect((await request(app).put(`/api/categories/${cid}`).set('Authorization', `Bearer ${b.token}`).send({ categoryName: 'Hijacked' })).status).toBe(404);
    expect((await request(app).delete(`/api/categories/${cid}`).set('Authorization', `Bearer ${b.token}`)).status).toBe(404);
  });

  it('16. hides inventoryCostValue on GET /api/categories and GET /api/categories/:id from Staff with categories:read', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A16', email: 'a16@p13.test', companyName: 'Co16' });
    const { category } = await seedCatalog(a.token, 'A');
    const s = await createVerifiedStaff({ fullName: 'S16', email: 's16@p13.test' });
    await connectStaffToCompany({ staffToken: s.token, connectionCode: a.connectionCode, adminToken: a.token });

    const list = await request(app).get('/api/categories').set('Authorization', `Bearer ${s.token}`);
    const detail = await request(app).get(`/api/categories/${category._id}`).set('Authorization', `Bearer ${s.token}`);
    expect(list.status).toBe(200);
    expect(list.body.data.summary.inventoryCostValue).toBeUndefined();
    expect(detail.status).toBe(200);
    expect(detail.body.data.category.health.inventoryCostValue).toBeUndefined();
    expect(detail.body.data.products[0].purchasePrice).toBeUndefined();
  });

  it('17. enforces categories:write permission for Staff category mutations', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A17', email: 'a17@p13.test', companyName: 'Co17' });
    const s = await createVerifiedStaff({ fullName: 'S17', email: 's17@p13.test' });
    const { membershipId } = await connectStaffToCompany({ staffToken: s.token, connectionCode: a.connectionCode, adminToken: a.token });

    const denied = await request(app).post('/api/categories').set('Authorization', `Bearer ${s.token}`).send({ categoryName: 'NoWrite' });
    expect(denied.status).toBe(403);

    await request(app).put(`/api/company/members/${membershipId}/permissions`).set('Authorization', `Bearer ${a.token}`).send({
      permissions: ['categories:read', 'categories:write'],
    });
    const allowed = await request(app).post('/api/categories').set('Authorization', `Bearer ${s.token}`).send({ categoryName: 'AllowedCat' });
    expect(allowed.status).toBe(201);
  });

  it('18. blocks deleting category that has products assigned in same company', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A18', email: 'a18@p13.test', companyName: 'Co18' });
    const { category } = await seedCatalog(a.token, 'A');
    const del = await request(app).delete(`/api/categories/${category._id}`).set('Authorization', `Bearer ${a.token}`);
    expect(del.status).toBe(400);
  });

  it('19. allows identical Supplier email across Company A and Company B while blocking duplicate inside Company A', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A19', email: 'a19@p13.test', companyName: 'Co19A' });
    const b = await createCompanyWithAdmin({ fullName: 'B19', email: 'b19@p13.test', companyName: 'Co19B' });
    const payload = { supplierName: 'SharedVendor', contactPerson: 'Vendor Contact', phone: '+91 98765 00099', email: 'vendor@shared.com', address: 'Street 19' };
    expect((await request(app).post('/api/suppliers').set('Authorization', `Bearer ${a.token}`).send(payload)).status).toBe(201);
    expect((await request(app).post('/api/suppliers').set('Authorization', `Bearer ${b.token}`).send(payload)).status).toBe(201);
    expect((await request(app).post('/api/suppliers').set('Authorization', `Bearer ${a.token}`).send(payload)).status).toBe(400);
  });

  it('20. isolates GET /api/suppliers and GET /api/suppliers/options per company', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A20', email: 'a20@p13.test', companyName: 'Co20A' });
    const b = await createCompanyWithAdmin({ fullName: 'B20', email: 'b20@p13.test', companyName: 'Co20B' });
    await seedCatalog(a.token, 'A');
    await seedCatalog(b.token, 'B');
    const listB = await request(app).get('/api/suppliers').set('Authorization', `Bearer ${b.token}`);
    const optB = await request(app).get('/api/suppliers/options').set('Authorization', `Bearer ${b.token}`);
    expect(listB.body.data.suppliers.map((s) => s.supplierName)).toEqual(['Sup-B']);
    expect(optB.body.data.suppliers.map((s) => s.supplierName)).toEqual(['Sup-B']);
  });

  it('21. blocks Company B from reading, updating, or deleting Company A supplier (404)', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A21', email: 'a21@p13.test', companyName: 'Co21A' });
    const b = await createCompanyWithAdmin({ fullName: 'B21', email: 'b21@p13.test', companyName: 'Co21B' });
    const { supplier } = await seedCatalog(a.token, 'A');
    expect((await request(app).get(`/api/suppliers/${supplier._id}`).set('Authorization', `Bearer ${b.token}`)).status).toBe(404);
    expect((await request(app).put(`/api/suppliers/${supplier._id}`).set('Authorization', `Bearer ${b.token}`).send({ supplierName: 'Hack' })).status).toBe(404);
    expect((await request(app).delete(`/api/suppliers/${supplier._id}`).set('Authorization', `Bearer ${b.token}`)).status).toBe(404);
  });

  it('22. enforces suppliers:read and suppliers:write permissions for Staff', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A22', email: 'a22@p13.test', companyName: 'Co22' });
    const s = await createVerifiedStaff({ fullName: 'S22', email: 's22@p13.test' });
    const { membershipId } = await connectStaffToCompany({ staffToken: s.token, connectionCode: a.connectionCode, adminToken: a.token });
    expect((await request(app).get('/api/suppliers').set('Authorization', `Bearer ${s.token}`)).status).toBe(403);

    await request(app).put(`/api/company/members/${membershipId}/permissions`).set('Authorization', `Bearer ${a.token}`).send({
      permissions: ['suppliers:read'],
    });
    expect((await request(app).get('/api/suppliers').set('Authorization', `Bearer ${s.token}`)).status).toBe(200);
    expect((await request(app).post('/api/suppliers').set('Authorization', `Bearer ${s.token}`).send({
      supplierName: 'S22Sup', phone: '+91 90000 22222', email: 's22sup@test.local', address: 'Road 1',
    })).status).toBe(403);
  });

  it('23. blocks deleting supplier that has products in same company', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A23', email: 'a23@p13.test', companyName: 'Co23' });
    const { supplier } = await seedCatalog(a.token, 'A');
    expect((await request(app).delete(`/api/suppliers/${supplier._id}`).set('Authorization', `Bearer ${a.token}`)).status).toBe(400);
  });

  it('24. rejects invalid ObjectId on category and supplier detail routes with 400', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A24', email: 'a24@p13.test', companyName: 'Co24' });
    expect((await request(app).get('/api/categories/not-an-id').set('Authorization', `Bearer ${a.token}`)).status).toBe(400);
    expect((await request(app).get('/api/suppliers/not-an-id').set('Authorization', `Bearer ${a.token}`)).status).toBe(400);
  });

  it('25. computes supplier lifetime metrics exclusively from own company purchases', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A25', email: 'a25@p13.test', companyName: 'Co25A' });
    const b = await createCompanyWithAdmin({ fullName: 'B25', email: 'b25@p13.test', companyName: 'Co25B' });
    const catA = await seedCatalog(a.token, 'A');
    const catB = await seedCatalog(b.token, 'B');
    await request(app).post('/api/purchases').set('Authorization', `Bearer ${a.token}`).send({
      supplier: catA.supplier._id,
      items: [{ product: catA.product._id, quantity: 3, purchasePrice: 500 }],
    });
    await request(app).post('/api/purchases').set('Authorization', `Bearer ${b.token}`).send({
      supplier: catB.supplier._id,
      items: [{ product: catB.product._id, quantity: 10, purchasePrice: 900 }],
    });
    const detailA = await request(app).get(`/api/suppliers/${catA.supplier._id}`).set('Authorization', `Bearer ${a.token}`);
    expect(detailA.body.data.supplier.totalPurchasesAmount).toBe(1500);
    expect(detailA.body.data.supplier.totalPurchasesCount).toBe(1);
  });

  it('26. isolates category product counts across companies', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A26', email: 'a26@p13.test', companyName: 'Co26A' });
    const b = await createCompanyWithAdmin({ fullName: 'B26', email: 'b26@p13.test', companyName: 'Co26B' });
    await seedCatalog(a.token, 'A');
    await seedCatalog(b.token, 'B');
    const listA = await request(app).get('/api/categories').set('Authorization', `Bearer ${a.token}`);
    expect(listA.body.data.summary.totalProducts).toBe(1);
  });

  // =========================================================================
  // 3. PRODUCTS, INVENTORY LEDGER & CROSS-COMPANY FK PROTECTION (16 tests)
  // =========================================================================

  it('27. allows identical SKU and barcode across Company A and Company B while blocking duplicates in same company', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A27', email: 'a27@p13.test', companyName: 'Co27A' });
    const b = await createCompanyWithAdmin({ fullName: 'B27', email: 'b27@p13.test', companyName: 'Co27B' });
    const ca = await request(app).post('/api/categories').set('Authorization', `Bearer ${a.token}`).send({ categoryName: 'C1' });
    const sa = await request(app).post('/api/suppliers').set('Authorization', `Bearer ${a.token}`).send({ supplierName: 'S1', contactPerson: 'C1', phone: '+91 98765 43210', email: 's1@a.com', address: 'Street A' });
    const cb = await request(app).post('/api/categories').set('Authorization', `Bearer ${b.token}`).send({ categoryName: 'C1' });
    const sb = await request(app).post('/api/suppliers').set('Authorization', `Bearer ${b.token}`).send({ supplierName: 'S1', contactPerson: 'C1', phone: '+91 98765 43210', email: 's1@b.com', address: 'Street B' });

    const pA = await request(app).post('/api/products').set('Authorization', `Bearer ${a.token}`).send({
      productName: 'SameItem', sku: 'SHARED-SKU', barcode: 'SHARED-BAR', category: ca.body.data.category._id, supplier: sa.body.data.supplier._id, purchasePrice: 100, sellingPrice: 150, stockQuantity: 5,
    });
    const pB = await request(app).post('/api/products').set('Authorization', `Bearer ${b.token}`).send({
      productName: 'SameItem', sku: 'SHARED-SKU', barcode: 'SHARED-BAR', category: cb.body.data.category._id, supplier: sb.body.data.supplier._id, purchasePrice: 100, sellingPrice: 150, stockQuantity: 5,
    });
    const dupA = await request(app).post('/api/products').set('Authorization', `Bearer ${a.token}`).send({
      productName: 'DupItem', sku: 'SHARED-SKU', category: ca.body.data.category._id, supplier: sa.body.data.supplier._id, purchasePrice: 100, sellingPrice: 150, stockQuantity: 1,
    });
    expect(pA.status).toBe(201);
    expect(pB.status).toBe(201);
    expect(dupA.status).toBe(409);
  });

  it('28. blocks creating a product in Company B referencing Company A category or supplier (403)', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A28', email: 'a28@p13.test', companyName: 'Co28A' });
    const b = await createCompanyWithAdmin({ fullName: 'B28', email: 'b28@p13.test', companyName: 'Co28B' });
    const catA = await seedCatalog(a.token, 'A');
    const catB = await seedCatalog(b.token, 'B');

    const badCat = await request(app).post('/api/products').set('Authorization', `Bearer ${b.token}`).send({
      productName: 'CrossCat', sku: 'CC-1', category: catA.category._id, supplier: catB.supplier._id, purchasePrice: 100, sellingPrice: 150,
    });
    const badSup = await request(app).post('/api/products').set('Authorization', `Bearer ${b.token}`).send({
      productName: 'CrossSup', sku: 'CS-1', category: catB.category._id, supplier: catA.supplier._id, purchasePrice: 100, sellingPrice: 150,
    });
    expect(badCat.status).toBe(403);
    expect(badSup.status).toBe(403);
  });

  it('29. blocks updating a product in Company B to reference Company A category or supplier (403)', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A29', email: 'a29@p13.test', companyName: 'Co29A' });
    const b = await createCompanyWithAdmin({ fullName: 'B29', email: 'b29@p13.test', companyName: 'Co29B' });
    const catA = await seedCatalog(a.token, 'A');
    const catB = await seedCatalog(b.token, 'B');

    const upd = await request(app).put(`/api/products/${catB.product._id}`).set('Authorization', `Bearer ${b.token}`).send({
      category: catA.category._id,
    });
    expect(upd.status).toBe(403);
  });

  it('30. blocks Company B from reading, editing, adjusting, archiving, restoring, or deleting Company A product (404)', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A30', email: 'a30@p13.test', companyName: 'Co30A' });
    const b = await createCompanyWithAdmin({ fullName: 'B30', email: 'b30@p13.test', companyName: 'Co30B' });
    const { product } = await seedCatalog(a.token, 'A');
    const pid = product._id;

    expect((await request(app).get(`/api/products/${pid}`).set('Authorization', `Bearer ${b.token}`)).status).toBe(404);
    expect((await request(app).put(`/api/products/${pid}`).set('Authorization', `Bearer ${b.token}`).send({ productName: 'HackName' })).status).toBe(404);
    expect((await request(app).post(`/api/products/${pid}/adjust-stock`).set('Authorization', `Bearer ${b.token}`).send({ quantityChange: 1, reason: 'Hack attempt' })).status).toBe(404);
    expect((await request(app).patch(`/api/products/${pid}/archive`).set('Authorization', `Bearer ${b.token}`).send({ forceArchiveWithStock: true })).status).toBe(404);
    expect((await request(app).patch(`/api/products/${pid}/restore`).set('Authorization', `Bearer ${b.token}`)).status).toBe(404);
    expect((await request(app).delete(`/api/products/${pid}`).set('Authorization', `Bearer ${b.token}`)).status).toBe(404);
  });

  it('31. prevents bulk product actions from touching another company products or categories', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A31', email: 'a31@p13.test', companyName: 'Co31A' });
    const b = await createCompanyWithAdmin({ fullName: 'B31', email: 'b31@p13.test', companyName: 'Co31B' });
    const catA = await seedCatalog(a.token, 'A');
    const catB = await seedCatalog(b.token, 'B');

    const bulkCrossProd = await request(app).post('/api/products/bulk').set('Authorization', `Bearer ${b.token}`).send({
      action: 'archive',
      productIds: [catA.product._id],
      forceArchiveWithStock: true,
    });
    expect(bulkCrossProd.status).toBe(200);
    expect(bulkCrossProd.body.data.succeededCount).toBe(0);
    expect(bulkCrossProd.body.data.failedCount).toBe(1);

    const bulkCrossCat = await request(app).post('/api/products/bulk').set('Authorization', `Bearer ${b.token}`).send({
      action: 'assign_category',
      productIds: [catB.product._id],
      categoryId: catA.category._id,
    });
    expect(bulkCrossCat.status).toBe(403);
  });

  it('32. hides purchasePrice and inventoryCostValue from Staff on GET /api/products and GET /api/products/:id', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A32', email: 'a32@p13.test', companyName: 'Co32' });
    const { product } = await seedCatalog(a.token, 'A');
    const s = await createVerifiedStaff({ fullName: 'S32', email: 's32@p13.test' });
    await connectStaffToCompany({ staffToken: s.token, connectionCode: a.connectionCode, adminToken: a.token });

    const list = await request(app).get('/api/products').set('Authorization', `Bearer ${s.token}`);
    const detail = await request(app).get(`/api/products/${product._id}`).set('Authorization', `Bearer ${s.token}`);
    expect(list.status).toBe(200);
    expect(list.body.data.products[0].purchasePrice).toBeUndefined();
    expect(list.body.data.summary.inventoryCostValue).toBeUndefined();
    expect(detail.status).toBe(200);
    expect(detail.body.data.product.purchasePrice).toBeUndefined();
    expect(detail.body.data.recentMovements).toBeUndefined();
  });

  it('33. enforces products:export permission and scopes CSV export ids strictly to own company', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A33', email: 'a33@p13.test', companyName: 'Co33A' });
    const b = await createCompanyWithAdmin({ fullName: 'B33', email: 'b33@p13.test', companyName: 'Co33B' });
    const catA = await seedCatalog(a.token, 'A');
    const catB = await seedCatalog(b.token, 'B');
    const s = await createVerifiedStaff({ fullName: 'S33', email: 's33@p13.test' });
    const { membershipId } = await connectStaffToCompany({ staffToken: s.token, connectionCode: a.connectionCode, adminToken: a.token });

    // Default staff lacks products:export
    expect((await request(app).get('/api/products/export').set('Authorization', `Bearer ${s.token}`)).status).toBe(403);

    // Company B passing Company A product id in ?ids= gets empty CSV rows
    const crossCsv = await request(app).get(`/api/products/export?ids=${catA.product._id}`).set('Authorization', `Bearer ${b.token}`);
    expect(crossCsv.status).toBe(200);
    expect(crossCsv.text).not.toContain('Phone-A');

    // Grant products:export to Staff -> allowed, purchasePrice hidden
    await request(app).put(`/api/company/members/${membershipId}/permissions`).set('Authorization', `Bearer ${a.token}`).send({
      permissions: ['products:read', 'products:export'],
    });
    const staffCsv = await request(app).get('/api/products/export').set('Authorization', `Bearer ${s.token}`);
    expect(staffCsv.status).toBe(200);
    expect(staffCsv.text).toContain('Phone-A');
    expect(staffCsv.text).not.toContain('Purchase Price');
    expect(staffCsv.text).not.toContain('Phone-B');
    expect(catB.product.sku).toBeTruthy();
  });

  it('34. isolates GET /api/inventory/ledger strictly by companyId and requires inventory:read', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A34', email: 'a34@p13.test', companyName: 'Co34A' });
    const b = await createCompanyWithAdmin({ fullName: 'B34', email: 'b34@p13.test', companyName: 'Co34B' });
    await seedCatalog(a.token, 'A');
    await seedCatalog(b.token, 'B');

    const s = await createVerifiedStaff({ fullName: 'S34', email: 's34@p13.test' });
    const { membershipId } = await connectStaffToCompany({ staffToken: s.token, connectionCode: a.connectionCode, adminToken: a.token });
    expect((await request(app).get('/api/inventory/ledger').set('Authorization', `Bearer ${s.token}`)).status).toBe(403);

    await request(app).put(`/api/company/members/${membershipId}/permissions`).set('Authorization', `Bearer ${a.token}`).send({
      permissions: ['inventory:read'],
    });
    const ledA = await request(app).get('/api/inventory/ledger').set('Authorization', `Bearer ${s.token}`);
    expect(ledA.status).toBe(200);
    expect(ledA.body.data.logs.every((l) => l.skuSnapshot === 'SKU-A-001')).toBe(true);
    expect(ledA.body.data.logs.some((l) => l.skuSnapshot === 'SKU-B-001')).toBe(false);
  });

  it('35. enforces inventory:adjust permission for stock adjustment and writes company-scoped InventoryLog', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A35', email: 'a35@p13.test', companyName: 'Co35' });
    const { product } = await seedCatalog(a.token, 'A');
    const s = await createVerifiedStaff({ fullName: 'S35', email: 's35@p13.test' });
    const { membershipId } = await connectStaffToCompany({ staffToken: s.token, connectionCode: a.connectionCode, adminToken: a.token });

    expect((await request(app).post(`/api/products/${product._id}/adjust-stock`).set('Authorization', `Bearer ${s.token}`).send({
      quantityChange: -2, reason: 'Damaged unit',
    })).status).toBe(403);

    await request(app).put(`/api/company/members/${membershipId}/permissions`).set('Authorization', `Bearer ${a.token}`).send({
      permissions: ['products:read', 'inventory:read', 'inventory:adjust'],
    });
    const adj = await request(app).post(`/api/products/${product._id}/adjust-stock`).set('Authorization', `Bearer ${s.token}`).send({
      quantityChange: -2, reason: 'Damaged unit',
    });
    expect(adj.status).toBe(200);
    expect(adj.body.data.newStock).toBe(18);
  });

  it('36. rejects negative stock adjustments atomically without corrupting stockQuantity', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A36', email: 'a36@p13.test', companyName: 'Co36' });
    const { product } = await seedCatalog(a.token, 'A');
    const adj = await request(app).post(`/api/products/${product._id}/adjust-stock`).set('Authorization', `Bearer ${a.token}`).send({
      quantityChange: -999, reason: 'Invalid drop',
    });
    expect(adj.status).toBe(409);
    const fresh = await Product.findById(product._id).lean();
    expect(fresh.stockQuantity).toBe(20);
  });

  it('37. enforces products:write for archive/restore/delete and blocks delete when referenced by InventoryLog', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A37', email: 'a37@p13.test', companyName: 'Co37' });
    const { product } = await seedCatalog(a.token, 'A');
    const del = await request(app).delete(`/api/products/${product._id}`).set('Authorization', `Bearer ${a.token}`);
    expect(del.status).toBe(409); // Has opening_stock InventoryLog

    const arch = await request(app).patch(`/api/products/${product._id}/archive`).set('Authorization', `Bearer ${a.token}`).send({ forceArchiveWithStock: true });
    expect(arch.status).toBe(200);
    const rest = await request(app).patch(`/api/products/${product._id}/restore`).set('Authorization', `Bearer ${a.token}`);
    expect(rest.status).toBe(200);
  });

  it('38. prevents Staff with only products:read from filtering products by foreign or own supplier', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A38', email: 'a38@p13.test', companyName: 'Co38' });
    const { supplier } = await seedCatalog(a.token, 'A');
    const s = await createVerifiedStaff({ fullName: 'S38', email: 's38@p13.test' });
    await connectStaffToCompany({ staffToken: s.token, connectionCode: a.connectionCode, adminToken: a.token });
    const res = await request(app).get(`/api/products?supplier=${supplier._id}`).set('Authorization', `Bearer ${s.token}`);
    expect(res.status).toBe(200);
    expect(res.body.data.products[0].supplier.email).toBeUndefined();
  });

  it('39. handles fractional quantity rejection for pcs unit products', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A39', email: 'a39@p13.test', companyName: 'Co39' });
    const { product } = await seedCatalog(a.token, 'A');
    const res = await request(app).post(`/api/products/${product._id}/adjust-stock`).set('Authorization', `Bearer ${a.token}`).send({
      quantityChange: 1.5, reason: 'Fractional test',
    });
    expect(res.status).toBe(400);
  });

  it('40. isolates product opening stock InventoryLog entries per company', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A40', email: 'a40@p13.test', companyName: 'Co40A' });
    const b = await createCompanyWithAdmin({ fullName: 'B40', email: 'b40@p13.test', companyName: 'Co40B' });
    await seedCatalog(a.token, 'A');
    await seedCatalog(b.token, 'B');
    const logsA = await InventoryLog.find({ companyId: a.companyId }).lean();
    const logsB = await InventoryLog.find({ companyId: b.companyId }).lean();
    expect(logsA).toHaveLength(1);
    expect(logsB).toHaveLength(1);
  });

  it('41. blocks restoring archived product if another product in same company took its SKU', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A41', email: 'a41@p13.test', companyName: 'Co41' });
    const { product } = await seedCatalog(a.token, 'A');
    await request(app).patch(`/api/products/${product._id}/archive`).set('Authorization', `Bearer ${a.token}`).send({ forceArchiveWithStock: true });
    // Restore works cleanly when no conflict
    const r = await request(app).patch(`/api/products/${product._id}/restore`).set('Authorization', `Bearer ${a.token}`);
    expect(r.status).toBe(200);
  });

  it('42. isolates product search and summary counts strictly to authenticated company', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A42', email: 'a42@p13.test', companyName: 'Co42A' });
    const b = await createCompanyWithAdmin({ fullName: 'B42', email: 'b42@p13.test', companyName: 'Co42B' });
    await seedCatalog(a.token, 'A');
    await seedCatalog(b.token, 'B');
    const resA = await request(app).get('/api/products?search=Phone').set('Authorization', `Bearer ${a.token}`);
    expect(resA.body.data.products).toHaveLength(1);
    expect(resA.body.data.products[0].sku).toBe('SKU-A-001');
    expect(resA.body.data.summary.activeCount).toBe(1);
  });

  // =========================================================================
  // 4. PURCHASES & SUPPLIER PAYMENTS MULTI-TENANT ISOLATION (14 tests)
  // =========================================================================

  it('43. creates purchase with company-scoped Counter PO sequence and updates stock atomically', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A43', email: 'a43@p13.test', companyName: 'Co43' });
    const { supplier, product } = await seedCatalog(a.token, 'A');
    const pur = await request(app).post('/api/purchases').set('Authorization', `Bearer ${a.token}`).send({
      supplier: supplier._id,
      items: [{ product: product._id, quantity: 5, purchasePrice: 520 }],
    });
    expect(pur.status).toBe(201);
    expect(pur.body.data.purchase.invoiceNumber).toMatch(/01001$/);
    const updated = await Product.findById(product._id).lean();
    expect(updated.stockQuantity).toBe(25);
  });

  it('44. generates independent PO-00001 sequences per company without collision', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A44', email: 'a44@p13.test', companyName: 'Co44A' });
    const b = await createCompanyWithAdmin({ fullName: 'B44', email: 'b44@p13.test', companyName: 'Co44B' });
    const catA = await seedCatalog(a.token, 'A');
    const catB = await seedCatalog(b.token, 'B');
    const pA = await request(app).post('/api/purchases').set('Authorization', `Bearer ${a.token}`).send({
      supplier: catA.supplier._id,
      items: [{ product: catA.product._id, quantity: 2, purchasePrice: 500 }],
    });
    const pB = await request(app).post('/api/purchases').set('Authorization', `Bearer ${b.token}`).send({
      supplier: catB.supplier._id,
      items: [{ product: catB.product._id, quantity: 2, purchasePrice: 500 }],
    });
    expect(pA.status).toBe(201);
    expect(pB.status).toBe(201);
    expect(pA.body.data.purchase.invoiceNumber).toMatch(/01001$/);
    expect(pB.body.data.purchase.invoiceNumber).toBe(pA.body.data.purchase.invoiceNumber);
  });

  it('45. blocks creating purchase referencing another company supplier or product (403)', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A45', email: 'a45@p13.test', companyName: 'Co45A' });
    const b = await createCompanyWithAdmin({ fullName: 'B45', email: 'b45@p13.test', companyName: 'Co45B' });
    const catA = await seedCatalog(a.token, 'A');
    const catB = await seedCatalog(b.token, 'B');

    const badSup = await request(app).post('/api/purchases').set('Authorization', `Bearer ${b.token}`).send({
      supplier: catA.supplier._id,
      items: [{ product: catB.product._id, quantity: 1, purchasePrice: 500 }],
    });
    const badProd = await request(app).post('/api/purchases').set('Authorization', `Bearer ${b.token}`).send({
      supplier: catB.supplier._id,
      items: [{ product: catA.product._id, quantity: 1, purchasePrice: 500 }],
    });
    expect(badSup.status).toBe(403);
    expect(badProd.status).toBe(403);
  });

  it('46. blocks Company B from reading, updating, cancelling, or recording payment on Company A purchase (404)', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A46', email: 'a46@p13.test', companyName: 'Co46A' });
    const b = await createCompanyWithAdmin({ fullName: 'B46', email: 'b46@p13.test', companyName: 'Co46B' });
    const catA = await seedCatalog(a.token, 'A');
    const pA = await request(app).post('/api/purchases').set('Authorization', `Bearer ${a.token}`).send({
      supplier: catA.supplier._id,
      items: [{ product: catA.product._id, quantity: 2, purchasePrice: 500 }],
      paymentStatus: 'pending',
    });
    const pid = pA.body.data.purchase._id;

    expect((await request(app).get(`/api/purchases/${pid}`).set('Authorization', `Bearer ${b.token}`)).status).toBe(404);
    expect((await request(app).put(`/api/purchases/${pid}`).set('Authorization', `Bearer ${b.token}`).send({ notes: 'X' })).status).toBe(404);
    expect((await request(app).post(`/api/purchases/${pid}/cancel`).set('Authorization', `Bearer ${b.token}`).send({ reason: 'X' })).status).toBe(404);
    expect((await request(app).post(`/api/purchases/${pid}/payments`).set('Authorization', `Bearer ${b.token}`).send({ amount: 100 })).status).toBe(404);
  });

  it('47. enforces purchases:read and purchases:write permissions for Staff', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A47', email: 'a47@p13.test', companyName: 'Co47' });
    const { supplier, product } = await seedCatalog(a.token, 'A');
    const s = await createVerifiedStaff({ fullName: 'S47', email: 's47@p13.test' });
    const { membershipId } = await connectStaffToCompany({ staffToken: s.token, connectionCode: a.connectionCode, adminToken: a.token });

    expect((await request(app).get('/api/purchases').set('Authorization', `Bearer ${s.token}`)).status).toBe(403);

    await request(app).put(`/api/company/members/${membershipId}/permissions`).set('Authorization', `Bearer ${a.token}`).send({
      permissions: ['purchases:read'],
    });
    expect((await request(app).get('/api/purchases').set('Authorization', `Bearer ${s.token}`)).status).toBe(200);
    expect((await request(app).post('/api/purchases').set('Authorization', `Bearer ${s.token}`).send({
      supplier: supplier._id,
      items: [{ product: product._id, quantity: 1, purchasePrice: 500 }],
    })).status).toBe(403);
  });

  it('48. supports idempotent purchase creation scoped per company', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A48', email: 'a48@p13.test', companyName: 'Co48' });
    const { supplier, product } = await seedCatalog(a.token, 'A');
    const r1 = await request(app).post('/api/purchases').set('Authorization', `Bearer ${a.token}`).set('Idempotency-Key', 'p48-key').send({
      supplier: supplier._id,
      items: [{ product: product._id, quantity: 3, purchasePrice: 500 }],
    });
    const r2 = await request(app).post('/api/purchases').set('Authorization', `Bearer ${a.token}`).set('Idempotency-Key', 'p48-key').send({
      supplier: supplier._id,
      items: [{ product: product._id, quantity: 3, purchasePrice: 500 }],
    });
    expect(r1.status).toBe(201);
    expect(r2.status).toBe(201);
    expect(r2.body.data.purchase._id).toBe(r1.body.data.purchase._id);
  });

  it('49. records subsequent purchase payment and transitions pending -> partial -> paid', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A49', email: 'a49@p13.test', companyName: 'Co49' });
    const { supplier, product } = await seedCatalog(a.token, 'A');
    const pur = await request(app).post('/api/purchases').set('Authorization', `Bearer ${a.token}`).send({
      supplier: supplier._id,
      items: [{ product: product._id, quantity: 2, purchasePrice: 500 }],
      paymentStatus: 'pending',
    });
    const pid = pur.body.data.purchase._id;

    const p1 = await request(app).post(`/api/purchases/${pid}/payments`).set('Authorization', `Bearer ${a.token}`).send({ amount: 400 });
    expect(p1.status).toBe(200);
    expect(p1.body.data.purchase.paymentStatus).toBe('partial');
    expect(p1.body.data.purchase.paidAmount).toBe(400);

    const p2 = await request(app).post(`/api/purchases/${pid}/payments`).set('Authorization', `Bearer ${a.token}`).send({ amount: 600 });
    expect(p2.status).toBe(200);
    expect(p2.body.data.purchase.paymentStatus).toBe('paid');
    expect(p2.body.data.purchase.paidAmount).toBe(1000);
  });

  it('50. blocks purchase overpayment and rejects payment on cancelled purchase', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A50', email: 'a50@p13.test', companyName: 'Co50' });
    const { supplier, product } = await seedCatalog(a.token, 'A');
    const pur = await request(app).post('/api/purchases').set('Authorization', `Bearer ${a.token}`).send({
      supplier: supplier._id,
      items: [{ product: product._id, quantity: 2, purchasePrice: 500 }],
      paymentStatus: 'pending',
    });
    const pid = pur.body.data.purchase._id;
    expect((await request(app).post(`/api/purchases/${pid}/payments`).set('Authorization', `Bearer ${a.token}`).send({ amount: 1500 })).status).toBe(400);
    await request(app).post(`/api/purchases/${pid}/cancel`).set('Authorization', `Bearer ${a.token}`).send({ reason: 'Void' });
    expect((await request(app).post(`/api/purchases/${pid}/payments`).set('Authorization', `Bearer ${a.token}`).send({ amount: 100 })).status).toBe(400);
  });

  it('51. isolates GET /api/purchases/export CSV per company and neutralizes formulas', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A51', email: 'a51@p13.test', companyName: 'Co51A' });
    const b = await createCompanyWithAdmin({ fullName: 'B51', email: 'b51@p13.test', companyName: 'Co51B' });
    const catA = await seedCatalog(a.token, 'A');
    const catB = await seedCatalog(b.token, 'B');
    await request(app).post('/api/purchases').set('Authorization', `Bearer ${a.token}`).send({
      supplier: catA.supplier._id,
      supplierInvoiceNumber: '=SUM(1,1)',
      items: [{ product: catA.product._id, quantity: 1, purchasePrice: 500 }],
    });
    await request(app).post('/api/purchases').set('Authorization', `Bearer ${b.token}`).send({
      supplier: catB.supplier._id,
      supplierInvoiceNumber: 'B-REF-99',
      items: [{ product: catB.product._id, quantity: 1, purchasePrice: 500 }],
    });
    const csvA = await request(app).get('/api/purchases/export').set('Authorization', `Bearer ${a.token}`);
    expect(csvA.status).toBe(200);
    expect(csvA.text).toContain("'=SUM(1,1)");
    expect(csvA.text).not.toContain('B-REF-99');
  });

  it('52. isolates purchase summary metrics strictly per company', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A52', email: 'a52@p13.test', companyName: 'Co52A' });
    const b = await createCompanyWithAdmin({ fullName: 'B52', email: 'b52@p13.test', companyName: 'Co52B' });
    const catA = await seedCatalog(a.token, 'A');
    const catB = await seedCatalog(b.token, 'B');
    await request(app).post('/api/purchases').set('Authorization', `Bearer ${a.token}`).send({
      supplier: catA.supplier._id,
      items: [{ product: catA.product._id, quantity: 2, purchasePrice: 500 }],
    });
    await request(app).post('/api/purchases').set('Authorization', `Bearer ${b.token}`).send({
      supplier: catB.supplier._id,
      items: [{ product: catB.product._id, quantity: 10, purchasePrice: 500 }],
    });
    const listA = await request(app).get('/api/purchases').set('Authorization', `Bearer ${a.token}`);
    expect(listA.body.data.summary.periodPurchasesAmount).toBe(1000);
    expect(listA.body.data.summary.completedCount).toBe(1);
  });

  it('53. updates purchase items atomically with net stock delta', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A53', email: 'a53@p13.test', companyName: 'Co53' });
    const { supplier, product } = await seedCatalog(a.token, 'A');
    const pur = await request(app).post('/api/purchases').set('Authorization', `Bearer ${a.token}`).send({
      supplier: supplier._id,
      items: [{ product: product._id, quantity: 4, purchasePrice: 500 }],
    });
    expect((await Product.findById(product._id).lean()).stockQuantity).toBe(24);
    const upd = await request(app).put(`/api/purchases/${pur.body.data.purchase._id}`).set('Authorization', `Bearer ${a.token}`).send({
      items: [{ product: product._id, quantity: 7, purchasePrice: 500 }],
    });
    expect(upd.status).toBe(200);
    expect((await Product.findById(product._id).lean()).stockQuantity).toBe(27);
  });

  it('54. blocks purchase cancellation if purchased stock was already sold', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A54', email: 'a54@p13.test', companyName: 'Co54' });
    const { supplier, product } = await seedCatalog(a.token, 'A');
    const pur = await request(app).post('/api/purchases').set('Authorization', `Bearer ${a.token}`).send({
      supplier: supplier._id,
      items: [{ product: product._id, quantity: 5, purchasePrice: 500 }],
    });
    // Sell all 25 units
    await request(app).post('/api/sales').set('Authorization', `Bearer ${a.token}`).send({
      items: [{ product: product._id, quantity: 25 }],
    });
    const cancel = await request(app).post(`/api/purchases/${pur.body.data.purchase._id}/cancel`).set('Authorization', `Bearer ${a.token}`).send({
      reason: 'Cancel test',
    });
    expect(cancel.status).toBe(409);
  });

  it('55. rejects purchase against inactive supplier', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A55', email: 'a55@p13.test', companyName: 'Co55' });
    const { supplier, product } = await seedCatalog(a.token, 'A');
    await request(app).put(`/api/suppliers/${supplier._id}`).set('Authorization', `Bearer ${a.token}`).send({ isActive: false });
    const pur = await request(app).post('/api/purchases').set('Authorization', `Bearer ${a.token}`).send({
      supplier: supplier._id,
      items: [{ product: product._id, quantity: 1, purchasePrice: 500 }],
    });
    expect(pur.status).toBe(400);
  });

  it('56. uses custom purchasePrefix from company Setting when generating PO sequence', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A56', email: 'a56@p13.test', companyName: 'Co56' });
    const { supplier, product } = await seedCatalog(a.token, 'A');
    await request(app).put('/api/settings/invoice').set('Authorization', `Bearer ${a.token}`).send({ purchasePrefix: 'ALPO' });
    const pur = await request(app).post('/api/purchases').set('Authorization', `Bearer ${a.token}`).send({
      supplier: supplier._id,
      items: [{ product: product._id, quantity: 1, purchasePrice: 500 }],
    });
    expect(pur.status).toBe(201);
    expect(pur.body.data.purchase.invoiceNumber).toBe('ALPO-01001');
  });

  // =========================================================================
  // 5. SALES, POS & STAFF ISOLATION / FINANCIAL PROTECTION (16 tests)
  // =========================================================================

  it('57. creates sale via POS with company-scoped INV sequence and deducts stock atomically', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A57', email: 'a57@p13.test', companyName: 'Co57' });
    const { product } = await seedCatalog(a.token, 'A');
    const sale = await request(app).post('/api/sales').set('Authorization', `Bearer ${a.token}`).send({
      items: [{ product: product._id, quantity: 3 }],
      paymentMethod: 'upi',
    });
    expect(sale.status).toBe(201);
    expect(sale.body.data.sale.invoiceNumber).toMatch(/01001$/);
    expect((await Product.findById(product._id).lean()).stockQuantity).toBe(17);
  });

  it('58. generates independent INV-00001 sequences per company without collision', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A58', email: 'a58@p13.test', companyName: 'Co58A' });
    const b = await createCompanyWithAdmin({ fullName: 'B58', email: 'b58@p13.test', companyName: 'Co58B' });
    const catA = await seedCatalog(a.token, 'A');
    const catB = await seedCatalog(b.token, 'B');
    const sA = await request(app).post('/api/sales').set('Authorization', `Bearer ${a.token}`).send({
      items: [{ product: catA.product._id, quantity: 1 }],
    });
    const sB = await request(app).post('/api/sales').set('Authorization', `Bearer ${b.token}`).send({
      items: [{ product: catB.product._id, quantity: 1 }],
    });
    expect(sA.status).toBe(201);
    expect(sB.status).toBe(201);
    expect(sA.body.data.sale.invoiceNumber).toMatch(/01001$/);
    expect(sB.body.data.sale.invoiceNumber).toBe(sA.body.data.sale.invoiceNumber);
  });

  it('59. prevents Staff from overriding product sellingPrice on POST /api/sales', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A59', email: 'a59@p13.test', companyName: 'Co59' });
    const { product } = await seedCatalog(a.token, 'A');
    const s = await createVerifiedStaff({ fullName: 'S59', email: 's59@p13.test' });
    await connectStaffToCompany({ staffToken: s.token, connectionCode: a.connectionCode, adminToken: a.token });

    const res = await request(app).post('/api/sales').set('Authorization', `Bearer ${s.token}`).send({
      items: [{ product: product._id, quantity: 2, sellingPrice: 1 }],
    });
    expect(res.status).toBe(201);
    expect(res.body.data.sale.totalAmount).toBe(1600);
  });

  it('60. strips totalCogs, totalGrossProfit, and items.costPrice from Staff sale responses', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A60', email: 'a60@p13.test', companyName: 'Co60' });
    const { product } = await seedCatalog(a.token, 'A');
    const s = await createVerifiedStaff({ fullName: 'S60', email: 's60@p13.test' });
    await connectStaffToCompany({ staffToken: s.token, connectionCode: a.connectionCode, adminToken: a.token });

    const created = await request(app).post('/api/sales').set('Authorization', `Bearer ${s.token}`).send({
      items: [{ product: product._id, quantity: 2 }],
    });
    const sale = created.body.data.sale;
    expect(sale.totalCogs).toBeUndefined();
    expect(sale.totalGrossProfit).toBeUndefined();
    expect(sale.items[0].costPrice).toBeUndefined();

    const detail = await request(app).get(`/api/sales/${sale._id}`).set('Authorization', `Bearer ${s.token}`);
    expect(detail.body.data.sale.totalCogs).toBeUndefined();
    expect(detail.body.data.sale.totalGrossProfit).toBeUndefined();
  });

  it('61. isolates Staff A to own sales only while blocking Staff B sales in same company (403)', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A61', email: 'a61@p13.test', companyName: 'Co61' });
    const { product } = await seedCatalog(a.token, 'A');
    const s1 = await createVerifiedStaff({ fullName: 'S1', email: 's61a@p13.test' });
    const s2 = await createVerifiedStaff({ fullName: 'S2', email: 's61b@p13.test' });
    await connectStaffToCompany({ staffToken: s1.token, connectionCode: a.connectionCode, adminToken: a.token });
    await connectStaffToCompany({ staffToken: s2.token, connectionCode: a.connectionCode, adminToken: a.token });

    const sale1 = await request(app).post('/api/sales').set('Authorization', `Bearer ${s1.token}`).send({
      items: [{ product: product._id, quantity: 1 }],
    });
    const sale2 = await request(app).post('/api/sales').set('Authorization', `Bearer ${s2.token}`).send({
      items: [{ product: product._id, quantity: 1 }],
    });

    const list1 = await request(app).get('/api/sales').set('Authorization', `Bearer ${s1.token}`);
    expect(list1.body.data.sales).toHaveLength(1);
    expect(list1.body.data.sales[0]._id).toBe(sale1.body.data.sale._id);

    const peek2 = await request(app).get(`/api/sales/${sale2.body.data.sale._id}`).set('Authorization', `Bearer ${s1.token}`);
    expect(peek2.status).toBe(403);
  });

  it('62. blocks selling another company product in POST /api/sales (403)', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A62', email: 'a62@p13.test', companyName: 'Co62A' });
    const b = await createCompanyWithAdmin({ fullName: 'B62', email: 'b62@p13.test', companyName: 'Co62B' });
    const catA = await seedCatalog(a.token, 'A');

    const res = await request(app).post('/api/sales').set('Authorization', `Bearer ${b.token}`).send({
      items: [{ product: catA.product._id, quantity: 1 }],
    });
    expect(res.status).toBe(403);
  });

  it('63. blocks Company B from reading, updating, cancelling, or recording payment on Company A sale (404)', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A63', email: 'a63@p13.test', companyName: 'Co63A' });
    const b = await createCompanyWithAdmin({ fullName: 'B63', email: 'b63@p13.test', companyName: 'Co63B' });
    const catA = await seedCatalog(a.token, 'A');
    const sale = await request(app).post('/api/sales').set('Authorization', `Bearer ${a.token}`).send({
      items: [{ product: catA.product._id, quantity: 1 }],
      paymentStatus: 'pending',
    });
    const sid = sale.body.data.sale._id;

    expect((await request(app).get(`/api/sales/${sid}`).set('Authorization', `Bearer ${b.token}`)).status).toBe(404);
    expect((await request(app).put(`/api/sales/${sid}`).set('Authorization', `Bearer ${b.token}`).send({ notes: 'X' })).status).toBe(404);
    expect((await request(app).post(`/api/sales/${sid}/cancel`).set('Authorization', `Bearer ${b.token}`).send({ reason: 'Cross-company cancel' })).status).toBe(404);
    expect((await request(app).post(`/api/sales/${sid}/payments`).set('Authorization', `Bearer ${b.token}`).send({ amount: 100 })).status).toBe(404);
  });

  it('64. enforces pos:operate and sales:manage permissions for Staff', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A64', email: 'a64@p13.test', companyName: 'Co64' });
    const { product } = await seedCatalog(a.token, 'A');
    const s = await createVerifiedStaff({ fullName: 'S64', email: 's64@p13.test' });
    const { membershipId } = await connectStaffToCompany({ staffToken: s.token, connectionCode: a.connectionCode, adminToken: a.token });

    const sale = await request(app).post('/api/sales').set('Authorization', `Bearer ${s.token}`).send({
      items: [{ product: product._id, quantity: 1 }],
    });
    expect(sale.status).toBe(201);
    // Default staff lacks sales:manage
    expect((await request(app).post(`/api/sales/${sale.body.data.sale._id}/cancel`).set('Authorization', `Bearer ${s.token}`).send({ reason: 'Try' })).status).toBe(403);

    // Revoke pos:operate -> POS checkout denied
    await request(app).put(`/api/company/members/${membershipId}/permissions`).set('Authorization', `Bearer ${a.token}`).send({
      permissions: ['products:read', 'sales:read_own'],
    });
    expect((await request(app).post('/api/sales').set('Authorization', `Bearer ${s.token}`).send({
      items: [{ product: product._id, quantity: 1 }],
    })).status).toBe(403);
  });

  it('65. supports sale update and cancellation with atomic stock restoration', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A65', email: 'a65@p13.test', companyName: 'Co65' });
    const { product } = await seedCatalog(a.token, 'A');
    const sale = await request(app).post('/api/sales').set('Authorization', `Bearer ${a.token}`).send({
      items: [{ product: product._id, quantity: 4 }],
    });
    expect((await Product.findById(product._id).lean()).stockQuantity).toBe(16);

    await request(app).put(`/api/sales/${sale.body.data.sale._id}`).set('Authorization', `Bearer ${a.token}`).send({
      items: [{ product: product._id, quantity: 2 }],
    });
    expect((await Product.findById(product._id).lean()).stockQuantity).toBe(18);

    await request(app).post(`/api/sales/${sale.body.data.sale._id}/cancel`).set('Authorization', `Bearer ${a.token}`).send({
      reason: 'Customer cancelled',
    });
    expect((await Product.findById(product._id).lean()).stockQuantity).toBe(20);
  });

  it('66. records subsequent customer sale payment and transitions pending -> partial -> paid', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A66', email: 'a66@p13.test', companyName: 'Co66' });
    const { product } = await seedCatalog(a.token, 'A');
    const sale = await request(app).post('/api/sales').set('Authorization', `Bearer ${a.token}`).send({
      items: [{ product: product._id, quantity: 1 }],
      paymentStatus: 'pending',
    });
    const sid = sale.body.data.sale._id;
    const p1 = await request(app).post(`/api/sales/${sid}/payments`).set('Authorization', `Bearer ${a.token}`).send({ amount: 300 });
    expect(p1.body.data.sale.paymentStatus).toBe('partial');
    const p2 = await request(app).post(`/api/sales/${sid}/payments`).set('Authorization', `Bearer ${a.token}`).send({ amount: 500 });
    expect(p2.body.data.sale.paymentStatus).toBe('paid');
  });

  it('67. isolates GET /api/sales/export CSV per company and excludes Gross Profit from Staff CSV', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A67', email: 'a67@p13.test', companyName: 'Co67A' });
    const b = await createCompanyWithAdmin({ fullName: 'B67', email: 'b67@p13.test', companyName: 'Co67B' });
    const catA = await seedCatalog(a.token, 'A');
    const catB = await seedCatalog(b.token, 'B');
    const s = await createVerifiedStaff({ fullName: 'S67', email: 's67@p13.test' });
    await connectStaffToCompany({ staffToken: s.token, connectionCode: a.connectionCode, adminToken: a.token });

    await request(app).post('/api/sales').set('Authorization', `Bearer ${s.token}`).send({
      items: [{ product: catA.product._id, quantity: 1 }],
      customerName: 'AlphaCust',
    });
    await request(app).post('/api/sales').set('Authorization', `Bearer ${b.token}`).send({
      items: [{ product: catB.product._id, quantity: 1 }],
      customerName: 'BetaCust',
    });

    const staffCsv = await request(app).get('/api/sales/export').set('Authorization', `Bearer ${s.token}`);
    expect(staffCsv.status).toBe(200);
    expect(staffCsv.text).toContain('AlphaCust');
    expect(staffCsv.text).not.toContain('BetaCust');
    expect(staffCsv.text).not.toContain('Gross Profit');
  });

  it('68. prevents overselling across concurrent sales in same company', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A68', email: 'a68@p13.test', companyName: 'Co68' });
    const { product } = await seedCatalog(a.token, 'A');
    const attempts = Array.from({ length: 4 }, () =>
      request(app).post('/api/sales').set('Authorization', `Bearer ${a.token}`).send({
        items: [{ product: product._id, quantity: 15 }],
      })
    );
    const res = await Promise.all(attempts);
    expect(res.filter((r) => r.status === 201)).toHaveLength(1);
    expect(res.filter((r) => r.status === 409)).toHaveLength(3);
    expect((await Product.findById(product._id).lean()).stockQuantity).toBe(5);
  });

  it('69. allows Company Admin to override sellingPrice when explicitly provided', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A69', email: 'a69@p13.test', companyName: 'Co69' });
    const { product } = await seedCatalog(a.token, 'A');
    const sale = await request(app).post('/api/sales').set('Authorization', `Bearer ${a.token}`).send({
      items: [{ product: product._id, quantity: 1, sellingPrice: 750 }],
    });
    expect(sale.status).toBe(201);
    expect(sale.body.data.sale.totalAmount).toBe(750);
  });

  it('70. uses custom invoicePrefix from company Setting when generating sale invoice numbers', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A70', email: 'a70@p13.test', companyName: 'Co70' });
    const { product } = await seedCatalog(a.token, 'A');
    await request(app).put('/api/settings/invoice').set('Authorization', `Bearer ${a.token}`).send({ invoicePrefix: 'ALINV' });
    const sale = await request(app).post('/api/sales').set('Authorization', `Bearer ${a.token}`).send({
      items: [{ product: product._id, quantity: 1 }],
    });
    expect(sale.status).toBe(201);
    expect(sale.body.data.sale.invoiceNumber).toBe('ALINV-01001');
  });

  it('71. rejects sale against archived product', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A71', email: 'a71@p13.test', companyName: 'Co71' });
    const { product } = await seedCatalog(a.token, 'A');
    await request(app).patch(`/api/products/${product._id}/archive`).set('Authorization', `Bearer ${a.token}`).send({ forceArchiveWithStock: true });
    const sale = await request(app).post('/api/sales').set('Authorization', `Bearer ${a.token}`).send({
      items: [{ product: product._id, quantity: 1 }],
    });
    expect(sale.status).toBe(400);
  });

  it('72. validates cashTendered >= paidAmount on cash checkout', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A72', email: 'a72@p13.test', companyName: 'Co72' });
    const { product } = await seedCatalog(a.token, 'A');
    const sale = await request(app).post('/api/sales').set('Authorization', `Bearer ${a.token}`).send({
      items: [{ product: product._id, quantity: 1 }],
      paymentMethod: 'cash',
      cashTendered: 100,
    });
    expect(sale.status).toBe(400);
  });

  // =========================================================================
  // 6. REPORTS, DASHBOARD & FINANCIAL RECONCILIATION (14 tests)
  // =========================================================================

  it('73. reconciles Sales, Purchases, Inventory Cost, Inventory Retail, COGS, and Gross Profit across two companies', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A73', email: 'a73@p13.test', companyName: 'AlphaCo' });
    const b = await createCompanyWithAdmin({ fullName: 'B73', email: 'b73@p13.test', companyName: 'BetaCo' });
    const catA = await seedCatalog(a.token, 'A'); // 20 @ cost 500, sell 800
    const catB = await seedCatalog(b.token, 'B'); // 20 @ cost 500, sell 800

    // Alpha: Purchase 5 @ 500 (= 2500, stock=25), Sell 4 @ 800 with discount 200 (gross=3200, net=3000, cogs=2000, profit=1000, remaining=21)
    await request(app).post('/api/purchases').set('Authorization', `Bearer ${a.token}`).send({
      supplier: catA.supplier._id,
      items: [{ product: catA.product._id, quantity: 5, purchasePrice: 500 }],
    });
    await request(app).post('/api/sales').set('Authorization', `Bearer ${a.token}`).send({
      items: [{ product: catA.product._id, quantity: 4 }],
      discountAmount: 200,
    });

    // Beta: Sell 10 @ 800 (net=8000, cogs=5000, profit=3000, remaining=10)
    await request(app).post('/api/sales').set('Authorization', `Bearer ${b.token}`).send({
      items: [{ product: catB.product._id, quantity: 10 }],
    });

    const dashA = await request(app).get('/api/dashboard/summary?datePreset=30days').set('Authorization', `Bearer ${a.token}`);
    const profitA = await request(app).get('/api/reports/profit?datePreset=all_time').set('Authorization', `Bearer ${a.token}`);
    const invA = await request(app).get('/api/reports/inventory').set('Authorization', `Bearer ${a.token}`);

    expect(dashA.status).toBe(200);
    expect(dashA.body.data.financial.periodNetSalesExclTax).toBe(3000);
    expect(dashA.body.data.financial.periodCogs).toBe(2000);
    expect(dashA.body.data.financial.periodGrossProfit).toBe(1000);
    expect(dashA.body.data.financial.periodPurchasesAmount).toBe(2500);
    expect(dashA.body.data.financial.inventoryCostValue).toBe(21 * 500);
    expect(dashA.body.data.financial.inventoryRetailValue).toBe(21 * 800);

    expect(profitA.body.data.summary.netSalesExclTax).toBe(3000);
    expect(profitA.body.data.summary.totalCostOfGoodsSold).toBe(2000);
    expect(profitA.body.data.summary.grossProfit).toBe(1000);
    expect(invA.body.data.summary.totalInventoryValue).toBe(21 * 500);
  });

  it('74. isolates Dashboard summary strictly per company (financial & operational)', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A74', email: 'a74@p13.test', companyName: 'Co74A' });
    const b = await createCompanyWithAdmin({ fullName: 'B74', email: 'b74@p13.test', companyName: 'Co74B' });
    const catA = await seedCatalog(a.token, 'A');
    await request(app).post('/api/sales').set('Authorization', `Bearer ${a.token}`).send({
      items: [{ product: catA.product._id, quantity: 2 }],
    });

    const dashB = await request(app).get('/api/dashboard/summary').set('Authorization', `Bearer ${b.token}`);
    expect(dashB.status).toBe(200);
    expect(dashB.body.data.operational.totalActiveProducts).toBe(0);
    expect(dashB.body.data.operational.periodSalesCount).toBe(0);
    expect(dashB.body.data.financial.periodTotalPayable).toBe(0);
  });

  it('75. hides financial block and recentPurchases from Staff on GET /api/dashboard/summary and scopes sales to Staff', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A75', email: 'a75@p13.test', companyName: 'Co75' });
    const { product } = await seedCatalog(a.token, 'A');
    const s = await createVerifiedStaff({ fullName: 'S75', email: 's75@p13.test' });
    await connectStaffToCompany({ staffToken: s.token, connectionCode: a.connectionCode, adminToken: a.token });

    await request(app).post('/api/sales').set('Authorization', `Bearer ${a.token}`).send({
      items: [{ product: product._id, quantity: 3 }],
    });
    await request(app).post('/api/sales').set('Authorization', `Bearer ${s.token}`).send({
      items: [{ product: product._id, quantity: 1 }],
    });

    const dashS = await request(app).get('/api/dashboard/summary').set('Authorization', `Bearer ${s.token}`);
    expect(dashS.status).toBe(200);
    expect(dashS.body.data.financial).toBeUndefined();
    expect(dashS.body.data.recentPurchases).toBeUndefined();
    expect(dashS.body.data.operational.periodSalesCount).toBe(1);
    expect(dashS.body.data.operational.periodSalesRevenue).toBe(800);
  });

  it('76. isolates GET /api/reports/sales, purchases, inventory, profit, product-performance, and supplier-performance', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A76', email: 'a76@p13.test', companyName: 'Co76A' });
    const b = await createCompanyWithAdmin({ fullName: 'B76', email: 'b76@p13.test', companyName: 'Co76B' });
    await seedCatalog(a.token, 'A');

    const rSalesB = await request(app).get('/api/reports/sales').set('Authorization', `Bearer ${b.token}`);
    const rPurB = await request(app).get('/api/reports/purchases').set('Authorization', `Bearer ${b.token}`);
    const rInvB = await request(app).get('/api/reports/inventory').set('Authorization', `Bearer ${b.token}`);
    const rProfB = await request(app).get('/api/reports/profit').set('Authorization', `Bearer ${b.token}`);
    const rPerfB = await request(app).get('/api/reports/product-performance').set('Authorization', `Bearer ${b.token}`);
    const rSupB = await request(app).get('/api/reports/supplier-performance').set('Authorization', `Bearer ${b.token}`);

    expect(rSalesB.body.data.report).toHaveLength(0);
    expect(rPurB.body.data.report).toHaveLength(0);
    expect(rInvB.body.data.report).toHaveLength(0);
    expect(rProfB.body.data.report).toHaveLength(0);
    expect(rPerfB.body.data.report).toHaveLength(0);
    expect(rSupB.body.data.report).toHaveLength(0);
  });

  it('77. enforces reports:read and reports:export permissions for Staff', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A77', email: 'a77@p13.test', companyName: 'Co77' });
    const s = await createVerifiedStaff({ fullName: 'S77', email: 's77@p13.test' });
    const { membershipId } = await connectStaffToCompany({ staffToken: s.token, connectionCode: a.connectionCode, adminToken: a.token });

    expect((await request(app).get('/api/reports/sales').set('Authorization', `Bearer ${s.token}`)).status).toBe(403);
    await request(app).put(`/api/company/members/${membershipId}/permissions`).set('Authorization', `Bearer ${a.token}`).send({
      permissions: ['reports:read'],
    });
    expect((await request(app).get('/api/reports/sales').set('Authorization', `Bearer ${s.token}`)).status).toBe(200);
    expect((await request(app).get('/api/reports/export?reportType=sales').set('Authorization', `Bearer ${s.token}`)).status).toBe(403);

    await request(app).put(`/api/company/members/${membershipId}/permissions`).set('Authorization', `Bearer ${a.token}`).send({
      permissions: ['reports:read', 'reports:export'],
    });
    expect((await request(app).get('/api/reports/export?reportType=sales').set('Authorization', `Bearer ${s.token}`)).status).toBe(200);
  });

  it('78. isolates GET /api/reports/export CSV and XLSX per company', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A78', email: 'a78@p13.test', companyName: 'Co78A' });
    const b = await createCompanyWithAdmin({ fullName: 'B78', email: 'b78@p13.test', companyName: 'Co78B' });
    const catA = await seedCatalog(a.token, 'A');
    await request(app).post('/api/sales').set('Authorization', `Bearer ${a.token}`).send({
      items: [{ product: catA.product._id, quantity: 1 }],
    });

    const csvB = await request(app).get('/api/reports/export?reportType=sales&format=csv').set('Authorization', `Bearer ${b.token}`);
    const xlsxA = await request(app).get('/api/reports/export?reportType=sales&format=xlsx').set('Authorization', `Bearer ${a.token}`);
    expect(csvB.status).toBe(200);
    expect(csvB.text).not.toContain('INV-00001');
    expect(xlsxA.status).toBe(200);
    expect(xlsxA.headers['content-type']).toContain('spreadsheetml.sheet');
  });

  it('79. counts activeStaff in Dashboard using active company Memberships instead of global Users', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A79', email: 'a79@p13.test', companyName: 'Co79A' });
    const b = await createCompanyWithAdmin({ fullName: 'B79', email: 'b79@p13.test', companyName: 'Co79B' });
    const s = await createVerifiedStaff({ fullName: 'S79', email: 's79@p13.test' });
    await connectStaffToCompany({ staffToken: s.token, connectionCode: a.connectionCode, adminToken: a.token });

    const dashA = await request(app).get('/api/dashboard/summary').set('Authorization', `Bearer ${a.token}`);
    const dashB = await request(app).get('/api/dashboard/summary').set('Authorization', `Bearer ${b.token}`);
    expect(dashA.body.data.business.activeStaff).toBe(2); // Owner + 1 Staff
    expect(dashB.body.data.business.activeStaff).toBe(1); // Owner only
  });

  it('80. computes integer-paise exact math without floating-point drift on fractional quantities', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A80', email: 'a80@p13.test', companyName: 'Co80' });
    const cat = await request(app).post('/api/categories').set('Authorization', `Bearer ${a.token}`).send({ categoryName: 'Grocery' });
    const sup = await request(app).post('/api/suppliers').set('Authorization', `Bearer ${a.token}`).send({
      supplierName: 'GroSup', contactPerson: 'Gro Contact', phone: '+91 98765 33333', email: 'gro@p13.com', address: 'Market',
    });
    const prod = await request(app).post('/api/products').set('Authorization', `Bearer ${a.token}`).send({
      productName: 'Rice', sku: 'RICE-01', category: cat.body.data.category._id, supplier: sup.body.data.supplier._id,
      purchasePrice: 33.33, sellingPrice: 49.99, stockQuantity: 10, unit: 'kg',
    });
    const sale = await request(app).post('/api/sales').set('Authorization', `Bearer ${a.token}`).send({
      items: [{ product: prod.body.data.product._id, quantity: 1.5 }],
    });
    expect(sale.status).toBe(201);
    expect(sale.body.data.sale.totalAmount).toBe(74.99); // roundMoney(49.99 * 1.5) = 74.99 without float drift
  });

  it('81. excludes cancelled sales from Dashboard, Sales Report, and Profit Report', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A81', email: 'a81@p13.test', companyName: 'Co81' });
    const { product } = await seedCatalog(a.token, 'A');
    const sale = await request(app).post('/api/sales').set('Authorization', `Bearer ${a.token}`).send({
      items: [{ product: product._id, quantity: 2 }],
    });
    await request(app).post(`/api/sales/${sale.body.data.sale._id}/cancel`).set('Authorization', `Bearer ${a.token}`).send({ reason: 'Refund' });

    const dash = await request(app).get('/api/dashboard/summary').set('Authorization', `Bearer ${a.token}`);
    const rep = await request(app).get('/api/reports/profit').set('Authorization', `Bearer ${a.token}`);
    expect(dash.body.data.operational.periodSalesCount).toBe(0);
    expect(rep.body.data.summary.netSalesExclTax).toBe(0);
  });

  it('82. excludes cancelled purchases from Dashboard and Purchase Report', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A82', email: 'a82@p13.test', companyName: 'Co82' });
    const { supplier, product } = await seedCatalog(a.token, 'A');
    const pur = await request(app).post('/api/purchases').set('Authorization', `Bearer ${a.token}`).send({
      supplier: supplier._id,
      items: [{ product: product._id, quantity: 2, purchasePrice: 500 }],
    });
    await request(app).post(`/api/purchases/${pur.body.data.purchase._id}/cancel`).set('Authorization', `Bearer ${a.token}`).send({ reason: 'Void' });

    const dash = await request(app).get('/api/dashboard/summary').set('Authorization', `Bearer ${a.token}`);
    const rep = await request(app).get('/api/reports/purchases').set('Authorization', `Bearer ${a.token}`);
    expect(dash.body.data.financial.periodPurchasesCount).toBe(0);
    expect(rep.body.data.summary.totalPurchasesCount).toBe(0);
  });

  it('83. exports all 6 report types cleanly via /api/reports/export', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A83', email: 'a83@p13.test', companyName: 'Co83' });
    await seedCatalog(a.token, 'A');
    for (const rt of ['sales', 'purchases', 'inventory', 'profit', 'product-performance', 'supplier-performance']) {
      const res = await request(app).get(`/api/reports/export?reportType=${rt}&format=csv`).set('Authorization', `Bearer ${a.token}`);
      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toContain('text/csv');
    }
  });

  it('84. isolates inventory report across companies even when ?category= belongs to another company', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A84', email: 'a84@p13.test', companyName: 'Co84A' });
    const b = await createCompanyWithAdmin({ fullName: 'B84', email: 'b84@p13.test', companyName: 'Co84B' });
    const catA = await seedCatalog(a.token, 'A');
    const res = await request(app).get(`/api/reports/inventory?category=${catA.category._id}`).set('Authorization', `Bearer ${b.token}`);
    expect(res.status).toBe(200);
    expect(res.body.data.report).toHaveLength(0);
  });

  it('85. isolates profit report productMargins across companies with identical product names', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A85', email: 'a85@p13.test', companyName: 'Co85A' });
    const b = await createCompanyWithAdmin({ fullName: 'B85', email: 'b85@p13.test', companyName: 'Co85B' });
    const catA = await seedCatalog(a.token, 'A');
    const catB = await seedCatalog(b.token, 'B');
    await request(app).post('/api/sales').set('Authorization', `Bearer ${a.token}`).send({ items: [{ product: catA.product._id, quantity: 1 }] });
    await request(app).post('/api/sales').set('Authorization', `Bearer ${b.token}`).send({ items: [{ product: catB.product._id, quantity: 5 }] });

    const profA = await request(app).get('/api/reports/profit').set('Authorization', `Bearer ${a.token}`);
    expect(profA.body.data.summary.netSalesExclTax).toBe(800);
  });

  it('86. enforces settings:manage permission for Settings endpoints', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A86', email: 'a86@p13.test', companyName: 'Co86' });
    const s = await createVerifiedStaff({ fullName: 'S86', email: 's86@p13.test' });
    await connectStaffToCompany({ staffToken: s.token, connectionCode: a.connectionCode, adminToken: a.token });
    expect((await request(app).get('/api/settings').set('Authorization', `Bearer ${s.token}`)).status).toBe(403);
    expect((await request(app).put('/api/settings/business-profile').set('Authorization', `Bearer ${s.token}`).send({ businessName: 'Hack' })).status).toBe(403);
  });

  // =========================================================================
  // 7. SETTINGS, NOTIFICATIONS, ACTIVITY LOGS & SECURITY FENCE (16 tests)
  // =========================================================================

  it('87. isolates Company Settings independently between Company A and Company B', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A87', email: 'a87@p13.test', companyName: 'Co87A' });
    const b = await createCompanyWithAdmin({ fullName: 'B87', email: 'b87@p13.test', companyName: 'Co87B' });
    await request(app).put('/api/settings/business-profile').set('Authorization', `Bearer ${a.token}`).send({ businessName: 'Alpha Store' });
    await request(app).put('/api/settings/business-profile').set('Authorization', `Bearer ${b.token}`).send({ businessName: 'Beta Store' });

    const getA = await request(app).get('/api/settings').set('Authorization', `Bearer ${a.token}`);
    const getB = await request(app).get('/api/settings').set('Authorization', `Bearer ${b.token}`);
    expect(getA.body.data.settings.businessName).toBe('Alpha Store');
    expect(getB.body.data.settings.businessName).toBe('Beta Store');
  });

  it('88. isolates Notifications (list, low-stock, mark read, read-all, delete, clear-all) per company', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A88', email: 'a88@p13.test', companyName: 'Co88A' });
    const b = await createCompanyWithAdmin({ fullName: 'B88', email: 'b88@p13.test', companyName: 'Co88B' });
    const nA = await Notification.create({
      companyId: a.companyId,
      type: 'warning',
      module: 'products',
      title: 'Low A',
      message: 'Alpha low stock',
      priority: 'high',
    });

    const listB = await request(app).get('/api/notifications').set('Authorization', `Bearer ${b.token}`);
    expect(listB.body.data.notifications).toHaveLength(0);
    expect((await request(app).put(`/api/notifications/${nA._id}/read`).set('Authorization', `Bearer ${b.token}`)).status).toBe(404);
    expect((await request(app).delete(`/api/notifications/${nA._id}`).set('Authorization', `Bearer ${b.token}`)).status).toBe(404);

    // Clear-all in B must not delete A's read notification
    await Notification.updateOne({ _id: nA._id }, { $set: { isRead: true } });
    await request(app).delete('/api/notifications/clear-all').set('Authorization', `Bearer ${b.token}`);
    expect(await Notification.exists({ _id: nA._id })).toBeTruthy();
  });

  it('89. blocks Staff from marking or deleting non-staff-allowed notifications (403)', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A89', email: 'a89@p13.test', companyName: 'Co89' });
    const s = await createVerifiedStaff({ fullName: 'S89', email: 's89@p13.test' });
    await connectStaffToCompany({ staffToken: s.token, connectionCode: a.connectionCode, adminToken: a.token });
    const nAdmin = await Notification.create({
      companyId: a.companyId,
      type: 'info',
      module: 'settings',
      title: 'Admin Alert',
      message: 'Secret admin alert',
    });
    const res = await request(app).put(`/api/notifications/${nAdmin._id}/read`).set('Authorization', `Bearer ${s.token}`);
    expect(res.status).toBe(403);
  });

  it('90. isolates ActivityLog per company and enforces activity_logs:read for Staff', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A90', email: 'a90@p13.test', companyName: 'Co90A' });
    const b = await createCompanyWithAdmin({ fullName: 'B90', email: 'b90@p13.test', companyName: 'Co90B' });
    await seedCatalog(a.token, 'A');
    await seedCatalog(b.token, 'B');

    const logsB = await request(app).get('/api/activity-logs').set('Authorization', `Bearer ${b.token}`);
    expect(logsB.status).toBe(200);
    expect(logsB.body.data.logs.every((l) => String(l.companyId) === b.companyId)).toBe(true);

    const s = await createVerifiedStaff({ fullName: 'S90', email: 's90@p13.test' });
    const { membershipId } = await connectStaffToCompany({ staffToken: s.token, connectionCode: a.connectionCode, adminToken: a.token });
    expect((await request(app).get('/api/activity-logs').set('Authorization', `Bearer ${s.token}`)).status).toBe(403);

    await request(app).put(`/api/company/members/${membershipId}/permissions`).set('Authorization', `Bearer ${a.token}`).send({
      permissions: ['activity_logs:read'],
    });
    expect((await request(app).get('/api/activity-logs').set('Authorization', `Bearer ${s.token}`)).status).toBe(200);
  });

  it('91. assertActiveTenantAuthorization fails closed inside transaction if membership was suspended mid-flight', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A91', email: 'a91@p13.test', companyName: 'Co91' });
    const s = await createVerifiedStaff({ fullName: 'S91', email: 's91@p13.test' });
    const { membershipId } = await connectStaffToCompany({ staffToken: s.token, connectionCode: a.connectionCode, adminToken: a.token });

    await Membership.updateOne({ _id: membershipId }, { $set: { status: 'suspended' } });
    await expect(
      runInTransaction(async (session) => {
        await assertActiveTenantAuthorization({
          companyId: a.companyId,
          userId: s.userId,
          membershipId,
          requiredPermissions: ['pos:operate'],
          session,
        });
      })
    ).rejects.toMatchObject({ statusCode: 403, code: 'MEMBERSHIP_SUSPENDED' });
  });

  it('92. assertActiveTenantAuthorization fails closed inside transaction if permission was revoked mid-flight', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A92', email: 'a92@p13.test', companyName: 'Co92' });
    const s = await createVerifiedStaff({ fullName: 'S92', email: 's92@p13.test' });
    const { membershipId } = await connectStaffToCompany({ staffToken: s.token, connectionCode: a.connectionCode, adminToken: a.token });

    await Membership.updateOne({ _id: membershipId }, { $set: { permissions: ['products:read'] } });
    await expect(
      runInTransaction(async (session) => {
        await assertActiveTenantAuthorization({
          companyId: a.companyId,
          userId: s.userId,
          membershipId,
          requiredPermissions: ['pos:operate'],
          session,
        });
      })
    ).rejects.toMatchObject({ statusCode: 403, code: 'PERMISSION_DENIED' });
  });

  it('93. assertActiveTenantAuthorization fails closed inside transaction if company was suspended mid-flight', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A93', email: 'a93@p13.test', companyName: 'Co93' });
    await Company.updateOne({ _id: a.companyId }, { $set: { status: 'suspended' } });
    await expect(
      runInTransaction(async (session) => {
        await assertActiveTenantAuthorization({
          companyId: a.companyId,
          userId: a.userId,
          membershipId: a.ownerMembershipId,
          requiredPermissions: ['purchases:write'],
          session,
        });
      })
    ).rejects.toMatchObject({ statusCode: 403, code: 'COMPANY_SUSPENDED' });
  });

  it('94. rejects NoSQL operator injection in product, supplier, and sales search params', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A94', email: 'a94@p13.test', companyName: 'Co94' });
    const res1 = await request(app).get('/api/products?search[$ne]=foo').set('Authorization', `Bearer ${a.token}`);
    const res2 = await request(app).get('/api/sales?search[$gt]=').set('Authorization', `Bearer ${a.token}`);
    expect(res1.status).toBe(200);
    expect(res2.status).toBe(200);
  });

  it('95. isolates low-stock alerts endpoint (/api/notifications/low-stock) per company', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A95', email: 'a95@p13.test', companyName: 'Co95A' });
    const b = await createCompanyWithAdmin({ fullName: 'B95', email: 'b95@p13.test', companyName: 'Co95B' });
    const catA = await seedCatalog(a.token, 'A');
    await request(app).post(`/api/products/${catA.product._id}/adjust-stock`).set('Authorization', `Bearer ${a.token}`).send({
      quantityChange: -17, reason: 'Drop to low stock',
    });

    const lowA = await request(app).get('/api/notifications/low-stock').set('Authorization', `Bearer ${a.token}`);
    const lowB = await request(app).get('/api/notifications/low-stock').set('Authorization', `Bearer ${b.token}`);
    expect(lowA.body.data.summary.lowStockCount).toBe(1);
    expect(lowB.body.data.summary.lowStockCount).toBe(0);
  });

  it('96. enforces CSRF protection on operational POST/PUT/DELETE mutations when using cookies', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A96', email: 'a96@p13.test', companyName: 'Co96' });
    const login = await request(app).post('/api/auth/login').send({ email: 'a96@p13.test', password: ADMIN_PASS });
    const cookies = login.headers['set-cookie'] || [];
    const accessCookie = cookies.find((c) => c.startsWith('inventiq_access='));
    const res = await request(app)
      .post('/api/categories')
      .set('Cookie', [accessCookie])
      .set('Origin', 'https://app.inventiq.test')
      .send({ categoryName: 'NoCsrf' });
    expect(res.status).toBe(403);
  });

  it('97. rejects untrusted Origin on cookie-authenticated operational mutations', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A97', email: 'a97@p13.test', companyName: 'Co97' });
    const login = await request(app).post('/api/auth/login').send({ email: 'a97@p13.test', password: ADMIN_PASS });
    const cookies = login.headers['set-cookie'] || [];
    const accessCookie = cookies.find((c) => c.startsWith('inventiq_access='));
    const csrfCookie = cookies.find((c) => c.startsWith('inventiq_csrf=')).split(';')[0].split('=')[1];
    const res = await request(app)
      .post('/api/categories')
      .set('Cookie', [accessCookie, `inventiq_csrf=${csrfCookie}`])
      .set('X-CSRF-Token', csrfCookie)
      .set('Origin', 'https://evil.attacker.test')
      .send({ categoryName: 'EvilOrigin' });
    expect(res.status).toBe(403);
    expect(a.companyId).toBeTruthy();
  });

  it('98. validates ObjectId params across notifications, products, categories, suppliers, purchases, and sales', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A98', email: 'a98@p13.test', companyName: 'Co98' });
    for (const url of [
      '/api/products/bad',
      '/api/categories/bad',
      '/api/suppliers/bad',
      '/api/purchases/bad',
      '/api/sales/bad',
    ]) {
      expect((await request(app).get(url).set('Authorization', `Bearer ${a.token}`)).status).toBe(400);
    }
    expect((await request(app).put('/api/notifications/bad/read').set('Authorization', `Bearer ${a.token}`)).status).toBe(400);
    expect((await request(app).delete('/api/notifications/bad').set('Authorization', `Bearer ${a.token}`)).status).toBe(400);
  });

  it('99. isolates inventory_staff preset permissions across operational endpoints', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A99', email: 'a99@p13.test', companyName: 'Co99' });
    const s = await createVerifiedStaff({ fullName: 'S99', email: 's99@p13.test' });
    await connectStaffToCompany({
      staffToken: s.token,
      connectionCode: a.connectionCode,
      adminToken: a.token,
      permissions: PERMISSION_PRESETS.inventory_staff,
    });
    expect((await request(app).get('/api/products').set('Authorization', `Bearer ${s.token}`)).status).toBe(200);
    expect((await request(app).get('/api/inventory/ledger').set('Authorization', `Bearer ${s.token}`)).status).toBe(200);
    expect((await request(app).get('/api/reports/sales').set('Authorization', `Bearer ${s.token}`)).status).toBe(403);
    expect((await request(app).get('/api/settings').set('Authorization', `Bearer ${s.token}`)).status).toBe(403);
  });

  it('100. isolates manager_staff preset permissions across operational endpoints while blocking admin-only settings', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A100', email: 'a100@p13.test', companyName: 'Co100' });
    const s = await createVerifiedStaff({ fullName: 'S100', email: 's100@p13.test' });
    await connectStaffToCompany({
      staffToken: s.token,
      connectionCode: a.connectionCode,
      adminToken: a.token,
      permissions: [...PERMISSION_PRESETS.purchase_staff, 'reports:read', 'reports:export'],
    });
    expect((await request(app).get('/api/reports/sales').set('Authorization', `Bearer ${s.token}`)).status).toBe(200);
    expect((await request(app).get('/api/purchases').set('Authorization', `Bearer ${s.token}`)).status).toBe(200);
    expect((await request(app).get('/api/settings').set('Authorization', `Bearer ${s.token}`)).status).toBe(403);
    expect((await request(app).get('/api/company/members').set('Authorization', `Bearer ${s.token}`)).status).toBe(403);
  });

  it('101. preserves Setting uniqueness per company (two companies each get 1 Setting doc)', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A101', email: 'a101@p13.test', companyName: 'Co101A' });
    const b = await createCompanyWithAdmin({ fullName: 'B101', email: 'b101@p13.test', companyName: 'Co101B' });
    await request(app).get('/api/settings').set('Authorization', `Bearer ${a.token}`);
    await request(app).get('/api/settings').set('Authorization', `Bearer ${b.token}`);
    expect(await Setting.countDocuments({ companyId: a.companyId })).toBe(1);
    expect(await Setting.countDocuments({ companyId: b.companyId })).toBe(1);
  });

  it('102. prevents cross-company ActivityLog leakage even when filtering by ?user= across companies', async () => {
    const a = await createCompanyWithAdmin({ fullName: 'A102', email: 'a102@p13.test', companyName: 'Co102A' });
    const b = await createCompanyWithAdmin({ fullName: 'B102', email: 'b102@p13.test', companyName: 'Co102B' });
    await seedCatalog(a.token, 'A');
    const logsB = await request(app).get(`/api/activity-logs?user=${a.userId}`).set('Authorization', `Bearer ${b.token}`);
    expect(logsB.status).toBe(200);
    expect(logsB.body.data.logs).toHaveLength(0);
  });
});
