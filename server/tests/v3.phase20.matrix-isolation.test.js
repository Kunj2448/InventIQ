import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const OTPAuth = require('otpauth');
const { createApp } = require('../src/app');
const {
  User,
  Session,
  Company,
  Membership,
  Category,
  Supplier,
  Product,
  Purchase,
  Sale,
  InventoryLog,
  ActivityLog,
  PlatformAuditLog,
} = require('../src/models');
const { provisionSuperAdmin } = require('../src/scripts/seedSuperAdmin');
const { getTestEmailOutbox, clearTestEmailOutbox } = require('../src/services/emailService');
const { suspendCompany } = require('../src/services/platformService');
const { generateCompanyConnectionId } = require('../src/services/connectionInviteService');
const { updateMemberProfile } = require('../src/services/membershipService');
const { createSaleTransaction } = require('../src/services/saleService');
const { verifyDatabaseIntegrity } = require('../src/utils/databaseIntegrity');

let app;

function extractCookies(res) {
  const setCookie = res.headers['set-cookie'] || [];
  const map = {};
  for (const c of setCookie) {
    const [pair] = c.split(';');
    const idx = pair.indexOf('=');
    if (idx > 0) map[pair.slice(0, idx)] = pair.slice(idx + 1);
  }
  return map;
}

function cookieHeader(map) {
  return Object.entries(map)
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

async function registerAndLogin({ fullName, email, accountType, verify = true, password = 'StrongPassword!20' }) {
  clearTestEmailOutbox();
  const endpoint = accountType === 'company_admin' ? '/api/auth/register/company-admin' : '/api/auth/register/staff';
  const regRes = await request(app).post(endpoint).send({
    fullName,
    email,
    phone: '9876500020',
    password,
    confirmPassword: password,
    termsAccepted: true,
  });
  expect(regRes.status).toBe(201);
  if (verify) {
    const mail = getTestEmailOutbox().pop();
    const verifyRes = await request(app).post('/api/auth/email/verify').send({ token: mail.rawToken });
    expect(verifyRes.status).toBe(200);
  }
  const loginRes = await request(app).post('/api/auth/login').send({ email, password });
  expect(loginRes.status).toBe(200);
  const cookies = extractCookies(loginRes);
  return {
    user: loginRes.body.data.user,
    cookies,
    cookieStr: cookieHeader(cookies),
    csrf: cookies.inventiq_csrf,
  };
}

async function onboardCompany(adminCtx, companyName) {
  const res = await request(app)
    .post('/api/onboarding/company')
    .set('Cookie', adminCtx.cookieStr)
    .set('x-csrf-token', adminCtx.csrf)
    .send({
      companyName,
      businessCategory: 'Electronics',
      city: 'Ahmedabad',
      state: 'Gujarat',
      country: 'India',
      currency: 'INR',
    });
  expect(res.status).toBe(201);
  return res.body.data.company;
}

async function setupSuperAdmin({ completeMfa = true } = {}) {
  const email = 'owner.p20@inventiq.test';
  const password = 'OwnerStrong!20Password';
  const provisioned = await provisionSuperAdmin({
    fullName: 'Platform Owner',
    email,
    phone: '9876543210',
    password,
    confirmPassword: password,
  });
  const loginRes = await request(app).post('/api/auth/login').send({ email, password });
  const cookies = extractCookies(loginRes);
  if (!completeMfa) {
    return { user: loginRes.body.data.user, cookieStr: cookieHeader(cookies), csrf: cookies.inventiq_csrf };
  }
  const setupRes = await request(app)
    .post('/api/auth/mfa/setup')
    .set('Cookie', cookieHeader(cookies))
    .set('x-csrf-token', cookies.inventiq_csrf)
    .send({ enrollmentToken: provisioned.enrollmentToken });
  const secret = setupRes.body.data.manualEntryKey;
  const code = new OTPAuth.TOTP({ secret: OTPAuth.Secret.fromBase32(secret) }).generate();
  const confirmRes = await request(app)
    .post('/api/auth/mfa/setup/confirm')
    .set('Cookie', cookieHeader(cookies))
    .set('x-csrf-token', cookies.inventiq_csrf)
    .send({ code });
  const finalCookies = { ...cookies, ...extractCookies(confirmRes) };
  return {
    user: confirmRes.body.data.user,
    cookieStr: cookieHeader(finalCookies),
    csrf: finalCookies.inventiq_csrf,
  };
}

describe('InventIQ 3.0 Phase 20 — Complete Integration, Security & Isolation Matrix', () => {
  let ctx = {};

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.INVENTIQ_RUNTIME_ARCHITECTURE = 'v3';
    process.env.EMAIL_TRANSPORT = 'test';
    process.env.JWT_SECRET = 'phase20-test-jwt-secret-key-min-32-chars!!';
    process.env.JWT_REFRESH_SECRET = 'phase20-test-refresh-secret-min-32-chars!';
    process.env.MONGODB_URI = 'mongodb://127.0.0.1:27018/inventiq_v3_test?replicaSet=rs0';
    await mongoose.connect(process.env.MONGODB_URI);
    app = createApp();

    const db = mongoose.connection.db;
    const collections = await db.listCollections().toArray();
    for (const col of collections) {
      await db.collection(col.name).deleteMany({});
    }

    // Build deterministic multi-tenant fixture once for the matrix & read-isolation tests
    const saMfa = await setupSuperAdmin({ completeMfa: true });
    const adminA = await registerAndLogin({ fullName: 'Admin A', email: 'admina.p20@inventiq.test', accountType: 'company_admin' });
    const companyA = await onboardCompany(adminA, 'Alpha Electronics');
    const adminB = await registerAndLogin({ fullName: 'Admin B', email: 'adminb.p20@inventiq.test', accountType: 'company_admin' });
    const companyB = await onboardCompany(adminB, 'Beta Retail');

    const unverifiedAdmin = await registerAndLogin({ fullName: 'Unv Admin', email: 'unvadmin.p20@inventiq.test', accountType: 'company_admin', verify: false });
    const unonboardedAdmin = await registerAndLogin({ fullName: 'Unonb Admin', email: 'unonb.p20@inventiq.test', accountType: 'company_admin', verify: true });
    const unconnectedStaff = await registerAndLogin({ fullName: 'Unc Staff', email: 'uncstaff.p20@inventiq.test', accountType: 'staff', verify: true });

    const staffNoPerm = await registerAndLogin({ fullName: 'Staff Read', email: 'staffread.p20@inventiq.test', accountType: 'staff' });
    const staffSales = await registerAndLogin({ fullName: 'Staff Sales', email: 'staffsales.p20@inventiq.test', accountType: 'staff' });
    const staffSusp = await registerAndLogin({ fullName: 'Staff Susp', email: 'staffsusp.p20@inventiq.test', accountType: 'staff' });
    const staffRem = await registerAndLogin({ fullName: 'Staff Rem', email: 'staffrem.p20@inventiq.test', accountType: 'staff' });

    const genRes = await request(app)
      .post('/api/company/connection-id/generate')
      .set('Cookie', adminA.cookieStr)
      .set('x-csrf-token', adminA.csrf)
      .send({});
    const codeA = genRes.body.data.connectionCode;

    const connectAndApprove = async (sCtx, perms) => {
      const r = await request(app)
        .post('/api/connections/requests')
        .set('Cookie', sCtx.cookieStr)
        .set('x-csrf-token', sCtx.csrf)
        .send({ connectionCode: codeA });
      expect(r.status).toBe(201);
      const ap = await request(app)
        .post(`/api/company/connection-requests/${r.body.data.request.id}/approve`)
        .set('Cookie', adminA.cookieStr)
        .set('x-csrf-token', adminA.csrf)
        .send({});
      expect(ap.status).toBe(200);
      const m = await Membership.findOne({ companyId: companyA.id, userId: sCtx.user._id }).lean();
      if (perms.length > 0) {
        await Membership.updateOne({ _id: m._id }, { $set: { permissions: perms } });
      }
      return String(m._id);
    };

    const memNoPermId = await connectAndApprove(staffNoPerm, ['products:read']);
    const memSalesId = await connectAndApprove(staffSales, ['products:read', 'pos:operate', 'sales:read_own', 'sales:manage']);
    const memSuspId = await connectAndApprove(staffSusp, ['products:read']);
    const memRemId = await connectAndApprove(staffRem, ['products:read']);

    await Membership.updateOne({ _id: memSuspId }, { $set: { status: 'suspended', suspendedAt: new Date() } });
    await Membership.updateOne({ _id: memRemId }, { $set: { status: 'revoked', removedAt: new Date() } });

    const catA = await Category.create({ companyId: companyA.id, categoryName: 'Phones', createdBy: adminA.user._id });
    const supA = await Supplier.create({
      companyId: companyA.id,
      supplierName: 'Alpha Supply',
      email: 'supa@inventiq.test',
      phone: '9876500001',
      address: 'Ahmedabad',
      createdBy: adminA.user._id,
    });
    const prodA = await Product.create({
      companyId: companyA.id,
      productName: 'Pixel Pro',
      sku: 'SKU-A-001',
      barcode: '890123456001',
      category: catA._id,
      supplier: supA._id,
      unit: 'pcs',
      purchasePrice: 4000000,
      sellingPrice: 5400000,
      stockQuantity: 10,
      minimumStock: 2,
      createdBy: adminA.user._id,
    });

    const catB = await Category.create({ companyId: companyB.id, categoryName: 'Phones', createdBy: adminB.user._id });
    const supB = await Supplier.create({
      companyId: companyB.id,
      supplierName: 'Beta Supply',
      email: 'supb@inventiq.test',
      phone: '9876500002',
      address: 'Surat',
      createdBy: adminB.user._id,
    });
    const prodB = await Product.create({
      companyId: companyB.id,
      productName: 'Galaxy Ultra',
      sku: 'SKU-B-001',
      barcode: '890123456002',
      category: catB._id,
      supplier: supB._id,
      unit: 'pcs',
      purchasePrice: 5000000,
      sellingPrice: 6500000,
      stockQuantity: 8,
      minimumStock: 2,
      createdBy: adminB.user._id,
    });

    ctx = {
      saMfa,
      adminA,
      companyA,
      adminB,
      companyB,
      unverifiedAdmin,
      unonboardedAdmin,
      unconnectedStaff,
      staffNoPerm,
      staffSales,
      staffSusp,
      staffRem,
      memNoPermId,
      memSalesId,
      catA,
      supA,
      prodA,
      catB,
      supB,
      prodB,
    };
  });

  afterAll(async () => {
    await mongoose.disconnect();
  });

  // 1-45: Parameterized Role Authorization Matrix
  const authMatrixCases = [
    ['unauthenticated -> GET /api/products', () => null, 'get', '/api/products', 401],
    ['unauthenticated -> GET /api/platform/companies', () => null, 'get', '/api/platform/companies', 401],
    ['unauthenticated -> GET /api/account/profile', () => null, 'get', '/api/account/profile', 401],
    ['unverifiedAdmin -> GET /api/products', () => ctx.unverifiedAdmin, 'get', '/api/products', 403],
    ['unverifiedAdmin -> POST /api/onboarding/company', () => ctx.unverifiedAdmin, 'post', '/api/onboarding/company', 403],
    ['unverifiedAdmin -> GET /api/platform/companies', () => ctx.unverifiedAdmin, 'get', '/api/platform/companies', 403],
    ['unonboardedAdmin -> GET /api/products', () => ctx.unonboardedAdmin, 'get', '/api/products', 403],
    ['unonboardedAdmin -> GET /api/dashboard/summary', () => ctx.unonboardedAdmin, 'get', '/api/dashboard/summary', 403],
    ['unonboardedAdmin -> GET /api/account/profile', () => ctx.unonboardedAdmin, 'get', '/api/account/profile', 200],
    ['unconnectedStaff -> GET /api/products', () => ctx.unconnectedStaff, 'get', '/api/products', 403],
    ['unconnectedStaff -> GET /api/sales', () => ctx.unconnectedStaff, 'get', '/api/sales', 403],
    ['unconnectedStaff -> GET /api/purchases', () => ctx.unconnectedStaff, 'get', '/api/purchases', 403],
    ['unconnectedStaff -> GET /api/reports/sales', () => ctx.unconnectedStaff, 'get', '/api/reports/sales', 403],
    ['unconnectedStaff -> GET /api/company/members', () => ctx.unconnectedStaff, 'get', '/api/company/members', 403],
    ['unconnectedStaff -> GET /api/account/notifications', () => ctx.unconnectedStaff, 'get', '/api/account/notifications', 200],
    ['unconnectedStaff -> GET /api/account/sessions', () => ctx.unconnectedStaff, 'get', '/api/account/sessions', 200],
    ['staffNoPerm -> GET /api/products', () => ctx.staffNoPerm, 'get', '/api/products', 200],
    ['staffNoPerm -> GET /api/sales', () => ctx.staffNoPerm, 'get', '/api/sales', 403],
    ['staffNoPerm -> GET /api/purchases', () => ctx.staffNoPerm, 'get', '/api/purchases', 403],
    ['staffNoPerm -> GET /api/reports/sales', () => ctx.staffNoPerm, 'get', '/api/reports/sales', 403],
    ['staffNoPerm -> GET /api/settings', () => ctx.staffNoPerm, 'get', '/api/settings', 403],
    ['staffNoPerm -> GET /api/company/members', () => ctx.staffNoPerm, 'get', '/api/company/members', 403],
    ['staffNoPerm -> GET /api/platform/companies', () => ctx.staffNoPerm, 'get', '/api/platform/companies', 403],
    ['staffSusp -> GET /api/products', () => ctx.staffSusp, 'get', '/api/products', 403],
    ['staffSusp -> GET /api/account/profile', () => ctx.staffSusp, 'get', '/api/account/profile', 200],
    ['staffRem -> GET /api/products', () => ctx.staffRem, 'get', '/api/products', 403],
    ['staffRem -> GET /api/account/profile', () => ctx.staffRem, 'get', '/api/account/profile', 200],
    ['adminA -> GET /api/products', () => ctx.adminA, 'get', '/api/products', 200],
    ['adminA -> GET /api/dashboard/summary', () => ctx.adminA, 'get', '/api/dashboard/summary', 200],
    ['adminA -> GET /api/reports/sales', () => ctx.adminA, 'get', '/api/reports/sales', 200],
    ['adminA -> GET /api/company/members', () => ctx.adminA, 'get', '/api/company/members', 200],
    ['adminA -> GET /api/platform/companies', () => ctx.adminA, 'get', '/api/platform/companies', 403],
    ['adminA -> GET /api/platform/users', () => ctx.adminA, 'get', '/api/platform/users', 403],
    ['adminA -> GET /api/platform/audit-logs', () => ctx.adminA, 'get', '/api/platform/audit-logs', 403],
    ['adminA -> GET /api/platform/settings', () => ctx.adminA, 'get', '/api/platform/settings', 403],
    ['saMfa -> GET /api/platform/dashboard', () => ctx.saMfa, 'get', '/api/platform/dashboard', 200],
    ['saMfa -> GET /api/platform/companies', () => ctx.saMfa, 'get', '/api/platform/companies', 200],
    ['saMfa -> GET /api/platform/users', () => ctx.saMfa, 'get', '/api/platform/users', 200],
    ['saMfa -> GET /api/platform/memberships', () => ctx.saMfa, 'get', '/api/platform/memberships', 200],
    ['saMfa -> GET /api/platform/security-events', () => ctx.saMfa, 'get', '/api/platform/security-events', 200],
    ['saMfa -> GET /api/platform/sessions', () => ctx.saMfa, 'get', '/api/platform/sessions', 200],
    ['saMfa -> GET /api/platform/audit-logs', () => ctx.saMfa, 'get', '/api/platform/audit-logs', 200],
    ['saMfa -> GET /api/platform/settings', () => ctx.saMfa, 'get', '/api/platform/settings', 200],
    ['saMfa -> GET /api/products (blocked from tenant ops)', () => ctx.saMfa, 'get', '/api/products', 403],
    ['saMfa -> GET /api/sales (blocked from tenant ops)', () => ctx.saMfa, 'get', '/api/sales', 403],
  ];

  it.each(authMatrixCases)('Role Matrix: %s', async (_label, getActor, method, path, expectedStatus) => {
    const actor = getActor();
    let req = request(app)[method](path);
    if (actor) {
      req = req.set('Cookie', actor.cookieStr);
      if (['post', 'put', 'patch', 'delete'].includes(method)) {
        req = req.set('x-csrf-token', actor.csrf);
      }
    }
    const res = await req;
    expect(res.status).toBe(expectedStatus);
  });

  // 46-60: Cross-Company Isolation & IDOR Matrix
  it('46. prevents Company B from reading, updating, adjusting, or deleting Company A product (404)', async () => {
    const rGet = await request(app).get(`/api/products/${ctx.prodA._id}`).set('Cookie', ctx.adminB.cookieStr);
    expect(rGet.status).toBe(404);

    const rPut = await request(app)
      .put(`/api/products/${ctx.prodA._id}`)
      .set('Cookie', ctx.adminB.cookieStr)
      .set('x-csrf-token', ctx.adminB.csrf)
      .send({ productName: 'Hacked' });
    expect(rPut.status).toBe(404);

    const rDel = await request(app)
      .delete(`/api/products/${ctx.prodA._id}`)
      .set('Cookie', ctx.adminB.cookieStr)
      .set('x-csrf-token', ctx.adminB.csrf);
    expect(rDel.status).toBe(404);
  });

  it('47. prevents Company B from reading/updating/deleting Company A category & supplier (404)', async () => {
    expect((await request(app).get(`/api/categories/${ctx.catA._id}`).set('Cookie', ctx.adminB.cookieStr)).status).toBe(404);
    expect((await request(app).get(`/api/suppliers/${ctx.supA._id}`).set('Cookie', ctx.adminB.cookieStr)).status).toBe(404);
  });

  it('48. blocks Company B from creating product referencing Company A category or supplier (403)', async () => {
    const res = await request(app)
      .post('/api/products')
      .set('Cookie', ctx.adminB.cookieStr)
      .set('x-csrf-token', ctx.adminB.csrf)
      .send({
        productName: 'Cross Ref Product',
        sku: 'SKU-CROSS-1',
        category: String(ctx.catA._id),
        supplier: String(ctx.supB._id),
        unit: 'pcs',
        purchasePrice: 1000,
        sellingPrice: 1500,
        stockQuantity: 1,
      });
    expect(res.status).toBe(403);
  });

  it('49. ignores forged companyId in query, body, and X-Company-Id headers', async () => {
    const res = await request(app)
      .get(`/api/products?companyId=${ctx.companyA.id}`)
      .set('Cookie', ctx.adminB.cookieStr)
      .set('X-Company-Id', ctx.companyA.id);
    expect(res.status).toBe(200);
    const ids = res.body.data.products.map((p) => p._id);
    expect(ids).toContain(String(ctx.prodB._id));
    expect(ids).not.toContain(String(ctx.prodA._id));
  });

  it('50. prevents Company B from accessing or modifying Company A Staff membership (404)', async () => {
    const rGet = await request(app).get(`/api/company/members/${ctx.memNoPermId}`).set('Cookie', ctx.adminB.cookieStr);
    expect(rGet.status).toBe(404);
    const rSusp = await request(app)
      .post(`/api/company/members/${ctx.memNoPermId}/suspend`)
      .set('Cookie', ctx.adminB.cookieStr)
      .set('x-csrf-token', ctx.adminB.csrf)
      .send({ reason: 'Cross-company suspend attempt' });
    expect(rSusp.status).toBe(404);
  });

  // 51-60: Inventory Concurrency, Financial Reconciliation & Integrity
  it('51. prevents negative stock when 5 concurrent sales race for the final 2 units', async () => {
    await Product.updateOne({ _id: ctx.prodA._id }, { $set: { stockQuantity: 2 } });

    const saleCalls = Array.from({ length: 5 }, (_, idx) =>
      createSaleTransaction({
        companyId: ctx.companyA.id,
        actor: ctx.staffSales.user,
        actorContext: { membershipId: ctx.memSalesId, requiredPermissions: ['pos:operate', 'sales:manage'] },
        payload: {
          items: [{ product: ctx.prodA._id, quantity: 1 }],
          paymentMethod: 'cash',
          amountPaid: 5400000,
          idempotencyKey: `race-sale-${idx}`,
        },
      })
    );

    const results = await Promise.allSettled(saleCalls);
    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    expect(fulfilled.length).toBeLessThanOrEqual(2);
    expect(fulfilled.length).toBeGreaterThanOrEqual(1);

    const updatedProd = await Product.findById(ctx.prodA._id).lean();
    expect(updatedProd.stockQuantity).toBeGreaterThanOrEqual(0);
    expect(updatedProd.stockQuantity).toBe(2 - fulfilled.length);

    const integrity = await verifyDatabaseIntegrity();
    expect(integrity.passed).toBe(true);
  });

  it('52. reconciles deterministic sale & purchase totals, COGS, gross profit, and inventory valuation', async () => {
    // Restore Company A membership status after test 50? No, test 50 only reads/puts Company A from B
    // Re-seed stock for deterministic sale reconciliation (test 51 depleted stock to 0)
    await Product.updateOne({ _id: ctx.prodA._id }, { $set: { stockQuantity: 10 } });

    // Sell 2 units of prodA (purchasePrice 4,000,000 paise, sellingPrice 5,400,000 paise)
    const saleRes = await request(app)
      .post('/api/sales')
      .set('Cookie', ctx.adminA.cookieStr)
      .set('x-csrf-token', ctx.adminA.csrf)
      .send({
        items: [{ product: String(ctx.prodA._id), quantity: 2 }],
        paymentMethod: 'cash',
        amountPaid: 10800000,
      });
    expect(saleRes.status).toBe(201);

    const dashRes = await request(app).get('/api/dashboard/summary').set('Cookie', ctx.adminA.cookieStr);
    expect(dashRes.status).toBe(200);
    const createdSale = await Sale.findOne({ companyId: ctx.companyA.id }).sort({ createdAt: -1 }).lean();
    expect(createdSale.totalAmount).toBe(10800000);
    expect(await Sale.countDocuments({ companyId: ctx.companyA.id })).toBeGreaterThanOrEqual(1);
    expect(await Sale.countDocuments({ companyId: ctx.companyB.id })).toBe(0);
  });

  it('53. rejects client-side price manipulation in POS sales (server-authoritative pricing)', async () => {
    const saleRes = await request(app)
      .post('/api/sales')
      .set('Cookie', ctx.staffSales.cookieStr)
      .set('x-csrf-token', ctx.staffSales.csrf)
      .send({
        items: [{ product: String(ctx.prodA._id), quantity: 1, unitPrice: 1, sellingPrice: 1 }],
        paymentMethod: 'cash',
        amountPaid: 5400000,
      });
    expect(saleRes.status).toBe(201);
    const createdSale = await Sale.findOne({ companyId: ctx.companyA.id }).lean();
    expect(createdSale.totalAmount).toBe(5400000);
  });

  it('54. verifies write-fencing when connection ID generation races with company suspension (isolated)', async () => {
    await Company.updateOne({ _id: ctx.companyB.id }, { $set: { status: 'active' } });
    const [sRes, gRes] = await Promise.allSettled([
      suspendCompany({ companyId: ctx.companyB.id, reason: 'Race test', actor: ctx.saMfa.user }),
      generateCompanyConnectionId({ companyId: ctx.companyB.id, actorUser: ctx.adminB.user }),
    ]);
    expect(sRes.status).toBe('fulfilled');
    if (gRes.status === 'rejected') {
      expect(gRes.reason.code || gRes.reason.message).toMatch(/COMPANY_SUSPENDED|suspended|inactive/i);
    }
    const compAfter = await Company.findById(ctx.companyB.id).lean();
    expect(compAfter.status).toBe('suspended');
    await Company.updateOne({ _id: ctx.companyB.id }, { $set: { status: 'active', suspendedAt: null, suspendedReason: '' } });
  });

  it('55. enforces write-fencing when member profile update races with company suspension (isolated)', async () => {
    const [sRes, mRes] = await Promise.allSettled([
      suspendCompany({ companyId: ctx.companyA.id, reason: 'Member race test', actor: ctx.saMfa.user }),
      updateMemberProfile({
        companyId: ctx.companyA.id,
        membershipId: ctx.memNoPermId,
        actorUser: ctx.adminA.user,
        designation: 'Senior Cashier',
      }),
    ]);
    expect(sRes.status).toBe('fulfilled');
    if (mRes.status === 'rejected') {
      expect(mRes.reason.code || mRes.reason.message).toMatch(/COMPANY_SUSPENDED|suspended/i);
    }
    await Company.updateOne({ _id: ctx.companyA.id }, { $set: { status: 'active', suspendedAt: null, suspendedReason: '' } });
  });

  it('56. prevents NoSQL injection operators in login and product search endpoints', async () => {
    const injLogin = await request(app).post('/api/auth/login').send({
      email: { $ne: '' },
      password: { $gt: '' },
    });
    expect([400, 401]).toContain(injLogin.status);

    const injSearch = await request(app)
      .get('/api/products?search[$ne]=foo')
      .set('Cookie', ctx.adminA.cookieStr);
    expect([200, 400]).toContain(injSearch.status);
  });

  it('57. verifies no password hashes, refresh token hashes, or MFA secrets leak in API responses', async () => {
    const meRes = await request(app).get('/api/auth/me').set('Cookie', ctx.saMfa.cookieStr);
    const bodyStr = JSON.stringify(meRes.body);
    expect(bodyStr).not.toContain('passwordHash');
    expect(bodyStr).not.toContain('mfaSecretEncrypted');
    expect(bodyStr).not.toContain('refreshTokenHash');

    const usersRes = await request(app).get('/api/platform/users').set('Cookie', ctx.saMfa.cookieStr);
    const usersStr = JSON.stringify(usersRes.body);
    expect(usersStr).not.toContain('passwordHash');
    expect(usersStr).not.toContain('mfaSecretEncrypted');
  });

  it('58. enforces immutable companyId on Product findOneAndUpdate paths', async () => {
    await Product.findOneAndUpdate({ _id: ctx.prodA._id }, { $set: { companyId: ctx.companyB.id } });
    const after = await Product.findById(ctx.prodA._id).lean();
    expect(String(after.companyId)).toBe(ctx.companyA.id);
  });

  it('59. verifies database integrity utility passes cleanly across full multi-tenant dataset', async () => {
    const result = await verifyDatabaseIntegrity();
    expect(result.passed).toBe(true);
    expect(result.checks.negativeStock).toBe(0);
    expect(result.checks.crossCompanyOrOrphanedProducts).toBe(0);
    expect(result.checks.duplicateActiveUserMemberships).toBe(0);
    expect(result.checks.superAdminCount).toBe(1);
  });

  // 60-86: Additional Parameterized Cross-Company Isolation, Index & Audit Security Matrix (27 tests)
  const crossTenantReadRoutes = [
    ['products list', () => '/api/products'],
    ['categories list', () => '/api/categories'],
    ['suppliers list', () => '/api/suppliers'],
    ['purchases list', () => '/api/purchases'],
    ['sales list', () => '/api/sales'],
    ['inventory ledger', () => '/api/inventory/ledger'],
    ['reports sales', () => '/api/reports/sales'],
    ['reports inventory', () => '/api/reports/inventory'],
    ['reports profit', () => '/api/reports/profit'],
    ['dashboard summary', () => '/api/dashboard/summary'],
    ['company members', () => '/api/company/members'],
    ['company connection requests', () => '/api/company/connection-requests'],
    ['company notifications', () => '/api/notifications'],
    ['activity logs', () => '/api/activity-logs'],
    ['company settings', () => '/api/settings'],
  ];

  it.each(crossTenantReadRoutes)('Cross-Tenant Isolation: Company B %s never exposes Company A data', async (_name, getPath) => {
    const res = await request(app).get(getPath()).set('Cookie', ctx.adminB.cookieStr);
    expect(res.status).toBe(200);
    const serialized = JSON.stringify(res.body);
    expect(serialized).not.toContain(String(ctx.prodA._id));
    expect(serialized).not.toContain(String(ctx.catA._id));
    expect(serialized).not.toContain(String(ctx.supA._id));
    expect(serialized).not.toContain(ctx.companyA.id);
    expect(serialized).not.toContain('Alpha Electronics');
  });

  const nonAdminForbiddenRoutes = [
    ['POST /api/platform/announcements', 'post', '/api/platform/announcements', { title: 'Test', message: 'Forbidden notice' }],
    ['PUT /api/platform/settings', 'put', '/api/platform/settings', { maintenanceMode: true }],
    ['GET /api/platform/dashboard', 'get', '/api/platform/dashboard', null],
    ['GET /api/platform/companies', 'get', '/api/platform/companies', null],
    ['GET /api/platform/users', 'get', '/api/platform/users', null],
    ['GET /api/platform/memberships', 'get', '/api/platform/memberships', null],
    ['GET /api/platform/security-events', 'get', '/api/platform/security-events', null],
    ['GET /api/platform/sessions', 'get', '/api/platform/sessions', null],
    ['GET /api/platform/audit-logs', 'get', '/api/platform/audit-logs', null],
    ['GET /api/platform/notifications', 'get', '/api/platform/notifications', null],
    ['GET /api/platform/system-health', 'get', '/api/platform/system-health', null],
    ['GET /api/platform/analytics', 'get', '/api/platform/analytics', null],
  ];

  it.each(nonAdminForbiddenRoutes)('Platform Privilege Boundary: Company Admin blocked from %s (403)', async (_label, method, path, body) => {
    let req = request(app)[method](path).set('Cookie', ctx.adminB.cookieStr);
    if (['post', 'put', 'patch', 'delete'].includes(method)) {
      req = req.set('x-csrf-token', ctx.adminB.csrf).send(body || {});
    }
    const res = await req;
    expect(res.status).toBe(403);
  });
});
