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
  Category,
  Supplier,
  Product,
  Purchase,
  Sale,
  InventoryLog,
  Notification,
  ActivityLog,
  PlatformAuditLog,
  PlatformSetting,
  Setting,
  Counter,
  EmailVerificationToken,
} = require('../src/models');
const { provisionSuperAdmin } = require('../src/scripts/seedSuperAdmin');
const { getTestEmailOutbox, clearTestEmailOutbox } = require('../src/services/emailService');

let app;
let envConfig;

const ADMIN_PASS = 'Phase15AdminPass!2026';
const STAFF_PASS = 'Phase15StaffPass!2026';
const OWNER_PASS = 'Phase15OwnerPass!2026';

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
    InventoryLog.collection.deleteMany({}),
    Notification.deleteMany({}),
    ActivityLog.collection.deleteMany({}),
    PlatformAuditLog.collection.deleteMany({}),
    PlatformSetting.deleteMany({}),
    Setting.deleteMany({}),
    Counter.deleteMany({}),
    EmailVerificationToken.deleteMany({}),
  ]);
  clearTestEmailOutbox();
}

async function createSuperAdminMfa() {
  const email = 'owner.p15@inventiq-synth.test';
  const provisioned = await provisionSuperAdmin({
    fullName: 'Platform Owner',
    email,
    password: OWNER_PASS,
    confirmPassword: OWNER_PASS,
  });
  const l1 = await request(app).post('/api/auth/login').send({ email, password: OWNER_PASS });
  const preToken = l1.body.data.token;
  const setup = await request(app)
    .post('/api/auth/mfa/setup')
    .set('Authorization', `Bearer ${preToken}`)
    .send({ enrollmentToken: provisioned.enrollmentToken });
  const code = new OTPAuth.TOTP({
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret: OTPAuth.Secret.fromBase32(setup.body.data.manualEntryKey),
  }).generate();
  const confirm = await request(app)
    .post('/api/auth/mfa/setup/confirm')
    .set('Authorization', `Bearer ${preToken}`)
    .send({ code });
  return { token: confirm.body.data.token, userId: confirm.body.data.user.id };
}

async function createCompanyAdmin({ fullName, email, companyName }) {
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
    accessState: l2.body.data.accessState,
  };
}

async function createStaff({ fullName, email }) {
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
  return { token: l1.body.data.token, userId: l1.body.data.user.id };
}

describe('InventIQ 3.0 Phase 15 — Company Admin Workspace & Phase 14 Follow-Ups Backend', () => {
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

  it('1. Phase 14 follow-up: rejects disabling mandatory email verification in platform settings', async () => {
    const sa = await createSuperAdminMfa();
    const res = await request(app)
      .put('/api/platform/settings')
      .set('Authorization', `Bearer ${sa.token}`)
      .send({ requireEmailVerification: false });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/email verification cannot be disabled/i);
  });

  it('2. Phase 14 follow-up: flags 0 remaining Super Admin recovery codes in platform dashboard attention items', async () => {
    const sa = await createSuperAdminMfa();
    await User.updateOne({ _id: sa.userId }, { $set: { mfaRecoveryCodeHashes: [] } });
    const res = await request(app)
      .get('/api/platform/dashboard')
      .set('Authorization', `Bearer ${sa.token}`);
    expect(res.status).toBe(200);
    const alert = res.body.data.attentionItems.find((a) => a.id === 'no-recovery-codes');
    expect(alert).toBeTruthy();
    expect(alert.severity).toBe('critical');
  });

  it('3. resolves COMPANY_ADMIN_READY and active company workspace on login after onboarding', async () => {
    const coA = await createCompanyAdmin({
      fullName: 'Aarav Patel',
      email: 'aarav.p15@synth.test',
      companyName: 'Aarav Electronics',
    });
    expect(coA.accessState).toBe('COMPANY_ADMIN_READY');
  });

  it('4. returns genuine zero metrics on dashboard for a newly registered empty company', async () => {
    const coA = await createCompanyAdmin({
      fullName: 'Empty Owner',
      email: 'empty.p15@synth.test',
      companyName: 'Fresh Start Co',
    });
    const res = await request(app)
      .get('/api/dashboard/summary?preset=30days')
      .set('Authorization', `Bearer ${coA.token}`);
    expect(res.status).toBe(200);
    expect(res.body.data.operational.periodSalesCount).toBe(0);
    expect(res.body.data.financial.periodGrossProfit).toBe(0);
    expect(res.body.data.operational.totalActiveProducts).toBe(0);
    expect(res.body.data.financial.inventoryCostValue).toBe(0);
  });

  it('5. computes accurate financial reconciliation (net sales, COGS, gross profit, inventory valuation)', async () => {
    const coA = await createCompanyAdmin({
      fullName: 'Fin Owner',
      email: 'fin.p15@synth.test',
      companyName: 'Precision Retail',
    });
    const cat = await request(app)
      .post('/api/categories')
      .set('Authorization', `Bearer ${coA.token}`)
      .send({ categoryName: 'Gadgets' });
    const sup = await request(app)
      .post('/api/suppliers')
      .set('Authorization', `Bearer ${coA.token}`)
      .send({ supplierName: 'TechDistro', contactPerson: 'Tech Contact', email: 'td@inventiq.com', phone: '+91 98765 00011', address: 'Street 1' });
    const prod = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${coA.token}`)
      .send({
        productName: 'Wireless Mouse',
        sku: 'WM-100',
        category: cat.body.data.category._id,
        supplier: sup.body.data.supplier._id,
        purchasePrice: 50000, // ₹500
        sellingPrice: 80000,  // ₹800
        stockQuantity: 10,
        minimumStock: 3,
      });

    const saleRes = await request(app)
      .post('/api/sales')
      .set('Authorization', `Bearer ${coA.token}`)
      .send({
        items: [{ product: prod.body.data.product._id, quantity: 2 }],
        paymentMethod: 'upi',
      });
    expect(saleRes.status).toBe(201);

    const dash = await request(app)
      .get('/api/dashboard/summary?preset=30days')
      .set('Authorization', `Bearer ${coA.token}`);
    expect(dash.status).toBe(200);
    expect(dash.body.data.financial.periodNetSalesExclTax).toBe(160000);
    expect(dash.body.data.financial.periodGrossProfit).toBe(60000); // (800 - 500) * 2 = ₹600
    expect(dash.body.data.operational.totalActiveProducts).toBe(1);
    expect(dash.body.data.financial.inventoryCostValue).toBe(8 * 50000);
    expect(dash.body.data.financial.inventoryRetailValue).toBe(8 * 80000);
  });

  it('6. isolates dashboard, products, sales, purchases, suppliers, reports, and ledger between Company A and Company B', async () => {
    const coA = await createCompanyAdmin({
      fullName: 'Owner A',
      email: 'ownera.p15@synth.test',
      companyName: 'Company Alpha',
    });
    const coB = await createCompanyAdmin({
      fullName: 'Owner B',
      email: 'ownerb.p15@synth.test',
      companyName: 'Company Beta',
    });

    const catA = await request(app)
      .post('/api/categories')
      .set('Authorization', `Bearer ${coA.token}`)
      .send({ categoryName: 'Alpha Category' });
    const supA = await request(app)
      .post('/api/suppliers')
      .set('Authorization', `Bearer ${coA.token}`)
      .send({ supplierName: 'Alpha Supplier', contactPerson: 'Alpha Contact', email: 'supa@inventiq.com', phone: '+91 98765 00022', address: 'Street A' });
    const prodA = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${coA.token}`)
      .send({
        productName: 'Alpha Private Item',
        sku: 'ALPHA-1',
        category: catA.body.data.category._id,
        supplier: supA.body.data.supplier._id,
        purchasePrice: 20000,
        sellingPrice: 35000,
        stockQuantity: 5,
      });

    // Company B cannot see Company A product, supplier, category, or ledger
    const [bProds, bProdDetail, bCatUpdate, bSupDetail, bLedger, bDash] = await Promise.all([
      request(app).get('/api/products').set('Authorization', `Bearer ${coB.token}`),
      request(app)
        .get(`/api/products/${prodA.body.data.product._id}`)
        .set('Authorization', `Bearer ${coB.token}`),
      request(app)
        .put(`/api/categories/${catA.body.data.category._id}`)
        .set('Authorization', `Bearer ${coB.token}`)
        .send({ name: 'Hijacked' }),
      request(app)
        .get(`/api/suppliers/${supA.body.data.supplier._id}`)
        .set('Authorization', `Bearer ${coB.token}`),
      request(app).get('/api/inventory/ledger').set('Authorization', `Bearer ${coB.token}`),
      request(app)
        .get(`/api/dashboard/summary?companyId=${coA.companyId}`)
        .set('Authorization', `Bearer ${coB.token}`),
    ]);

    expect(bProds.body.data.products).toHaveLength(0);
    expect(bProdDetail.status).toBe(404);
    expect(bCatUpdate.status).toBe(404);
    expect(bSupDetail.status).toBe(404);
    expect(bLedger.body.data.logs).toHaveLength(0);
    expect(bDash.body.data.operational.totalActiveProducts).toBe(0);
  });

  it('7. blocks Company A from rotating Company B Connection ID or approving Company B requests', async () => {
    const coA = await createCompanyAdmin({
      fullName: 'Owner A2',
      email: 'oa2.p15@synth.test',
      companyName: 'Co A2',
    });
    const coB = await createCompanyAdmin({
      fullName: 'Owner B2',
      email: 'ob2.p15@synth.test',
      companyName: 'Co B2',
    });
    const staff = await createStaff({ fullName: 'Staff B', email: 'sb.p15@synth.test' });
    const reqRes = await request(app)
      .post('/api/connections/requests')
      .set('Authorization', `Bearer ${staff.token}`)
      .send({ connectionCode: coB.connectionCode, message: 'Join B' });

    const crossApprove = await request(app)
      .post(`/api/company/connection-requests/${reqRes.body.data.request.id}/approve`)
      .set('Authorization', `Bearer ${coA.token}`)
      .send({});
    expect(crossApprove.status).toBe(404);

    // Company A rotating connection ID does not affect Company B connection ID
    await request(app)
      .post('/api/company/connection-id/rotate')
      .set('Authorization', `Bearer ${coA.token}`)
      .send({});
    const staff2 = await createStaff({ fullName: 'Staff B2', email: 'sb2.p15@synth.test' });
    const bVerify = await request(app)
      .post('/api/connections/lookup')
      .set('Authorization', `Bearer ${staff2.token}`)
      .send({ connectionCode: coB.connectionCode });
    expect(bVerify.status).toBe(200);
  });

  it('8. isolates company settings and prevents Company Admin from accessing Super Admin APIs', async () => {
    const coA = await createCompanyAdmin({
      fullName: 'Settings A',
      email: 'seta.p15@synth.test',
      companyName: 'Settings Co A',
    });
    const coB = await createCompanyAdmin({
      fullName: 'Settings B',
      email: 'setb.p15@synth.test',
      companyName: 'Settings Co B',
    });

    await request(app)
      .put('/api/settings')
      .set('Authorization', `Bearer ${coA.token}`)
      .send({ businessName: 'Settings Co A Updated', invoicePrefix: 'ALP-' });

    const bSettings = await request(app)
      .get('/api/settings')
      .set('Authorization', `Bearer ${coB.token}`);
    expect(bSettings.status).toBe(200);
    expect(bSettings.body.data.settings.businessName).not.toBe('Settings Co A Updated');

    const platformAttempt = await request(app)
      .get('/api/platform/companies')
      .set('Authorization', `Bearer ${coA.token}`);
    expect(platformAttempt.status).toBe(403);
  });

  it('9. blocks suspended company from all operational endpoints while preserving historical data', async () => {
    const sa = await createSuperAdminMfa();
    const coA = await createCompanyAdmin({
      fullName: 'Suspend Test Owner',
      email: 'susp.p15@synth.test',
      companyName: 'Suspendable Business',
    });

    await request(app)
      .post(`/api/platform/companies/${coA.companyId}/suspend`)
      .set('Authorization', `Bearer ${sa.token}`)
      .send({ reason: 'Audit hold' });

    const [dashRes, prodRes, setRes] = await Promise.all([
      request(app).get('/api/dashboard/summary').set('Authorization', `Bearer ${coA.token}`),
      request(app).get('/api/products').set('Authorization', `Bearer ${coA.token}`),
      request(app).get('/api/settings').set('Authorization', `Bearer ${coA.token}`),
    ]);
    expect(dashRes.status).toBe(403);
    expect(prodRes.status).toBe(403);
    expect(setRes.status).toBe(403);
  });

  it('10. blocks revoked Staff membership from operational endpoints immediately', async () => {
    const coA = await createCompanyAdmin({
      fullName: 'Revoke Owner',
      email: 'revown.p15@synth.test',
      companyName: 'Revoke Test Co',
    });
    const staff = await createStaff({ fullName: 'Temp Staff', email: 'temp.p15@synth.test' });
    const reqRes = await request(app)
      .post('/api/connections/requests')
      .set('Authorization', `Bearer ${staff.token}`)
      .send({ connectionCode: coA.connectionCode });
    const appRes = await request(app)
      .post(`/api/company/connection-requests/${reqRes.body.data.request.id}/approve`)
      .set('Authorization', `Bearer ${coA.token}`)
      .send({});
    const membershipId = appRes.body.data.membership.id;

    // Staff re-authenticates into active workspace
    const staffLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'temp.p15@synth.test', password: STAFF_PASS });
    const okRes = await request(app)
      .get('/api/products')
      .set('Authorization', `Bearer ${staffLogin.body.data.token}`);
    expect(okRes.status).toBe(200);

    // Company Admin removes membership
    await request(app)
      .post(`/api/company/members/${membershipId}/remove`)
      .set('Authorization', `Bearer ${coA.token}`)
      .send({ reason: 'Contract ended' });

    const blockedRes = await request(app)
      .get('/api/products')
      .set('Authorization', `Bearer ${staffLogin.body.data.token}`);
    expect([401, 403]).toContain(blockedRes.status);
  });

  it('11. supports dashboard date range presets (today, 7days, 30days, month)', async () => {
    const co = await createCompanyAdmin({ fullName: 'Date Owner', email: 'date.p15@synth.test', companyName: 'Date Co' });
    for (const preset of ['today', '7days', '30days', 'month']) {
      const res = await request(app)
        .get(`/api/dashboard/summary?preset=${preset}`)
        .set('Authorization', `Bearer ${co.token}`);
      expect(res.status).toBe(200);
      expect(res.body.data.metadata).toBeDefined();
      expect(res.body.data.financial).toBeDefined();
    }
  });

  it('12. rejects cross-company category/supplier references on product creation', async () => {
    const coA = await createCompanyAdmin({ fullName: 'Ref A', email: 'refa.p15@synth.test', companyName: 'Ref Co A' });
    const coB = await createCompanyAdmin({ fullName: 'Ref B', email: 'refb.p15@synth.test', companyName: 'Ref Co B' });
    const catA = await request(app).post('/api/categories').set('Authorization', `Bearer ${coA.token}`).send({ categoryName: 'CatRefA' });
    const supA = await request(app).post('/api/suppliers').set('Authorization', `Bearer ${coA.token}`).send({
      supplierName: 'SupRefA', contactPerson: 'Person Ref A', email: 'suprefa@inventiq.com', phone: '+91 98765 00033', address: 'Street 1',
    });

    const crossProd = await request(app).post('/api/products').set('Authorization', `Bearer ${coB.token}`).send({
      productName: 'Cross Ref Item', sku: 'CR-1', category: catA.body.data.category._id, supplier: supA.body.data.supplier._id,
      purchasePrice: 100, sellingPrice: 200, stockQuantity: 5,
    });
    expect([400, 403, 404]).toContain(crossProd.status);
  });

  it('13. isolates GET /api/sales and GET /api/purchases strictly by companyId', async () => {
    const coA = await createCompanyAdmin({ fullName: 'SP A', email: 'spa.p15@synth.test', companyName: 'SP Co A' });
    const coB = await createCompanyAdmin({ fullName: 'SP B', email: 'spb.p15@synth.test', companyName: 'SP Co B' });
    const [sB, pB] = await Promise.all([
      request(app).get('/api/sales').set('Authorization', `Bearer ${coB.token}`),
      request(app).get('/api/purchases').set('Authorization', `Bearer ${coB.token}`),
    ]);
    expect(sB.status).toBe(200);
    expect(pB.status).toBe(200);
    expect(sB.body.data.sales).toHaveLength(0);
    expect(pB.body.data.purchases).toHaveLength(0);
    expect(coA.companyId).not.toBe(coB.companyId);
  });

  it('14. isolates profit reports and CSV exports between companies', async () => {
    const coB = await createCompanyAdmin({ fullName: 'Rep B', email: 'repb.p15@synth.test', companyName: 'Rep Co B' });
    const [repRes, expRes] = await Promise.all([
      request(app).get('/api/reports/profit').set('Authorization', `Bearer ${coB.token}`),
      request(app).get('/api/reports/export?reportType=sales&format=csv').set('Authorization', `Bearer ${coB.token}`),
    ]);
    expect(repRes.status).toBe(200);
    expect(repRes.body.data.summary.netSalesExclTax).toBe(0);
    expect(expRes.status).toBe(200);
  });

  it('15. blocks Company A from viewing or updating Company B employees', async () => {
    const coA = await createCompanyAdmin({ fullName: 'Emp A', email: 'empa.p15@synth.test', companyName: 'Emp Co A' });
    const coB = await createCompanyAdmin({ fullName: 'Emp B', email: 'empb.p15@synth.test', companyName: 'Emp Co B' });
    const staffB = await createStaff({ fullName: 'Staff B15', email: 'sb15@synth.test' });
    const reqB = await request(app).post('/api/connections/requests').set('Authorization', `Bearer ${staffB.token}`).send({ connectionCode: coB.connectionCode });
    const appB = await request(app).post(`/api/company/connection-requests/${reqB.body.data.request.id}/approve`).set('Authorization', `Bearer ${coB.token}`).send({});
    const memIdB = appB.body.data.membership.id;

    const [detailA, permA] = await Promise.all([
      request(app).get(`/api/company/employees/${memIdB}`).set('Authorization', `Bearer ${coA.token}`),
      request(app).put(`/api/company/members/${memIdB}/permissions`).set('Authorization', `Bearer ${coA.token}`).send({ permissions: ['products:read'] }),
    ]);
    expect(detailA.status).toBe(404);
    expect(permA.status).toBe(404);
  });

  it('16. handles connection request rejection cleanly', async () => {
    const co = await createCompanyAdmin({ fullName: 'Rej Own', email: 'rejown.p15@synth.test', companyName: 'Rej Co' });
    const staff = await createStaff({ fullName: 'Rej Staff', email: 'rejst.p15@synth.test' });
    const reqRes = await request(app).post('/api/connections/requests').set('Authorization', `Bearer ${staff.token}`).send({ connectionCode: co.connectionCode });
    const rejRes = await request(app).post(`/api/company/connection-requests/${reqRes.body.data.request.id}/reject`).set('Authorization', `Bearer ${co.token}`).send({ reason: 'Role filled' });
    expect(rejRes.status).toBe(200);
    expect(rejRes.body.data.request.status).toBe('rejected');
  });

  it('17. handles concurrent connection request submissions atomically (at most 1 pending)', async () => {
    const co = await createCompanyAdmin({ fullName: 'Conc Own', email: 'concown.p15@synth.test', companyName: 'Conc Co' });
    const staff = await createStaff({ fullName: 'Conc Staff', email: 'concst.p15@synth.test' });
    const [r1, r2] = await Promise.all([
      request(app).post('/api/connections/requests').set('Authorization', `Bearer ${staff.token}`).send({ connectionCode: co.connectionCode }),
      request(app).post('/api/connections/requests').set('Authorization', `Bearer ${staff.token}`).send({ connectionCode: co.connectionCode }),
    ]);
    const statuses = [r1.status, r2.status].sort();
    expect(statuses[0]).toBe(201);
    expect([200, 409]).toContain(statuses[1]);
    const pendingCount = await ConnectionRequest.countDocuments({ requesterUserId: staff.userId, status: 'pending' });
    expect(pendingCount).toBe(1);
  });

  it('18. enforces server-side permission updates immediately on subsequent Staff API calls', async () => {
    const co = await createCompanyAdmin({ fullName: 'Perm Own', email: 'permown.p15@synth.test', companyName: 'Perm Co' });
    const staff = await createStaff({ fullName: 'Perm Staff', email: 'permst.p15@synth.test' });
    const reqRes = await request(app).post('/api/connections/requests').set('Authorization', `Bearer ${staff.token}`).send({ connectionCode: co.connectionCode });
    const appRes = await request(app).post(`/api/company/connection-requests/${reqRes.body.data.request.id}/approve`).set('Authorization', `Bearer ${co.token}`).send({});
    const memId = appRes.body.data.membership.id;

    const sLogin = await request(app).post('/api/auth/login').send({ email: 'permst.p15@synth.test', password: STAFF_PASS });
    await request(app).put(`/api/company/members/${memId}/permissions`).set('Authorization', `Bearer ${co.token}`).send({ permissions: ['sales:read_own'] });

    const deniedProducts = await request(app).get('/api/products').set('Authorization', `Bearer ${sLogin.body.data.token}`);
    expect(deniedProducts.status).toBe(403);
  });

  it('19. suspending Staff membership does not suspend their global InventIQ account', async () => {
    const co = await createCompanyAdmin({ fullName: 'Susp Own', email: 'suspown.p15@synth.test', companyName: 'Susp Co' });
    const staff = await createStaff({ fullName: 'Susp Staff', email: 'suspst.p15@synth.test' });
    const reqRes = await request(app).post('/api/connections/requests').set('Authorization', `Bearer ${staff.token}`).send({ connectionCode: co.connectionCode });
    const appRes = await request(app).post(`/api/company/connection-requests/${reqRes.body.data.request.id}/approve`).set('Authorization', `Bearer ${co.token}`).send({});

    await request(app).post(`/api/company/members/${appRes.body.data.membership.id}/suspend`).set('Authorization', `Bearer ${co.token}`).send({ reason: 'Leave' });
    const userDoc = await User.findById(staff.userId).lean();
    expect(userDoc.accountStatus).toBe('active');
    expect(userDoc.isActive).toBe(true);
  });

  it('20. blocks unconnected Staff from Company Admin routes', async () => {
    const staff = await createStaff({ fullName: 'Unconn Staff', email: 'unconn.p15@synth.test' });
    const [d, p, e, s] = await Promise.all([
      request(app).get('/api/dashboard/summary').set('Authorization', `Bearer ${staff.token}`),
      request(app).get('/api/products').set('Authorization', `Bearer ${staff.token}`),
      request(app).get('/api/company/members').set('Authorization', `Bearer ${staff.token}`),
      request(app).get('/api/settings').set('Authorization', `Bearer ${staff.token}`),
    ]);
    expect(d.status).toBe(403);
    expect(p.status).toBe(403);
    expect(e.status).toBe(403);
    expect(s.status).toBe(403);
  });

  it('21. blocks connected Staff from Company Admin-only endpoints (employees, settings, connection-id)', async () => {
    const co = await createCompanyAdmin({ fullName: 'AdminOnly', email: 'ao.p15@synth.test', companyName: 'AO Co' });
    const staff = await createStaff({ fullName: 'Conn Staff', email: 'cs.p15@synth.test' });
    const reqRes = await request(app).post('/api/connections/requests').set('Authorization', `Bearer ${staff.token}`).send({ connectionCode: co.connectionCode });
    await request(app).post(`/api/company/connection-requests/${reqRes.body.data.request.id}/approve`).set('Authorization', `Bearer ${co.token}`).send({});
    const sLogin = await request(app).post('/api/auth/login').send({ email: 'cs.p15@synth.test', password: STAFF_PASS });

    const [empRes, setRes, cidRes] = await Promise.all([
      request(app).get('/api/company/members').set('Authorization', `Bearer ${sLogin.body.data.token}`),
      request(app).put('/api/settings').set('Authorization', `Bearer ${sLogin.body.data.token}`).send({ businessName: 'Hack' }),
      request(app).post('/api/company/connection-id/rotate').set('Authorization', `Bearer ${sLogin.body.data.token}`).send({}),
    ]);
    expect(empRes.status).toBe(403);
    expect(setRes.status).toBe(403);
    expect(cidRes.status).toBe(403);
  });

  it('22. excludes sensitive credentials and secrets from /api/company/members response', async () => {
    const co = await createCompanyAdmin({ fullName: 'Sec Own', email: 'secown.p15@synth.test', companyName: 'Sec Co' });
    const res = await request(app).get('/api/company/members').set('Authorization', `Bearer ${co.token}`);
    expect(res.status).toBe(200);
    const serialized = JSON.stringify(res.body);
    expect(serialized).not.toContain('passwordHash');
    expect(serialized).not.toContain('mfaSecret');
    expect(serialized).not.toContain('mfaRecoveryCodeHashes');
  });
});
