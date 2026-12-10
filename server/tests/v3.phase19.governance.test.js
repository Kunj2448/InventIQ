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
  CompanyInvite,
  ConnectionRequest,
  Notification,
  PlatformAuditLog,
  PlatformSetting,
  Category,
  Supplier,
  Product,
  Sale,
} = require('../src/models');
const { provisionSuperAdmin } = require('../src/scripts/seedSuperAdmin');
const { getTestEmailOutbox, clearTestEmailOutbox } = require('../src/services/emailService');
const { suspendCompany } = require('../src/services/platformService');
const { createSaleTransaction } = require('../src/services/saleService');
const { createPurchaseTransaction } = require('../src/services/purchaseService');
const { approveCompanyConnectionRequest } = require('../src/services/connectionRequestService');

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

async function createVerifiedUser({ fullName, email, accountType, password = 'StrongPassword!19' }) {
  clearTestEmailOutbox();
  const endpoint = accountType === 'company_admin' ? '/api/auth/register/company-admin' : '/api/auth/register/staff';
  const regRes = await request(app).post(endpoint).send({
    fullName,
    email,
    phone: '9876500019',
    password,
    confirmPassword: password,
    termsAccepted: true,
  });
  expect(regRes.status).toBe(201);
  const mail = getTestEmailOutbox().pop();
  const token = mail.rawToken;
  const verifyRes = await request(app).post('/api/auth/email/verify').send({ token });
  expect(verifyRes.status).toBe(200);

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

async function createCompanyWorkspace(adminCtx, companyName = 'Phase 19 Traders') {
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

async function createMfaVerifiedSuperAdmin(email = 'owner.p19@inventiq.test') {
  const password = 'OwnerStrong!19Password';
  const provisioned = await provisionSuperAdmin({
    fullName: 'Platform Owner',
    email,
    phone: '9876543210',
    password,
    confirmPassword: password,
  });

  const loginRes = await request(app).post('/api/auth/login').send({ email, password });
  expect(loginRes.status).toBe(200);
  const cookies = extractCookies(loginRes);

  const setupRes = await request(app)
    .post('/api/auth/mfa/setup')
    .set('Cookie', cookieHeader(cookies))
    .set('x-csrf-token', cookies.inventiq_csrf)
    .send({ enrollmentToken: provisioned.enrollmentToken });
  expect(setupRes.status).toBe(200);

  const secret = setupRes.body.data.manualEntryKey;
  const code = new OTPAuth.TOTP({ secret: OTPAuth.Secret.fromBase32(secret) }).generate();
  const confirmRes = await request(app)
    .post('/api/auth/mfa/setup/confirm')
    .set('Cookie', cookieHeader(cookies))
    .set('x-csrf-token', cookies.inventiq_csrf)
    .send({ code });
  expect(confirmRes.status).toBe(200);
  const finalCookies = { ...cookies, ...extractCookies(confirmRes) };
  return {
    user: confirmRes.body.data.user,
    cookies: finalCookies,
    cookieStr: cookieHeader(finalCookies),
    csrf: finalCookies.inventiq_csrf,
    totpSecret: secret,
  };
}

describe('InventIQ 3.0 Phase 19 — Company Suspension, Platform Security & Governance', () => {
  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.INVENTIQ_RUNTIME_ARCHITECTURE = 'v3';
    process.env.EMAIL_TRANSPORT = 'test';
    process.env.JWT_SECRET = 'phase19-test-jwt-secret-key-min-32-chars!!';
    process.env.JWT_REFRESH_SECRET = 'phase19-test-refresh-secret-min-32-chars!';
    process.env.MONGODB_URI = 'mongodb://127.0.0.1:27018/inventiq_v3_test?replicaSet=rs0';
    await mongoose.connect(process.env.MONGODB_URI);
    app = createApp();
  });

  afterAll(async () => {
    await mongoose.disconnect();
  });

  beforeEach(async () => {
    const db = mongoose.connection.db;
    const collections = await db.listCollections().toArray();
    for (const col of collections) {
      await db.collection(col.name).deleteMany({});
    }
  });

  it('1. blocks Company Admin and Staff from suspending or reactivating any company (403)', async () => {
    const adminA = await createVerifiedUser({ fullName: 'Admin A', email: 'admina.p19@inventiq.test', accountType: 'company_admin' });
    const companyA = await createCompanyWorkspace(adminA, 'Alpha Corp');
    const staff = await createVerifiedUser({ fullName: 'Staff A', email: 'staffa.p19@inventiq.test', accountType: 'staff' });

    const r1 = await request(app)
      .post(`/api/platform/companies/${companyA.id}/suspend`)
      .set('Cookie', adminA.cookieStr)
      .set('x-csrf-token', adminA.csrf)
      .send({ reason: 'Unauthorized attempt' });
    expect(r1.status).toBe(403);

    const r2 = await request(app)
      .post(`/api/platform/companies/${companyA.id}/reactivate`)
      .set('Cookie', staff.cookieStr)
      .set('x-csrf-token', staff.csrf)
      .send({ reason: 'Unauthorized attempt' });
    expect(r2.status).toBe(403);
  });

  it('2. blocks Super Admin without MFA verification from platform suspension endpoints', async () => {
    const password = 'OwnerStrong!19Password';
    await provisionSuperAdmin({
      fullName: 'Platform Owner',
      email: 'owner.nomfa@inventiq.test',
      phone: '9876543210',
      password,
      confirmPassword: password,
    });
    const loginRes = await request(app).post('/api/auth/login').send({ email: 'owner.nomfa@inventiq.test', password });
    const cookies = extractCookies(loginRes);

    const adminA = await createVerifiedUser({ fullName: 'Admin A', email: 'admina2.p19@inventiq.test', accountType: 'company_admin' });
    const companyA = await createCompanyWorkspace(adminA, 'Alpha Corp');

    const res = await request(app)
      .post(`/api/platform/companies/${companyA.id}/suspend`)
      .set('Cookie', cookieHeader(cookies))
      .set('x-csrf-token', cookies.inventiq_csrf)
      .send({ reason: 'Should fail without MFA' });
    expect(res.status).toBe(403);
  });

  it('3. enforces structured suspension reasons, validation, and hides internalNote from tenant users', async () => {
    const sa = await createMfaVerifiedSuperAdmin();
    const adminA = await createVerifiedUser({ fullName: 'Admin A', email: 'admina3.p19@inventiq.test', accountType: 'company_admin' });
    const companyA = await createCompanyWorkspace(adminA, 'Alpha Corp');

    const badReason = await request(app)
      .post(`/api/platform/companies/${companyA.id}/suspend`)
      .set('Cookie', sa.cookieStr)
      .set('x-csrf-token', sa.csrf)
      .send({ reason: 'no' });
    expect(badReason.status).toBe(400);

    const suspRes = await request(app)
      .post(`/api/platform/companies/${companyA.id}/suspend`)
      .set('Cookie', sa.cookieStr)
      .set('x-csrf-token', sa.csrf)
      .send({
        reason: 'Temporary security review in progress',
        reasonCategory: 'security_investigation',
        internalNote: 'CONFIDENTIAL_ANALYST_TICKET_9912',
      });
    expect(suspRes.status).toBe(200);
    expect(suspRes.body.data.company.status).toBe('suspended');
    expect(suspRes.body.data.company.internalSuspensionNote).toBe('CONFIDENTIAL_ANALYST_TICKET_9912');

    // Company Admin /auth/me shows user-safe reason, NEVER internalNote
    const meRes = await request(app).get('/api/auth/me').set('Cookie', adminA.cookieStr);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.accessState).toBe('COMPANY_SUSPENDED');
    expect(meRes.body.data.membershipContext.companySuspendedReason).toBe('Temporary security review in progress');
    expect(JSON.stringify(meRes.body)).not.toContain('CONFIDENTIAL_ANALYST_TICKET_9912');
  });

  it('4. rejects duplicate suspension and invalid status transitions without duplicate audits/notifications', async () => {
    const sa = await createMfaVerifiedSuperAdmin();
    const adminA = await createVerifiedUser({ fullName: 'Admin A', email: 'admina4.p19@inventiq.test', accountType: 'company_admin' });
    const companyA = await createCompanyWorkspace(adminA, 'Alpha Corp');

    // Reactivating an already-active company fails (409)
    const reactivateActive = await request(app)
      .post(`/api/platform/companies/${companyA.id}/reactivate`)
      .set('Cookie', sa.cookieStr)
      .set('x-csrf-token', sa.csrf)
      .send({ reason: 'Invalid transition' });
    expect(reactivateActive.status).toBe(409);

    const s1 = await request(app)
      .post(`/api/platform/companies/${companyA.id}/suspend`)
      .set('Cookie', sa.cookieStr)
      .set('x-csrf-token', sa.csrf)
      .send({ reason: 'Policy violation review' });
    expect(s1.status).toBe(200);

    const s2 = await request(app)
      .post(`/api/platform/companies/${companyA.id}/suspend`)
      .set('Cookie', sa.cookieStr)
      .set('x-csrf-token', sa.csrf)
      .send({ reason: 'Duplicate suspend call' });
    expect(s2.status).toBe(409);

    const audits = await PlatformAuditLog.countDocuments({ companyId: companyA.id, action: 'COMPANY_SUSPENDED' });
    expect(audits).toBe(1);
    const notifs = await Notification.countDocuments({ recipientUserId: adminA.user._id, title: 'Company Workspace Suspended' });
    expect(notifs).toBe(1);
  });

  it('5. blocks all operational business APIs for suspended company while keeping Company B unaffected', async () => {
    const sa = await createMfaVerifiedSuperAdmin();
    const adminA = await createVerifiedUser({ fullName: 'Admin A', email: 'admina5.p19@inventiq.test', accountType: 'company_admin' });
    const companyA = await createCompanyWorkspace(adminA, 'Alpha Corp');
    const adminB = await createVerifiedUser({ fullName: 'Admin B', email: 'adminb5.p19@inventiq.test', accountType: 'company_admin' });
    await createCompanyWorkspace(adminB, 'Beta Corp');

    await request(app)
      .post(`/api/platform/companies/${companyA.id}/suspend`)
      .set('Cookie', sa.cookieStr)
      .set('x-csrf-token', sa.csrf)
      .send({ reason: 'Administrative restriction' });

    for (const ep of ['/api/dashboard/summary', '/api/products', '/api/categories', '/api/suppliers', '/api/sales', '/api/purchases', '/api/reports/sales', '/api/settings', '/api/company/members']) {
      const resA = await request(app).get(ep).set('Cookie', adminA.cookieStr);
      expect(resA.status).toBe(403);
      expect(resA.body.code).toBe('COMPANY_SUSPENDED');

      const resB = await request(app).get(ep).set('Cookie', adminB.cookieStr);
      expect(resB.status).toBe(200);
    }
  });

  it('6. preserves personal account access (profile, settings, sessions, personal notifications) during company suspension', async () => {
    const sa = await createMfaVerifiedSuperAdmin();
    const adminA = await createVerifiedUser({ fullName: 'Admin A', email: 'admina6.p19@inventiq.test', accountType: 'company_admin' });
    const companyA = await createCompanyWorkspace(adminA, 'Alpha Corp');

    await request(app)
      .post(`/api/platform/companies/${companyA.id}/suspend`)
      .set('Cookie', sa.cookieStr)
      .set('x-csrf-token', sa.csrf)
      .send({ reason: 'Company requested pause' });

    const profRes = await request(app).get('/api/account/profile').set('Cookie', adminA.cookieStr);
    expect(profRes.status).toBe(200);

    const sessRes = await request(app).get('/api/account/sessions').set('Cookie', adminA.cookieStr);
    expect(sessRes.status).toBe(200);

    const compNotifBlocked = await request(app).get('/api/notifications').set('Cookie', adminA.cookieStr);
    expect(compNotifBlocked.status).toBe(403);
    expect(compNotifBlocked.body.code).toBe('COMPANY_SUSPENDED');

    const notifRes = await request(app).get('/api/account/notifications').set('Cookie', adminA.cookieStr);
    expect(notifRes.status).toBe(200);
    const notifList = notifRes.body.data.items || notifRes.body.data.notifications || [];
    expect(notifList.some((n) => n.title === 'Company Workspace Suspended')).toBe(true);

    // Refreshing token still resolves COMPANY_SUSPENDED
    const refRes = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', adminA.cookieStr)
      .set('x-csrf-token', adminA.csrf);
    expect(refRes.status).toBe(200);
    expect(refRes.body.data.accessState).toBe('COMPANY_SUSPENDED');
  });

  it('7. revokes active Company Connection IDs and expires pending requests upon suspension', async () => {
    const sa = await createMfaVerifiedSuperAdmin();
    const adminA = await createVerifiedUser({ fullName: 'Admin A', email: 'admina7.p19@inventiq.test', accountType: 'company_admin' });
    const companyA = await createCompanyWorkspace(adminA, 'Alpha Corp');
    const staff = await createVerifiedUser({ fullName: 'Staff A', email: 'staffa7.p19@inventiq.test', accountType: 'staff' });

    const genRes = await request(app)
      .post('/api/company/connection-id/generate')
      .set('Cookie', adminA.cookieStr)
      .set('x-csrf-token', adminA.csrf)
      .send({});
    expect(genRes.status).toBe(201);
    const code = genRes.body.data.connectionCode;

    const reqRes = await request(app)
      .post('/api/connections/requests')
      .set('Cookie', staff.cookieStr)
      .set('x-csrf-token', staff.csrf)
      .send({ connectionCode: code, message: 'Please approve' });
    expect(reqRes.status).toBe(201);

    await request(app)
      .post(`/api/platform/companies/${companyA.id}/suspend`)
      .set('Cookie', sa.cookieStr)
      .set('x-csrf-token', sa.csrf)
      .send({ reason: 'Security audit' });

    const activeInvites = await CompanyInvite.countDocuments({ companyId: companyA.id, status: 'active' });
    expect(activeInvites).toBe(0);
    const pendingReqs = await ConnectionRequest.countDocuments({ companyId: companyA.id, status: 'pending' });
    expect(pendingReqs).toBe(0);
    const expiredReqs = await ConnectionRequest.countDocuments({ companyId: companyA.id, status: 'expired' });
    expect(expiredReqs).toBe(1);

    // Lookup with old code fails after suspension & after reactivation
    await request(app)
      .post(`/api/platform/companies/${companyA.id}/reactivate`)
      .set('Cookie', sa.cookieStr)
      .set('x-csrf-token', sa.csrf)
      .send({ reason: 'Restored' });

    const lookupAfter = await request(app)
      .post('/api/connections/lookup')
      .set('Cookie', staff.cookieStr)
      .set('x-csrf-token', staff.csrf)
      .send({ connectionCode: code });
    expect([400, 404]).toContain(lookupAfter.status);
  });

  it('8. enforces transactional write-fencing when sale creation races with company suspension', async () => {
    const sa = await createMfaVerifiedSuperAdmin();
    const adminA = await createVerifiedUser({ fullName: 'Admin A', email: 'admina8.p19@inventiq.test', accountType: 'company_admin' });
    const companyA = await createCompanyWorkspace(adminA, 'Alpha Corp');

    const cat = await Category.create({ companyId: companyA.id, categoryName: 'Phones', createdBy: adminA.user._id });
    const sup = await Supplier.create({
      companyId: companyA.id,
      supplierName: 'Demo Supplier',
      email: 'supplier8@inventiq.test',
      phone: '9876500099',
      address: '123 Market Road, Ahmedabad',
      createdBy: adminA.user._id,
    });
    const prod = await Product.create({
      companyId: companyA.id,
      productName: 'Demo Phone',
      sku: 'SKU-P19-01',
      category: cat._id,
      supplier: sup._id,
      unit: 'pcs',
      purchasePrice: 10000,
      sellingPrice: 15000,
      stockQuantity: 10,
      createdBy: adminA.user._id,
    });
    const adminMembership = await Membership.findOne({ companyId: companyA.id, userId: adminA.user._id }).lean();

    const [suspResult, saleResult] = await Promise.allSettled([
      suspendCompany({ companyId: companyA.id, reason: 'Concurrent suspension fence test', actor: sa.user }),
      createSaleTransaction({
        companyId: companyA.id,
        actor: adminA.user,
        actorContext: { membershipId: adminMembership._id, requiredPermissions: ['sales:create'] },
        payload: {
          items: [{ product: prod._id, quantity: 1 }],
          paymentMethod: 'cash',
          amountPaid: 15000,
        },
      }),
    ]);

    expect(suspResult.status).toBe('fulfilled');
    const updatedCompany = await Company.findById(companyA.id).lean();
    expect(updatedCompany.status).toBe('suspended');
    // Sale either committed cleanly BEFORE suspension or failed with COMPANY_SUSPENDED
    if (saleResult.status === 'rejected') {
      expect(saleResult.reason.code || saleResult.reason.message).toMatch(/COMPANY_SUSPENDED|suspended/i);
    }
    const finalProd = await Product.findById(prod._id).lean();
    expect([9, 10]).toContain(finalProd.stockQuantity);
    const salesCount = await Sale.countDocuments({ companyId: companyA.id });
    expect(salesCount).toBe(finalProd.stockQuantity === 9 ? 1 : 0);
  });

  it('9. reactivates eligible company members without auto-reactivating individually suspended Staff or revoked sessions', async () => {
    const sa = await createMfaVerifiedSuperAdmin();
    const adminA = await createVerifiedUser({ fullName: 'Admin A', email: 'admina9.p19@inventiq.test', accountType: 'company_admin' });
    const companyA = await createCompanyWorkspace(adminA, 'Alpha Corp');
    const staff = await createVerifiedUser({ fullName: 'Staff A', email: 'staffa9.p19@inventiq.test', accountType: 'staff' });

    const genRes = await request(app)
      .post('/api/company/connection-id/generate')
      .set('Cookie', adminA.cookieStr)
      .set('x-csrf-token', adminA.csrf)
      .send({});
    const reqRes = await request(app)
      .post('/api/connections/requests')
      .set('Cookie', staff.cookieStr)
      .set('x-csrf-token', staff.csrf)
      .send({ connectionCode: genRes.body.data.connectionCode });
    await request(app)
      .post(`/api/company/connection-requests/${reqRes.body.data.request.id}/approve`)
      .set('Cookie', adminA.cookieStr)
      .set('x-csrf-token', adminA.csrf)
      .send({});

    // Suspend Staff individually first
    const staffMem = await Membership.findOne({ companyId: companyA.id, userId: staff.user._id }).lean();
    await Membership.updateOne({ _id: staffMem._id }, { $set: { status: 'suspended', suspendedAt: new Date() } });

    await request(app)
      .post(`/api/platform/companies/${companyA.id}/suspend`)
      .set('Cookie', sa.cookieStr)
      .set('x-csrf-token', sa.csrf)
      .send({ reason: 'Temporary pause' });

    await request(app)
      .post(`/api/platform/companies/${companyA.id}/reactivate`)
      .set('Cookie', sa.cookieStr)
      .set('x-csrf-token', sa.csrf)
      .send({ reason: 'Restored' });

    const adminMe = await request(app).get('/api/auth/me').set('Cookie', adminA.cookieStr);
    expect(adminMe.body.data.accessState).toBe('COMPANY_ADMIN_READY');

    const staffMe = await request(app).get('/api/auth/me').set('Cookie', staff.cookieStr);
    expect(staffMe.body.data.accessState).toBe('MEMBERSHIP_SUSPENDED');
  });

  it('10. enforces global user restriction/restoration while protecting Super Admin from self/admin restriction', async () => {
    const sa = await createMfaVerifiedSuperAdmin();
    const staff = await createVerifiedUser({ fullName: 'Staff U', email: 'staffu.p19@inventiq.test', accountType: 'staff' });

    // Super Admin cannot be suspended
    const selfSuspend = await request(app)
      .post(`/api/platform/users/${sa.user._id}/suspend`)
      .set('Cookie', sa.cookieStr)
      .set('x-csrf-token', sa.csrf)
      .send({ reason: 'Test protect' });
    expect(selfSuspend.status).toBe(403);

    // Suspend ordinary user -> blocks login, refresh, and personal endpoints
    const suspUser = await request(app)
      .post(`/api/platform/users/${staff.user._id}/suspend`)
      .set('Cookie', sa.cookieStr)
      .set('x-csrf-token', sa.csrf)
      .send({ reason: 'Account security hold' });
    expect(suspUser.status).toBe(200);

    const meBlocked = await request(app).get('/api/account/profile').set('Cookie', staff.cookieStr);
    expect(meBlocked.status).toBe(401);

    const loginBlocked = await request(app).post('/api/auth/login').send({
      email: 'staffu.p19@inventiq.test',
      password: 'StrongPassword!19',
    });
    expect(loginBlocked.status).toBe(403);

    // Reactivate user
    const reactUser = await request(app)
      .post(`/api/platform/users/${staff.user._id}/reactivate`)
      .set('Cookie', sa.cookieStr)
      .set('x-csrf-token', sa.csrf)
      .send({ reason: 'Verified identity' });
    expect(reactUser.status).toBe(200);

    const loginOk = await request(app).post('/api/auth/login').send({
      email: 'staffu.p19@inventiq.test',
      password: 'StrongPassword!19',
    });
    expect(loginOk.status).toBe(200);
  });

  it('11. enforces registration controls and maintenance mode across API without blocking Super Admin or personal endpoints', async () => {
    const sa = await createMfaVerifiedSuperAdmin();
    const adminA = await createVerifiedUser({ fullName: 'Admin M', email: 'adminm.p19@inventiq.test', accountType: 'company_admin' });
    await createCompanyWorkspace(adminA, 'Maint Corp');

    // Disable company registration only
    const set1 = await request(app)
      .put('/api/platform/settings')
      .set('Cookie', sa.cookieStr)
      .set('x-csrf-token', sa.csrf)
      .send({ allowCompanyRegistration: false, allowStaffRegistration: true });
    expect(set1.status).toBe(200);

    const statusRes = await request(app).get('/api/auth/registration-status');
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.data.allowCompanyRegistration).toBe(false);
    expect(statusRes.body.data.allowStaffRegistration).toBe(true);

    const regCoBlocked = await request(app).post('/api/auth/register/company-admin').send({
      fullName: 'New Co',
      email: 'newco.p19@inventiq.test',
      phone: '9876500020',
      password: 'StrongPassword!19',
      confirmPassword: 'StrongPassword!19',
      termsAccepted: true,
    });
    expect(regCoBlocked.status).toBe(403);

    // Enable maintenance mode with custom message
    const set2 = await request(app)
      .put('/api/platform/settings')
      .set('Cookie', sa.cookieStr)
      .set('x-csrf-token', sa.csrf)
      .send({
        maintenanceMode: true,
        maintenanceMessage: 'Scheduled database upgrade in progress.',
      });
    expect(set2.status).toBe(200);

    // Company business API returns 503 MAINTENANCE_MODE
    const prodBlocked = await request(app).get('/api/products').set('Cookie', adminA.cookieStr);
    expect(prodBlocked.status).toBe(503);
    expect(prodBlocked.body.code).toBe('MAINTENANCE_MODE');
    expect(prodBlocked.body.message).toBe('Scheduled database upgrade in progress.');

    // Personal account endpoint and Super Admin platform settings remain accessible
    const personalOk = await request(app).get('/api/account/profile').set('Cookie', adminA.cookieStr);
    expect(personalOk.status).toBe(200);

    const saOk = await request(app).get('/api/platform/settings').set('Cookie', sa.cookieStr);
    expect(saOk.status).toBe(200);
  });

  it('12. publishes sanitized platform announcements and prevents Company Admin from accessing platform announcements', async () => {
    const sa = await createMfaVerifiedSuperAdmin();
    const adminA = await createVerifiedUser({ fullName: 'Admin P', email: 'adminp.p19@inventiq.test', accountType: 'company_admin' });

    const blocked = await request(app)
      .post('/api/platform/announcements')
      .set('Cookie', adminA.cookieStr)
      .set('x-csrf-token', adminA.csrf)
      .send({ title: 'Fake Notice', message: 'Should not succeed' });
    expect(blocked.status).toBe(403);

    const pub = await request(app)
      .post('/api/platform/announcements')
      .set('Cookie', sa.cookieStr)
      .set('x-csrf-token', sa.csrf)
      .send({
        title: 'Scheduled Maintenance Window',
        message: 'InventIQ will perform routine indexing at 02:00 IST.',
        priority: 'high',
      });
    expect(pub.status).toBe(201);

    const auditCount = await PlatformAuditLog.countDocuments({ action: 'PLATFORM_ANNOUNCEMENT_PUBLISHED' });
    expect(auditCount).toBe(1);
  });

  it('13. enforces transactional write-fencing when purchase creation races with company suspension', async () => {
    const sa = await createMfaVerifiedSuperAdmin();
    const adminA = await createVerifiedUser({ fullName: 'Admin 13', email: 'admin13.p19@inventiq.test', accountType: 'company_admin' });
    const companyA = await createCompanyWorkspace(adminA, 'Purchase Fence Corp');
    const cat = await Category.create({ companyId: companyA.id, categoryName: 'Accessories', createdBy: adminA.user._id });
    const sup = await Supplier.create({
      companyId: companyA.id,
      supplierName: 'Test Supplier',
      email: 'supplier13@inventiq.test',
      phone: '9876500098',
      address: '456 Supply Lane, Ahmedabad',
      createdBy: adminA.user._id,
    });
    const prod = await Product.create({
      companyId: companyA.id,
      productName: 'Charger',
      sku: 'SKU-P19-13',
      category: cat._id,
      supplier: sup._id,
      unit: 'pcs',
      purchasePrice: 500,
      sellingPrice: 900,
      stockQuantity: 5,
      createdBy: adminA.user._id,
    });
    const adminMembership = await Membership.findOne({ companyId: companyA.id, userId: adminA.user._id }).lean();

    const [suspRes, purchRes] = await Promise.allSettled([
      suspendCompany({ companyId: companyA.id, reason: 'Purchase race test', actor: sa.user }),
      createPurchaseTransaction({
        companyId: companyA.id,
        actor: adminA.user,
        actorContext: { membershipId: adminMembership._id, requiredPermissions: ['purchases:create'] },
        payload: {
          supplier: sup._id,
          items: [{ product: prod._id, quantity: 3, purchasePrice: 500, unitCost: 500 }],
          paymentMethod: 'cash',
          amountPaid: 1500,
        },
      }),
    ]);

    expect(suspRes.status).toBe('fulfilled');
    if (purchRes.status === 'rejected') {
      expect(purchRes.reason.code || purchRes.reason.message).toMatch(/COMPANY_SUSPENDED|suspended|Supplier/i);
    }
    const updatedCompany = await Company.findById(companyA.id).lean();
    expect(updatedCompany.status).toBe('suspended');
  });

  it('14. enforces transactional write-fencing when membership approval races with company suspension', async () => {
    const sa = await createMfaVerifiedSuperAdmin();
    const adminA = await createVerifiedUser({ fullName: 'Admin 14', email: 'admin14.p19@inventiq.test', accountType: 'company_admin' });
    const companyA = await createCompanyWorkspace(adminA, 'Approval Fence Corp');
    const staff = await createVerifiedUser({ fullName: 'Staff 14', email: 'staff14.p19@inventiq.test', accountType: 'staff' });

    const genRes = await request(app)
      .post('/api/company/connection-id/generate')
      .set('Cookie', adminA.cookieStr)
      .set('x-csrf-token', adminA.csrf)
      .send({});
    const reqRes = await request(app)
      .post('/api/connections/requests')
      .set('Cookie', staff.cookieStr)
      .set('x-csrf-token', staff.csrf)
      .send({ connectionCode: genRes.body.data.connectionCode });

    const [suspRes, appRes] = await Promise.allSettled([
      suspendCompany({ companyId: companyA.id, reason: 'Approval race test', actor: sa.user }),
      approveCompanyConnectionRequest({
        companyId: companyA.id,
        requestId: reqRes.body.data.request.id,
        adminUser: adminA.user,
      }),
    ]);

    expect(suspRes.status).toBe('fulfilled');
    if (appRes.status === 'rejected') {
      expect(appRes.reason.code || appRes.reason.message).toMatch(/COMPANY_SUSPENDED|EXPIRED|suspended/i);
    }
    const updatedCompany = await Company.findById(companyA.id).lean();
    expect(updatedCompany.status).toBe('suspended');
  });

  it('15. blocks Staff from accessing business APIs during company suspension while preserving Staff personal settings', async () => {
    const sa = await createMfaVerifiedSuperAdmin();
    const adminA = await createVerifiedUser({ fullName: 'Admin 15', email: 'admin15.p19@inventiq.test', accountType: 'company_admin' });
    const companyA = await createCompanyWorkspace(adminA, 'Staff Access Corp');
    const staff = await createVerifiedUser({ fullName: 'Staff 15', email: 'staff15.p19@inventiq.test', accountType: 'staff' });

    const genRes = await request(app)
      .post('/api/company/connection-id/generate')
      .set('Cookie', adminA.cookieStr)
      .set('x-csrf-token', adminA.csrf)
      .send({});
    const reqRes = await request(app)
      .post('/api/connections/requests')
      .set('Cookie', staff.cookieStr)
      .set('x-csrf-token', staff.csrf)
      .send({ connectionCode: genRes.body.data.connectionCode });
    await request(app)
      .post(`/api/company/connection-requests/${reqRes.body.data.request.id}/approve`)
      .set('Cookie', adminA.cookieStr)
      .set('x-csrf-token', adminA.csrf)
      .send({});

    await request(app)
      .post(`/api/platform/companies/${companyA.id}/suspend`)
      .set('Cookie', sa.cookieStr)
      .set('x-csrf-token', sa.csrf)
      .send({ reason: 'Operational hold' });

    const staffProd = await request(app).get('/api/products').set('Cookie', staff.cookieStr);
    expect(staffProd.status).toBe(403);
    expect(staffProd.body.code).toBe('COMPANY_SUSPENDED');

    const staffSettings = await request(app)
      .patch('/api/account/settings')
      .set('Cookie', staff.cookieStr)
      .set('x-csrf-token', staff.csrf)
      .send({ theme: 'dark' });
    expect(staffSettings.status).toBe(200);
  });

  it('16. prevents Company Admin from generating or rotating Connection ID while company is suspended', async () => {
    const sa = await createMfaVerifiedSuperAdmin();
    const adminA = await createVerifiedUser({ fullName: 'Admin 16', email: 'admin16.p19@inventiq.test', accountType: 'company_admin' });
    const companyA = await createCompanyWorkspace(adminA, 'Invite Block Corp');

    await request(app)
      .post(`/api/platform/companies/${companyA.id}/suspend`)
      .set('Cookie', sa.cookieStr)
      .set('x-csrf-token', sa.csrf)
      .send({ reason: 'Administrative restriction' });

    const gen = await request(app)
      .post('/api/company/connection-id/generate')
      .set('Cookie', adminA.cookieStr)
      .set('x-csrf-token', adminA.csrf)
      .send({});
    expect(gen.status).toBe(403);
    expect(gen.body.code).toBe('COMPANY_SUSPENDED');
  });

  it('17. preserves revoked sessions across company suspension and reactivation', async () => {
    const sa = await createMfaVerifiedSuperAdmin();
    const adminA = await createVerifiedUser({ fullName: 'Admin 17', email: 'admin17.p19@inventiq.test', accountType: 'company_admin' });
    const companyA = await createCompanyWorkspace(adminA, 'Session Preserve Corp');

    await request(app)
      .post('/api/auth/logout')
      .set('Cookie', adminA.cookieStr)
      .set('x-csrf-token', adminA.csrf);

    await request(app)
      .post(`/api/platform/companies/${companyA.id}/suspend`)
      .set('Cookie', sa.cookieStr)
      .set('x-csrf-token', sa.csrf)
      .send({ reason: 'Pause' });
    await request(app)
      .post(`/api/platform/companies/${companyA.id}/reactivate`)
      .set('Cookie', sa.cookieStr)
      .set('x-csrf-token', sa.csrf)
      .send({ reason: 'Restore' });

    const refreshRevoked = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', adminA.cookieStr)
      .set('x-csrf-token', adminA.csrf);
    expect(refreshRevoked.status).toBe(401);
  });

  it('18. protects company data and does not auto-transfer ownership when company owner account is restricted', async () => {
    const sa = await createMfaVerifiedSuperAdmin();
    const adminA = await createVerifiedUser({ fullName: 'Admin 18', email: 'admin18.p19@inventiq.test', accountType: 'company_admin' });
    const companyA = await createCompanyWorkspace(adminA, 'Owner Hold Corp');
    await Category.create({ companyId: companyA.id, categoryName: 'Preserved Category', createdBy: adminA.user._id });

    const suspOwner = await request(app)
      .post(`/api/platform/users/${adminA.user._id}/suspend`)
      .set('Cookie', sa.cookieStr)
      .set('x-csrf-token', sa.csrf)
      .send({ reason: 'Owner security review' });
    expect(suspOwner.status).toBe(200);

    const compAfter = await Company.findById(companyA.id).lean();
    expect(String(compAfter.ownerUserId)).toBe(String(adminA.user._id));
    expect(await Category.countDocuments({ companyId: companyA.id })).toBe(1);
  });

  it('19. blocks Staff registration when allowStaffRegistration is false while keeping existing login working', async () => {
    const sa = await createMfaVerifiedSuperAdmin();
    const existingStaff = await createVerifiedUser({ fullName: 'Existing Staff', email: 'exist19@inventiq.test', accountType: 'staff' });

    await request(app)
      .put('/api/platform/settings')
      .set('Cookie', sa.cookieStr)
      .set('x-csrf-token', sa.csrf)
      .send({ allowStaffRegistration: false });

    const regBlocked = await request(app).post('/api/auth/register/staff').send({
      fullName: 'New Staff',
      email: 'newstaff19@inventiq.test',
      phone: '9876500021',
      password: 'StrongPassword!19',
      confirmPassword: 'StrongPassword!19',
      termsAccepted: true,
    });
    expect(regBlocked.status).toBe(403);

    const loginExisting = await request(app).post('/api/auth/login').send({
      email: 'exist19@inventiq.test',
      password: 'StrongPassword!19',
    });
    expect(loginExisting.status).toBe(200);
  });

  it('20. prevents PlatformSetting from disabling mandatory email verification or Super Admin MFA', async () => {
    const sa = await createMfaVerifiedSuperAdmin();

    const r1 = await request(app)
      .put('/api/platform/settings')
      .set('Cookie', sa.cookieStr)
      .set('x-csrf-token', sa.csrf)
      .send({ requireSuperAdminMfa: false });
    expect(r1.status).toBe(400);

    const r2 = await request(app)
      .put('/api/platform/settings')
      .set('Cookie', sa.cookieStr)
      .set('x-csrf-token', sa.csrf)
      .send({ requireEmailVerification: false });
    expect(r2.status).toBe(400);
  });

  it('21. blocks Company Admin from modifying platformRole via profile endpoint (mass-assignment protection)', async () => {
    const adminA = await createVerifiedUser({ fullName: 'Admin 21', email: 'admin21.p19@inventiq.test', accountType: 'company_admin' });
    const res = await request(app)
      .patch('/api/account/profile')
      .set('Cookie', adminA.cookieStr)
      .set('x-csrf-token', adminA.csrf)
      .send({ fullName: 'Admin Updated', platformRole: 'super_admin' });
    expect([200, 400]).toContain(res.status);
    const dbUser = await User.findById(adminA.user._id).lean();
    expect(dbUser.platformRole).toBe('user');
  });

  it('22. prevents public Super Admin registration and ensures singleton Super Admin index', async () => {
    await createMfaVerifiedSuperAdmin('owner.singleton@inventiq.test');
    await expect(
      User.create({
        fullName: 'Rogue Owner',
        email: 'rogue@inventiq.test',
        phone: '9876543211',
        passwordHash: 'hashed',
        platformRole: 'super_admin',
        accountType: 'super_admin',
      })
    ).rejects.toThrow();
  });

  it('23. blocks Company Admin from suspending or reactivating users via platform endpoints (403)', async () => {
    const adminA = await createVerifiedUser({ fullName: 'Admin 23', email: 'admin23.p19@inventiq.test', accountType: 'company_admin' });
    const staff = await createVerifiedUser({ fullName: 'Staff 23', email: 'staff23.p19@inventiq.test', accountType: 'staff' });

    const r1 = await request(app)
      .post(`/api/platform/users/${staff.user._id}/suspend`)
      .set('Cookie', adminA.cookieStr)
      .set('x-csrf-token', adminA.csrf)
      .send({ reason: 'Unauthorized' });
    expect(r1.status).toBe(403);
  });

  it('24. prevents archived company from being suspended or reactivated (409)', async () => {
    const sa = await createMfaVerifiedSuperAdmin();
    const adminA = await createVerifiedUser({ fullName: 'Admin 24', email: 'admin24.p19@inventiq.test', accountType: 'company_admin' });
    const companyA = await createCompanyWorkspace(adminA, 'Archive Guard Corp');
    await Company.updateOne({ _id: companyA.id }, { $set: { status: 'archived', archivedAt: new Date() } });

    const sRes = await request(app)
      .post(`/api/platform/companies/${companyA.id}/suspend`)
      .set('Cookie', sa.cookieStr)
      .set('x-csrf-token', sa.csrf)
      .send({ reason: 'Should fail' });
    expect(sRes.status).toBe(409);

    const rRes = await request(app)
      .post(`/api/platform/companies/${companyA.id}/reactivate`)
      .set('Cookie', sa.cookieStr)
      .set('x-csrf-token', sa.csrf)
      .send({ reason: 'Should fail' });
    expect(rRes.status).toBe(409);
  });

  it('25. clears activeCompanyId on live sessions when a company is suspended', async () => {
    const sa = await createMfaVerifiedSuperAdmin();
    const adminA = await createVerifiedUser({ fullName: 'Admin 25', email: 'admin25.p19@inventiq.test', accountType: 'company_admin' });
    const companyA = await createCompanyWorkspace(adminA, 'Session Clear Corp');
    await Session.updateMany({ user: adminA.user._id }, { $set: { activeCompanyId: companyA.id } });

    await request(app)
      .post(`/api/platform/companies/${companyA.id}/suspend`)
      .set('Cookie', sa.cookieStr)
      .set('x-csrf-token', sa.csrf)
      .send({ reason: 'Clear active session company' });

    const sessions = await Session.find({ user: adminA.user._id }).lean();
    expect(sessions.every((s) => s.activeCompanyId === null)).toBe(true);
  });

  it('26. enforces notification deduplication under concurrent notification creation', async () => {
    const adminA = await createVerifiedUser({ fullName: 'Admin 26', email: 'admin26.p19@inventiq.test', accountType: 'company_admin' });
    const { createPersonalNotification } = require('../src/services/notificationService');

    await Promise.all([
      createPersonalNotification({
        recipientUserId: adminA.user._id,
        title: 'Concurrent Notice',
        message: 'Deduplicated under concurrency',
        dedupKey: 'p19:concurrent:dedup',
      }),
      createPersonalNotification({
        recipientUserId: adminA.user._id,
        title: 'Concurrent Notice',
        message: 'Deduplicated under concurrency',
        dedupKey: 'p19:concurrent:dedup',
      }),
    ]);

    const count = await Notification.countDocuments({ recipientUserId: adminA.user._id, dedupKey: 'p19:concurrent:dedup' });
    expect(count).toBe(1);
  });

  it('27. rejects invalid ObjectId on platform company suspend/reactivate and user suspend/reactivate (400)', async () => {
    const sa = await createMfaVerifiedSuperAdmin();
    const r1 = await request(app)
      .post('/api/platform/companies/not-an-id/suspend')
      .set('Cookie', sa.cookieStr)
      .set('x-csrf-token', sa.csrf)
      .send({ reason: 'Invalid id test' });
    expect(r1.status).toBe(400);

    const r2 = await request(app)
      .post('/api/platform/users/not-an-id/suspend')
      .set('Cookie', sa.cookieStr)
      .set('x-csrf-token', sa.csrf)
      .send({ reason: 'Invalid id test' });
    expect(r2.status).toBe(400);
  });

  it('28. keeps health endpoint operational during maintenance mode', async () => {
    const sa = await createMfaVerifiedSuperAdmin();
    await request(app)
      .put('/api/platform/settings')
      .set('Cookie', sa.cookieStr)
      .set('x-csrf-token', sa.csrf)
      .send({ maintenanceMode: true });

    const health = await request(app).get('/api/health');
    expect(health.status).toBe(200);
  });

  it('29. records audit events and notifications on company reactivation', async () => {
    const sa = await createMfaVerifiedSuperAdmin();
    const adminA = await createVerifiedUser({ fullName: 'Admin 29', email: 'admin29.p19@inventiq.test', accountType: 'company_admin' });
    const companyA = await createCompanyWorkspace(adminA, 'Reactivate Audit Corp');

    await request(app)
      .post(`/api/platform/companies/${companyA.id}/suspend`)
      .set('Cookie', sa.cookieStr)
      .set('x-csrf-token', sa.csrf)
      .send({ reason: 'Planned review' });

    const rRes = await request(app)
      .post(`/api/platform/companies/${companyA.id}/reactivate`)
      .set('Cookie', sa.cookieStr)
      .set('x-csrf-token', sa.csrf)
      .send({ reason: 'Review passed' });
    expect(rRes.status).toBe(200);
    expect(rRes.body.data.company.status).toBe('active');
    expect(rRes.body.data.company.reactivationReason).toBe('Review passed');

    const reactAudit = await PlatformAuditLog.countDocuments({ companyId: companyA.id, action: 'COMPANY_REACTIVATED' });
    expect(reactAudit).toBe(1);
    const restoredNotif = await Notification.countDocuments({ recipientUserId: adminA.user._id, title: 'Company Workspace Restored' });
    expect(restoredNotif).toBe(1);
  });

  it('30. prevents Staff from approving pending requests if company becomes suspended', async () => {
    const sa = await createMfaVerifiedSuperAdmin();
    const adminA = await createVerifiedUser({ fullName: 'Admin 30', email: 'admin30.p19@inventiq.test', accountType: 'company_admin' });
    const companyA = await createCompanyWorkspace(adminA, 'Pending Req Block Corp');
    const staff = await createVerifiedUser({ fullName: 'Staff 30', email: 'staff30.p19@inventiq.test', accountType: 'staff' });

    const genRes = await request(app)
      .post('/api/company/connection-id/generate')
      .set('Cookie', adminA.cookieStr)
      .set('x-csrf-token', adminA.csrf)
      .send({});
    const reqRes = await request(app)
      .post('/api/connections/requests')
      .set('Cookie', staff.cookieStr)
      .set('x-csrf-token', staff.csrf)
      .send({ connectionCode: genRes.body.data.connectionCode });

    await request(app)
      .post(`/api/platform/companies/${companyA.id}/suspend`)
      .set('Cookie', sa.cookieStr)
      .set('x-csrf-token', sa.csrf)
      .send({ reason: 'Freeze onboarding' });

    const approveBlocked = await request(app)
      .post(`/api/company/connection-requests/${reqRes.body.data.request.id}/approve`)
      .set('Cookie', adminA.cookieStr)
      .set('x-csrf-token', adminA.csrf)
      .send({});
    expect(approveBlocked.status).toBe(403);
    expect(approveBlocked.body.code).toBe('COMPANY_SUSPENDED');
  });
});
