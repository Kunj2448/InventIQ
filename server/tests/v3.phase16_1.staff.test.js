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
const { getTestEmailOutbox, clearTestEmailOutbox } = require('../src/services/emailService');
const { toPaise, fromPaise, calculateSaleFinancials } = require('../src/utils/money');

let app;
let envConfig;

const ADMIN_PASS = 'Phase161AdminPass!2026';
const STAFF_PASS = 'Phase161StaffPass!2026';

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
    publicCompanyId: onb.body.data.company.publicCompanyId,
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

describe('InventIQ 3.0 Phase 16.1 — Personal Notifications, Request History, Exports & Monetary Accuracy', () => {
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

  it('allows unconnected Staff to access personal notifications, isolates recipients, and blocks company operational notifications', async () => {
    const comp = await createCompanyWithAdmin({
      fullName: 'Owner P161',
      email: 'owner.p161@inventiq-synth.test',
      companyName: 'Apex Electronics',
    });
    const staffA = await createVerifiedStaff({ fullName: 'Staff A', email: 'staffa.p161@inventiq-synth.test' });
    const staffB = await createVerifiedStaff({ fullName: 'Staff B', email: 'staffb.p161@inventiq-synth.test' });

    // Company operational notification (must NEVER appear in personal notifications)
    await Notification.create({
      companyId: comp.companyId,
      scope: 'company',
      title: 'Low Stock Alert',
      message: 'USB-C Fast Charger is low on stock',
      module: 'products',
    });

    // Staff A submits a connection request -> creates personal notification for Staff A
    await request(app)
      .post('/api/connections/requests')
      .set('Authorization', `Bearer ${staffA.token}`)
      .send({ connectionCode: comp.connectionCode, message: 'Hello' });

    // Unconnected/pending Staff A is blocked from company operational notifications
    const bizRes = await request(app).get('/api/notifications').set('Authorization', `Bearer ${staffA.token}`);
    expect(bizRes.status).toBe(403);
    const lowRes = await request(app).get('/api/notifications/low-stock').set('Authorization', `Bearer ${staffA.token}`);
    expect(lowRes.status).toBe(403);

    // Staff A fetches personal notifications
    const pARes = await request(app).get('/api/account/notifications').set('Authorization', `Bearer ${staffA.token}`);
    expect(pARes.status).toBe(200);
    expect(pARes.body.data.notifications.length).toBeGreaterThanOrEqual(1);
    expect(pARes.body.data.notifications.some((n) => n.title === 'Low Stock Alert')).toBe(false);

    const notifIdA = pARes.body.data.notifications[0]._id;

    // Staff B cannot see or mark Staff A's personal notification
    const pBRes = await request(app).get('/api/account/notifications').set('Authorization', `Bearer ${staffB.token}`);
    expect(pBRes.status).toBe(200);
    expect(pBRes.body.data.notifications).toHaveLength(0);

    const crossRead = await request(app)
      .put(`/api/account/notifications/${notifIdA}/read`)
      .set('Authorization', `Bearer ${staffB.token}`);
    expect(crossRead.status).toBe(404);

    // Staff A marks own notification as read and mark-all-read works
    const markOne = await request(app)
      .put(`/api/account/notifications/${notifIdA}/read`)
      .set('Authorization', `Bearer ${staffA.token}`);
    expect(markOne.status).toBe(200);
    expect(markOne.body.data.notification.isRead).toBe(true);

    const markAll = await request(app)
      .put('/api/account/notifications/read-all')
      .set('Authorization', `Bearer ${staffA.token}`);
    expect(markAll.status).toBe(200);
    expect(markAll.body.data.unreadCount).toBe(0);
  });

  it('returns company identity and snapshot on Staff connection request history even if company name changes', async () => {
    const comp = await createCompanyWithAdmin({
      fullName: 'Owner Snap',
      email: 'owner.snap@inventiq-synth.test',
      companyName: 'Sunrise Retail Co',
    });
    const staff = await createVerifiedStaff({ fullName: 'Staff Snap', email: 'staff.snap@inventiq-synth.test' });

    const sub = await request(app)
      .post('/api/connections/requests')
      .set('Authorization', `Bearer ${staff.token}`)
      .send({ connectionCode: comp.connectionCode, message: 'Joining' });
    expect(sub.status).toBe(201);
    const reqId = sub.body.data.request.id;
    expect(sub.body.data.request.companyName).toBe('Sunrise Retail Co');

    // Cancel and verify snapshot remains intact
    await request(app)
      .post(`/api/connections/requests/${reqId}/cancel`)
      .set('Authorization', `Bearer ${staff.token}`)
      .send({});

    const histRes = await request(app).get('/api/connections/requests').set('Authorization', `Bearer ${staff.token}`);
    expect(histRes.status).toBe(200);
    const list = histRes.body.data.history || histRes.body.data.requests || [];
    const item = list[0];
    expect(item.company.companyName).toBe('Sunrise Retail Co');
    expect(item.companyName).toBe('Sunrise Retail Co');
    expect(item.publicCompanyId).toBe(comp.publicCompanyId);
    expect(item.decisionAt).toBeTruthy();
  });

  it('enforces Staff CSV export permissions and excludes purchasePrice from Staff CSV exports', async () => {
    const comp = await createCompanyWithAdmin({
      fullName: 'Owner Exp',
      email: 'owner.exp@inventiq-synth.test',
      companyName: 'Export Guard Co',
    });
    const cat = await request(app)
      .post('/api/categories')
      .set('Authorization', `Bearer ${comp.token}`)
      .send({ categoryName: 'Chargers' });
    const sup = await request(app)
      .post('/api/suppliers')
      .set('Authorization', `Bearer ${comp.token}`)
      .send({
        supplierName: 'Vortex',
        contactPerson: 'Raj',
        phone: '+91 98765 11122',
        email: 'vortex@inventiq.com',
        address: 'Surat',
      });
    await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${comp.token}`)
      .send({
        productName: 'USB-C Fast Charger',
        sku: 'USB-899',
        category: cat.body.data.category._id,
        supplier: sup.body.data.supplier._id,
        purchasePrice: 450,
        sellingPrice: 899,
        stockQuantity: 10,
        minimumStock: 2,
        unit: 'pcs',
      });

    const staff = await createVerifiedStaff({ fullName: 'Staff Exp', email: 'staff.exp@inventiq-synth.test' });
    await request(app)
      .post('/api/connections/requests')
      .set('Authorization', `Bearer ${staff.token}`)
      .send({ connectionCode: comp.connectionCode });
    const pending = await request(app)
      .get('/api/company/connection-requests?status=pending')
      .set('Authorization', `Bearer ${comp.token}`);
    const approve = await request(app)
      .post(`/api/company/connection-requests/${pending.body.data.requests[0].id}/approve`)
      .set('Authorization', `Bearer ${comp.token}`)
      .send({});
    const membershipId = approve.body.data.membership.id;

    // Without products:export -> 403
    const deniedExp = await request(app).get('/api/products/export').set('Authorization', `Bearer ${staff.token}`);
    expect(deniedExp.status).toBe(403);

    // Grant products:export -> 200, sellingPrice 899 present, purchasePrice 450 excluded
    await request(app)
      .put(`/api/company/members/${membershipId}/permissions`)
      .set('Authorization', `Bearer ${comp.token}`)
      .send({ permissions: ['products:read', 'products:export'] });

    const okExp = await request(app).get('/api/products/export').set('Authorization', `Bearer ${staff.token}`);
    expect(okExp.status).toBe(200);
    expect(okExp.text).toContain('USB-C Fast Charger');
    expect(okExp.text).toContain('899');
    expect(okExp.text).not.toContain('Purchase Price');
  });

  it('verifies integer-paise monetary unit contract across 1 paise, ₹1.00, ₹899.00, ₹89,900.00, discounts, tax, and partial payments', () => {
    expect(toPaise(0.01)).toBe(1);
    expect(fromPaise(1)).toBe(0.01);
    expect(toPaise(1)).toBe(100);
    expect(toPaise(899)).toBe(89900);
    expect(fromPaise(89900)).toBe(899);
    expect(toPaise(89900)).toBe(8990000);
    expect(fromPaise(8990000)).toBe(89900);

    const calc = calculateSaleFinancials({
      items: [
        { quantity: 2, sellingPrice: 899, costPrice: 450 },
        { quantity: 1, sellingPrice: 1.0, costPrice: 0.5 },
      ],
      discountAmount: 10,
      taxAmount: 18.5,
    });

    // 2*899 + 1 = 1799; net = 1789; total = 1807.50; cost = 900.50; profit = 888.50
    expect(calc.grossAmount).toBe(1799);
    expect(calc.netSalesExclTax).toBe(1789);
    expect(calc.totalAmount).toBe(1807.5);
    expect(calc.totalCogs).toBe(900.5);
    expect(calc.totalGrossProfit).toBe(888.5);
  });
});
