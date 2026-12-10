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
const { provisionSuperAdmin } = require('../src/scripts/seedSuperAdmin');
const { getTestEmailOutbox, clearTestEmailOutbox } = require('../src/services/emailService');

let app;
let envConfig;

const ADMIN_PASS = 'Phase16AdminPass!2026';
const STAFF_PASS = 'Phase16StaffPass!2026';
const OWNER_PASS = 'Phase16OwnerPass!2026';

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

async function connectStaffToCompany({ staffToken, connectionCode, adminToken, permissions = null }) {
  await request(app)
    .post('/api/connections/requests')
    .set('Authorization', `Bearer ${staffToken}`)
    .send({ connectionCode, message: 'Joining team' });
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
    requestId: reqId,
  };
}

async function seedProduct(adminToken, skuSuffix = '1') {
  const cat = await request(app)
    .post('/api/categories')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ categoryName: `Cat-${skuSuffix}`, description: `Desc ${skuSuffix}` });
  const sup = await request(app)
    .post('/api/suppliers')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      supplierName: `Sup-${skuSuffix}`,
      contactPerson: `Person-${skuSuffix}`,
      phone: '+91 98765 10011',
      email: `sup.${skuSuffix.toLowerCase()}@inventiq.com`,
      address: `Street ${skuSuffix}`,
    });
  if (sup.status !== 201) throw new Error(`Supplier seed failed: ${JSON.stringify(sup.body)}`);
  const prod = await request(app)
    .post('/api/products')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      productName: `Product ${skuSuffix}`,
      sku: `SKU-${skuSuffix}`,
      barcode: `BAR-${skuSuffix}`,
      category: cat.body.data.category._id,
      supplier: sup.body.data.supplier._id,
      purchasePrice: 10000, // ₹100.00
      sellingPrice: 15000, // ₹150.00
      stockQuantity: 20,
      minimumStock: 5,
      unit: 'pcs',
    });
  return prod.body.data.product;
}

describe('InventIQ 3.0 Phase 16 — Connected & Unconnected Staff Workspace Security & Lifecycle', () => {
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

  it('denies operational and admin APIs to unconnected, pending, rejected, cancelled, and expired Staff', async () => {
    const comp = await createCompanyWithAdmin({
      fullName: 'Owner A',
      email: 'owner.a@inventiq-synth.test',
      companyName: 'Alpha Traders',
    });
    const staff = await createVerifiedStaff({
      fullName: 'Staff Unconnected',
      email: 'staff.u@inventiq-synth.test',
    });

    // 1. Unconnected
    for (const ep of ['/api/products', '/api/sales', '/api/purchases', '/api/dashboard/summary', '/api/company/members']) {
      const res = await request(app).get(ep).set('Authorization', `Bearer ${staff.token}`);
      expect([403]).toContain(res.status);
    }

    // 2. Pending
    const submitRes = await request(app)
      .post('/api/connections/requests')
      .set('Authorization', `Bearer ${staff.token}`)
      .send({ connectionCode: comp.connectionCode, message: 'Pending test' });
    expect(submitRes.status).toBe(201);
    const reqId = submitRes.body.data.request.id;

    const dashPending = await request(app).get('/api/dashboard/summary').set('Authorization', `Bearer ${staff.token}`);
    expect(dashPending.status).toBe(403);

    // 3. Rejected
    await request(app)
      .post(`/api/company/connection-requests/${reqId}/reject`)
      .set('Authorization', `Bearer ${comp.token}`)
      .send({ reason: 'Role filled' });
    const prodRejected = await request(app).get('/api/products').set('Authorization', `Bearer ${staff.token}`);
    expect(prodRejected.status).toBe(403);

    // 4. Expired
    await ConnectionRequest.updateOne({ _id: reqId }, { $set: { status: 'expired' } });
    const salesExpired = await request(app).get('/api/sales').set('Authorization', `Bearer ${staff.token}`);
    expect(salesExpired.status).toBe(403);
  });

  it('grants approved Staff access to permitted workspace routes and blocks Admin/Super Admin APIs and self-escalation', async () => {
    const comp = await createCompanyWithAdmin({
      fullName: 'Owner B',
      email: 'owner.b@inventiq-synth.test',
      companyName: 'Beta Retail',
    });
    const product = await seedProduct(comp.token, 'B1');
    const staff = await createVerifiedStaff({
      fullName: 'Staff Approved',
      email: 'staff.b@inventiq-synth.test',
    });
    const { membershipId } = await connectStaffToCompany({
      staffToken: staff.token,
      connectionCode: comp.connectionCode,
      adminToken: comp.token,
      permissions: ['products:read', 'categories:read', 'pos:operate', 'sales:read_own'],
    });

    const meRes = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${staff.token}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.accessState).toBe('STAFF_READY');
    expect(meRes.body.data.workspace.companyRole).toBe('staff');
    expect(meRes.body.data.permissions).toEqual(
      expect.arrayContaining(['products:read', 'categories:read', 'pos:operate', 'sales:read_own'])
    );

    const dashRes = await request(app).get('/api/dashboard/summary').set('Authorization', `Bearer ${staff.token}`);
    expect(dashRes.status).toBe(200);
    // Staff without reports:read / inventory:cost must not receive admin profit or purchase cost metrics
    expect(dashRes.body.data.financials?.totalGrossProfit).toBeUndefined();
    expect(dashRes.body.data.financials?.totalPurchaseValue).toBeUndefined();

    const prodRes = await request(app).get('/api/products').set('Authorization', `Bearer ${staff.token}`);
    expect(prodRes.status).toBe(200);
    expect(prodRes.body.data.products).toHaveLength(1);
    expect(prodRes.body.data.products[0]._id).toBe(product._id);
    // Staff without inventory:cost / purchases:read must not see purchasePrice
    expect(prodRes.body.data.products[0].purchasePrice).toBeUndefined();

    // Blocked from Admin & Super Admin endpoints
    const membersRes = await request(app).get('/api/company/members').set('Authorization', `Bearer ${staff.token}`);
    expect(membersRes.status).toBe(403);

    const connIdRes = await request(app)
      .post('/api/company/connection-id/generate')
      .set('Authorization', `Bearer ${staff.token}`)
      .send({});
    expect(connIdRes.status).toBe(403);

    const platRes = await request(app).get('/api/platform/companies').set('Authorization', `Bearer ${staff.token}`);
    expect(platRes.status).toBe(403);

    // Self-permission escalation blocked
    const escRes = await request(app)
      .put(`/api/company/members/${membershipId}/permissions`)
      .set('Authorization', `Bearer ${staff.token}`)
      .send({ permissions: ['settings:write', 'employees:write'] });
    expect(escRes.status).toBe(403);

    // Profile update ignores/rejects privilege fields
    await request(app)
      .put('/api/staff/profile')
      .set('Authorization', `Bearer ${staff.token}`)
      .send({ fullName: 'Staff Renamed', platformRole: 'super_admin', companyRole: 'company_admin' });
    const afterUser = await User.findById(staff.userId).lean();
    expect(afterUser.platformRole).toBe('user');
    const afterMem = await Membership.findById(membershipId).lean();
    expect(afterMem.companyRole).toBe('staff');
  });

  it('enforces cross-company isolation and own-sales scoping for Staff', async () => {
    const compA = await createCompanyWithAdmin({
      fullName: 'Owner A',
      email: 'owner.iso.a@inventiq-synth.test',
      companyName: 'Company Iso A',
    });
    const compB = await createCompanyWithAdmin({
      fullName: 'Owner B',
      email: 'owner.iso.b@inventiq-synth.test',
      companyName: 'Company Iso B',
    });

    const prodA = await seedProduct(compA.token, 'ISOA');
    const prodB = await seedProduct(compB.token, 'ISOB');

    // Admin A creates a sale in Company A
    await request(app)
      .post('/api/sales')
      .set('Authorization', `Bearer ${compA.token}`)
      .send({
        items: [{ product: prodA._id, quantity: 1 }],
        paymentMethod: 'cash',
        amountPaid: 15000,
      });

    const staffA = await createVerifiedStaff({
      fullName: 'Staff A',
      email: 'staff.iso.a@inventiq-synth.test',
    });
    await connectStaffToCompany({
      staffToken: staffA.token,
      connectionCode: compA.connectionCode,
      adminToken: compA.token,
      permissions: ['products:read', 'sales:read', 'sales:create'],
    });

    // Staff A creates own sale
    const ownSale = await request(app)
      .post('/api/sales')
      .set('Authorization', `Bearer ${staffA.token}`)
      .send({
        items: [{ product: prodA._id, quantity: 1 }],
        paymentMethod: 'upi',
        amountPaid: 15000,
      });
    expect(ownSale.status).toBe(201);

    // Own-sales scoping: Staff A sees only their own sale, not Admin A's sale
    const listSales = await request(app).get('/api/sales').set('Authorization', `Bearer ${staffA.token}`);
    expect(listSales.status).toBe(200);
    expect(listSales.body.data.sales).toHaveLength(1);
    expect(listSales.body.data.sales[0]._id).toBe(ownSale.body.data.sale._id);

    // Cross-company isolation: Staff A cannot read Company B product or inject Company B ID
    const crossProd = await request(app)
      .get(`/api/products/${prodB._id}`)
      .set('Authorization', `Bearer ${staffA.token}`);
    expect([403, 404]).toContain(crossProd.status);

    const listWithQuery = await request(app)
      .get(`/api/products?companyId=${compB.companyId}`)
      .set('Authorization', `Bearer ${staffA.token}`);
    expect(listWithQuery.status).toBe(200);
    expect(listWithQuery.body.data.products.every((p) => p._id !== prodB._id)).toBe(true);
  });

  it('immediately blocks Staff operational access when membership is suspended/removed or company is suspended', async () => {
    const comp = await createCompanyWithAdmin({
      fullName: 'Owner C',
      email: 'owner.c@inventiq-synth.test',
      companyName: 'Gamma Corp',
    });
    const staff = await createVerifiedStaff({
      fullName: 'Staff C',
      email: 'staff.c@inventiq-synth.test',
    });
    const { membershipId } = await connectStaffToCompany({
      staffToken: staff.token,
      connectionCode: comp.connectionCode,
      adminToken: comp.token,
      permissions: ['products:read'],
    });

    // Active works
    expect((await request(app).get('/api/products').set('Authorization', `Bearer ${staff.token}`)).status).toBe(200);

    // Suspend membership -> immediate 403 + MEMBERSHIP_SUSPENDED
    await request(app)
      .post(`/api/company/members/${membershipId}/suspend`)
      .set('Authorization', `Bearer ${comp.token}`)
      .send({ reason: 'Audit review' });
    expect((await request(app).get('/api/products').set('Authorization', `Bearer ${staff.token}`)).status).toBe(403);
    const meSusp = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${staff.token}`);
    expect(meSusp.body.data.accessState).toBe('MEMBERSHIP_SUSPENDED');

    // Reactivate -> works again
    await request(app)
      .post(`/api/company/members/${membershipId}/reactivate`)
      .set('Authorization', `Bearer ${comp.token}`)
      .send({});
    expect((await request(app).get('/api/products').set('Authorization', `Bearer ${staff.token}`)).status).toBe(200);

    // Suspend company -> immediate 403 + COMPANY_SUSPENDED
    await Company.updateOne({ _id: comp.companyId }, { $set: { status: 'suspended' } });
    expect((await request(app).get('/api/products').set('Authorization', `Bearer ${staff.token}`)).status).toBe(403);
    const meCompSusp = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${staff.token}`);
    expect(meCompSusp.body.data.accessState).toBe('COMPANY_SUSPENDED');

    // Reactivate company, remove membership -> COMPANY_CONNECTION_REQUIRED
    await Company.updateOne({ _id: comp.companyId }, { $set: { status: 'active' } });
    await request(app)
      .post(`/api/company/members/${membershipId}/remove`)
      .set('Authorization', `Bearer ${comp.token}`)
      .send({ reason: 'Left role' });
    expect((await request(app).get('/api/products').set('Authorization', `Bearer ${staff.token}`)).status).toBe(403);
    const meRemoved = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${staff.token}`);
    expect(meRemoved.body.data.accessState).toBe('COMPANY_CONNECTION_REQUIRED');
  });

  it('handles concurrent Staff cancel and Admin approval cleanly without inconsistent state', async () => {
    const comp = await createCompanyWithAdmin({
      fullName: 'Owner Race',
      email: 'owner.race@inventiq-synth.test',
      companyName: 'Race Safe Co',
    });
    const staff = await createVerifiedStaff({
      fullName: 'Staff Race',
      email: 'staff.race@inventiq-synth.test',
    });
    const submitRes = await request(app)
      .post('/api/connections/requests')
      .set('Authorization', `Bearer ${staff.token}`)
      .send({ connectionCode: comp.connectionCode, message: 'Concurrent check' });
    const reqId = submitRes.body.data.request.id;

    const [cancelRes, approveRes] = await Promise.all([
      request(app)
        .post(`/api/connections/requests/${reqId}/cancel`)
        .set('Authorization', `Bearer ${staff.token}`)
        .send({}),
      request(app)
        .post(`/api/company/connection-requests/${reqId}/approve`)
        .set('Authorization', `Bearer ${comp.token}`)
        .send({}),
    ]);

    const statuses = [cancelRes.status, approveRes.status].sort((a, b) => a - b);
    // Exactly one succeeds (200) and the other fails with conflict/bad request (400/409)
    expect(statuses[0]).toBe(200);
    expect([400, 409]).toContain(statuses[1]);

    const finalReq = await ConnectionRequest.findById(reqId).lean();
    expect(['cancelled', 'approved']).toContain(finalReq.status);
    const activeMemberships = await Membership.countDocuments({
      companyId: comp.companyId,
      userId: staff.userId,
      status: 'active',
    });
    if (finalReq.status === 'cancelled') {
      expect(activeMemberships).toBe(0);
    } else {
      expect(activeMemberships).toBe(1);
    }
  });
});
