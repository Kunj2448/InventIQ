import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
const request = require('supertest');
const mongoose = require('mongoose');

process.env.NODE_ENV = 'test';
process.env.MONGODB_TEST_URI =
  process.env.MONGODB_TEST_URI || 'mongodb://127.0.0.1:27018/inventiq_test?replicaSet=rs0';
process.env.JWT_SECRET = 'test_only_jwt_secret_for_automated_suite_32chars';
process.env.CLIENT_URL = 'https://app.inventiq.test';

const { loadEnvConfig } = require('../src/config/env');
const { connectDB, disconnectDB } = require('../src/config/db');
const { createApp } = require('../src/app');

const User = require('../src/models/User');
const Session = require('../src/models/Session');
const Category = require('../src/models/Category');
const Supplier = require('../src/models/Supplier');
const Product = require('../src/models/Product');
const Purchase = require('../src/models/Purchase');
const Sale = require('../src/models/Sale');
const Setting = require('../src/models/Setting');
const ActivityLog = require('../src/models/ActivityLog');

function extractCookieValue(setCookies = [], name) {
  for (const raw of setCookies) {
    if (raw.startsWith(`${name}=`)) {
      return raw.split(';')[0].slice(name.length + 1);
    }
  }
  return null;
}

let app;
let envConfig;

describe('InventIQ 2.0 Phase 12 Security, Session, CSRF, Concurrency & Date Boundary Suite', () => {
  beforeAll(async () => {
    envConfig = loadEnvConfig();
    await connectDB(envConfig.mongoUri);
    app = createApp(envConfig);
  });

  afterAll(async () => {
    if (mongoose.connection.readyState === 1) {
      await mongoose.connection.dropDatabase();
    }
    await disconnectDB();
  });

  beforeEach(async () => {
    vi.useRealTimers();
    await Promise.all([
      User.deleteMany({}),
      Session.deleteMany({}),
      Category.deleteMany({}),
      Supplier.deleteMany({}),
      Product.deleteMany({}),
      Purchase.deleteMany({}),
      Sale.deleteMany({}),
      Setting.deleteMany({}),
      ActivityLog.deleteMany({}),
    ]);

    const { resolveLegacyCompanyId } = require('../src/utils/legacyTenantBridge');
    const testCompanyId = await resolveLegacyCompanyId({ allowAutoTestCompany: true });

    await Setting.create({
      companyId: testCompanyId,
      businessName: 'InventIQ Security Store',
      minPasswordLength: 8,
      maxLoginAttempts: 3,
      sessionTimeoutMinutes: 60,
      timeZone: 'Asia/Kolkata',
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('establishes revocable HttpOnly cookie sessions, hashes refresh tokens, rotates on refresh, detects replay, and revokes on logout', async () => {
    const admin = await User.create({
      fullName: 'Sec Admin',
      email: 'secadmin@inventiq.test',
      password: 'Password@123',
      phone: '9999990001',
      role: 'admin',
      isActive: true,
    });

    const loginRes = await request(app)
      .post('/api/auth/login')
      .set('Origin', 'https://app.inventiq.test')
      .send({ email: 'secadmin@inventiq.test', password: 'Password@123' });

    expect(loginRes.status).toBe(200);
    const setCookies = loginRes.headers['set-cookie'] || [];
    const accessCookie = extractCookieValue(setCookies, 'inventiq_access');
    const refreshCookie = extractCookieValue(setCookies, 'inventiq_refresh');
    const csrfCookie = extractCookieValue(setCookies, 'inventiq_csrf');

    expect(accessCookie).toBeTruthy();
    expect(refreshCookie).toBeTruthy();
    expect(csrfCookie).toBeTruthy();
    expect(setCookies.find((c) => c.startsWith('inventiq_access='))).toContain('HttpOnly');
    expect(setCookies.find((c) => c.startsWith('inventiq_refresh='))).toContain('HttpOnly');

    // Session stored in DB must NOT contain raw refresh token
    const sessions = await Session.find({ user: admin._id });
    expect(sessions.length).toBe(1);
    expect(sessions[0].refreshTokenHash).not.toBe(refreshCookie);
    expect(sessions[0].refreshTokenHash).toHaveLength(64);

    // Access /api/auth/me via HttpOnly cookie
    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Cookie', [`inventiq_access=${accessCookie}`]);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.email).toBe('secadmin@inventiq.test');

    // Rotate refresh token
    const refreshRes = await request(app)
      .post('/api/auth/refresh')
      .set('Origin', 'https://app.inventiq.test')
      .set('Cookie', [`inventiq_refresh=${refreshCookie}`, `inventiq_csrf=${csrfCookie}`])
      .set('X-CSRF-Token', csrfCookie);
    expect(refreshRes.status).toBe(200);
    const rotatedRefresh = extractCookieValue(refreshRes.headers['set-cookie'], 'inventiq_refresh');
    const rotatedCsrf = extractCookieValue(refreshRes.headers['set-cookie'], 'inventiq_csrf');
    const rotatedAccess = extractCookieValue(refreshRes.headers['set-cookie'], 'inventiq_access');
    expect(rotatedRefresh).toBeTruthy();
    expect(rotatedRefresh).not.toBe(refreshCookie);

    // Logout revokes session and blocks old access cookie
    const logoutRes = await request(app)
      .post('/api/auth/logout')
      .set('Origin', 'https://app.inventiq.test')
      .set('Cookie', [
        `inventiq_access=${rotatedAccess}`,
        `inventiq_refresh=${rotatedRefresh}`,
        `inventiq_csrf=${rotatedCsrf}`,
      ])
      .set('X-CSRF-Token', rotatedCsrf);
    expect(logoutRes.status).toBe(200);

    const revokedCheck = await request(app)
      .get('/api/auth/me')
      .set('Cookie', [`inventiq_access=${rotatedAccess}`]);
    expect(revokedCheck.status).toBe(401);

    // Replay of revoked refresh token fails with 401
    const replayRes = await request(app)
      .post('/api/auth/refresh')
      .set('Origin', 'https://app.inventiq.test')
      .set('Cookie', [`inventiq_refresh=${rotatedRefresh}`, `inventiq_csrf=${rotatedCsrf}`])
      .set('X-CSRF-Token', rotatedCsrf);
    expect(replayRes.status).toBe(401);
  });

  it('enforces CSRF double-submit token and Origin validation on cookie-authenticated mutations', async () => {
    await User.create({
      fullName: 'CSRF Admin',
      email: 'csrfadmin@inventiq.test',
      password: 'Password@123',
      phone: '9999990002',
      role: 'admin',
      isActive: true,
    });

    const loginRes = await request(app)
      .post('/api/auth/login')
      .set('Origin', 'https://app.inventiq.test')
      .send({ email: 'csrfadmin@inventiq.test', password: 'Password@123' });

    const setCookies = loginRes.headers['set-cookie'] || [];
    const accessCookie = extractCookieValue(setCookies, 'inventiq_access');
    const csrfCookie = extractCookieValue(setCookies, 'inventiq_csrf');

    // Missing CSRF header -> 403
    const missingCsrf = await request(app)
      .post('/api/categories')
      .set('Origin', 'https://app.inventiq.test')
      .set('Cookie', [`inventiq_access=${accessCookie}`, `inventiq_csrf=${csrfCookie}`])
      .send({ categoryName: 'BlockedCat1' });
    expect(missingCsrf.status).toBe(403);

    // Mismatched CSRF header -> 403
    const badCsrf = await request(app)
      .post('/api/categories')
      .set('Origin', 'https://app.inventiq.test')
      .set('Cookie', [`inventiq_access=${accessCookie}`, `inventiq_csrf=${csrfCookie}`])
      .set('X-CSRF-Token', 'invalid_csrf_token')
      .send({ categoryName: 'BlockedCat2' });
    expect(badCsrf.status).toBe(403);

    // Untrusted Origin -> rejected (CORS/CSRF error)
    const badOrigin = await request(app)
      .post('/api/categories')
      .set('Origin', 'https://evil.attacker.test')
      .set('Cookie', [`inventiq_access=${accessCookie}`, `inventiq_csrf=${csrfCookie}`])
      .set('X-CSRF-Token', csrfCookie)
      .send({ categoryName: 'BlockedCat3' });
    expect([403, 500]).toContain(badOrigin.status);

    // Valid same-origin + CSRF token -> 201
    const okRes = await request(app)
      .post('/api/categories')
      .set('Origin', 'https://app.inventiq.test')
      .set('Cookie', [`inventiq_access=${accessCookie}`, `inventiq_csrf=${csrfCookie}`])
      .set('X-CSRF-Token', csrfCookie)
      .send({ categoryName: 'ValidCategory' });
    expect(okRes.status).toBe(201);
  });

  it('invalidates sessions on password change, deactivation, and enforces immediate role changes', async () => {
    const admin = await User.create({
      fullName: 'Root Admin',
      email: 'root@inventiq.test',
      password: 'Password@123',
      phone: '9999990003',
      role: 'admin',
      isActive: true,
    });
    const secondAdmin = await User.create({
      fullName: 'Second Admin',
      email: 'second@inventiq.test',
      password: 'Password@123',
      phone: '9999990004',
      role: 'admin',
      isActive: true,
    });

    const rootLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'root@inventiq.test', password: 'Password@123' });
    const rootToken = rootLogin.body.data.token;

    const secondLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'second@inventiq.test', password: 'Password@123' });
    const secondToken = secondLogin.body.data.token;

    // Demote secondAdmin -> staff: session revoked & admin endpoint immediately blocked
    const demoteRes = await request(app)
      .put(`/api/staff/${secondAdmin._id}`)
      .set('Authorization', `Bearer ${rootToken}`)
      .send({ role: 'staff' });
    expect(demoteRes.status).toBe(200);

    const afterDemote = await request(app)
      .get('/api/settings')
      .set('Authorization', `Bearer ${secondToken}`);
    expect(afterDemote.status).toBe(401);

    // Admin changes own password -> active session revoked
    const pwRes = await request(app)
      .put('/api/settings/change-password')
      .set('Authorization', `Bearer ${rootToken}`)
      .send({ currentPassword: 'Password@123', newPassword: 'NewPassword@456' });
    expect(pwRes.status).toBe(200);

    const afterPw = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${rootToken}`);
    expect(afterPw.status).toBe(401);
    expect(await Session.countDocuments({ user: admin._id, revokedAt: null })).toBe(0);
  });

  it('prevents removing the final active administrator under concurrent demotion/deactivation requests', async () => {
    const admin1 = await User.create({
      fullName: 'Admin One',
      email: 'a1@inventiq.test',
      password: 'Password@123',
      phone: '9999990005',
      role: 'admin',
      isActive: true,
    });
    const admin2 = await User.create({
      fullName: 'Admin Two',
      email: 'a2@inventiq.test',
      password: 'Password@123',
      phone: '9999990006',
      role: 'admin',
      isActive: true,
    });

    const l1 = await request(app).post('/api/auth/login').send({ email: 'a1@inventiq.test', password: 'Password@123' });
    const l2 = await request(app).post('/api/auth/login').send({ email: 'a2@inventiq.test', password: 'Password@123' });
    const t1 = l1.body.data.token;
    const t2 = l2.body.data.token;

    // Concurrent deactivation: admin1 tries to deactivate admin2 while admin2 tries to deactivate admin1
    const [r1, r2] = await Promise.all([
      request(app).put(`/api/staff/${admin2._id}/toggle-status`).set('Authorization', `Bearer ${t1}`),
      request(app).put(`/api/staff/${admin1._id}/toggle-status`).set('Authorization', `Bearer ${t2}`),
    ]);

    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([200, 400]);

    const remainingAdmins = await User.countDocuments({ role: 'admin', isActive: true });
    expect(remainingAdmins).toBe(1);
  });

  it('enforces security headers, prevents bcrypt >72-byte passwords, prevents account status enumeration, and logs security events', async () => {
    const lockedUser = await User.create({
      fullName: 'Locked User',
      email: 'locked@inventiq.test',
      password: 'Password@123',
      phone: '9999990007',
      role: 'staff',
      isActive: true,
      lockUntil: new Date(Date.now() + 15 * 60 * 1000),
    });

    // Wrong password on locked account must still return generic 401 (no status leak)
    const wrongPwOnLocked = await request(app)
      .post('/api/auth/login')
      .send({ email: 'locked@inventiq.test', password: 'WrongPassword!' });
    expect(wrongPwOnLocked.status).toBe(401);

    // Reject >72 byte password on staff creation
    const admin = await User.create({
      fullName: 'Header Admin',
      email: 'hadmin@inventiq.test',
      password: 'Password@123',
      phone: '9999990008',
      role: 'admin',
      isActive: true,
    });
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'hadmin@inventiq.test', password: 'Password@123' });
    const token = loginRes.body.data.token;

    const tooLongPw = await request(app)
      .post('/api/staff')
      .set('Authorization', `Bearer ${token}`)
      .send({
        fullName: 'Long PW',
        email: 'longpw@inventiq.test',
        password: 'A'.repeat(73),
        phone: '9999990009',
      });
    expect(tooLongPw.status).toBe(400);

    // Check HTTP security headers on /api/auth/me (non-prod: no HSTS, strict CSP, no-store Cache-Control)
    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(meRes.status).toBe(200);
    expect(meRes.headers['content-security-policy']).toContain("default-src 'self'");
    expect(meRes.headers['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(meRes.headers['x-content-type-options']).toBe('nosniff');
    expect(meRes.headers['permissions-policy']).toContain('camera=()');
    expect(meRes.headers['cache-control']).toContain('no-store');
    expect(meRes.headers['strict-transport-security']).toBeUndefined();

    // Security activity logs recorded without passwords/tokens
    const secLogs = await ActivityLog.find({ module: 'auth' }).lean();
    expect(secLogs.some((l) => l.action === 'LOGIN_SUCCESS')).toBe(true);
    expect(JSON.stringify(secLogs)).not.toContain('Password@123');
    expect(JSON.stringify(secLogs)).not.toContain(token);
  });

  it('prevents concurrent payment overpayment, blocks legacy partial payments, and prevents staff exporting archived products', async () => {
    const admin = await User.create({
      fullName: 'Pay Admin',
      email: 'padmin@inventiq.test',
      password: 'Password@123',
      phone: '9999990010',
      role: 'admin',
      isActive: true,
    });
    const staff = await User.create({
      fullName: 'Pay Staff',
      email: 'pstaff@inventiq.test',
      password: 'Password@123',
      phone: '9999990011',
      role: 'staff',
      isActive: true,
    });

    const aLogin = await request(app).post('/api/auth/login').send({ email: 'padmin@inventiq.test', password: 'Password@123' });
    const sLogin = await request(app).post('/api/auth/login').send({ email: 'pstaff@inventiq.test', password: 'Password@123' });
    const adminToken = aLogin.body.data.token;
    const staffToken = sLogin.body.data.token;

    const { resolveLegacyCompanyId } = require('../src/utils/legacyTenantBridge');
    const testCompanyId = await resolveLegacyCompanyId({ allowAutoTestCompany: true });

    const cat = await Category.create({ companyId: testCompanyId, categoryName: 'Parts' });
    const sup = await Supplier.create({
      companyId: testCompanyId,
      supplierName: 'PartsCo',
      phone: '9999990012',
      email: 'parts@co.test',
      address: '10 Industrial Rd',
    });
    const prod = await Product.create({
      companyId: testCompanyId,
      productName: 'Active Part',
      sku: 'ACT-12',
      category: cat._id,
      supplier: sup._id,
      purchasePrice: 100,
      sellingPrice: 200,
      stockQuantity: 20,
      minimumStock: 2,
    });
    const archivedProd = await Product.create({
      companyId: testCompanyId,
      productName: 'Secret Archived Part',
      sku: 'ARC-12',
      category: cat._id,
      supplier: sup._id,
      purchasePrice: 100,
      sellingPrice: 200,
      stockQuantity: 0,
      minimumStock: 2,
      isActive: false,
      status: 'archived',
    });

    // Staff cannot export archived product by explicit ids param
    const exportRes = await request(app)
      .get(`/api/products/export?ids=${archivedProd._id}`)
      .set('Authorization', `Bearer ${staffToken}`);
    expect(exportRes.status).toBe(200);
    expect(exportRes.text).not.toContain('Secret Archived Part');

    // Legacy partial purchase blocked on direct API call
    const legacyPur = await Purchase.create({
      companyId: testCompanyId,
      invoiceNumber: 'PUR-LEG-12',
      supplier: sup._id,
      purchasedBy: admin._id,
      items: [{ product: prod._id, productNameSnapshot: 'Active Part', skuSnapshot: 'ACT-12', unitSnapshot: 'pcs', quantity: 5, purchasePrice: 100, subtotal: 500 }],
      totalAmount: 500,
      paymentStatus: 'partial',
      status: 'completed',
    });
    const legacyPay = await request(app)
      .post(`/api/purchases/${legacyPur._id}/payments`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ amount: 100, paymentMethod: 'cash' });
    expect(legacyPay.status).toBe(409);

    // Concurrent sale payment overpayment protection
    const saleRes = await request(app)
      .post('/api/sales')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        items: [{ product: prod._id.toString(), quantity: 5 }],
        paymentMethod: 'upi',
        paymentStatus: 'pending',
      });
    const saleId = saleRes.body.data.sale._id;

    const [p1, p2] = await Promise.all([
      request(app)
        .post(`/api/sales/${saleId}/payments`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ amount: 700, paymentMethod: 'upi' }),
      request(app)
        .post(`/api/sales/${saleId}/payments`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ amount: 700, paymentMethod: 'upi' }),
    ]);

    expect([p1.status, p2.status].sort()).toEqual([200, 400]);
    const finalSale = await Sale.findById(saleId);
    expect(finalSale.paidAmount).toBe(700);
  });

  it('aligns Dashboard and Report totals across Asia/Kolkata midnight boundaries and keeps inventory valuation independent', async () => {
    // Freeze clock at 2026-12-05 17:30:00 IST (12:00:00Z)
    vi.setSystemTime(new Date('2026-12-05T12:00:00.000Z'));

    const admin = await User.create({
      fullName: 'Date Admin',
      email: 'dadmin@inventiq.test',
      password: 'Password@123',
      phone: '9999990020',
      role: 'admin',
      isActive: true,
    });
    const loginRes = await request(app).post('/api/auth/login').send({ email: 'dadmin@inventiq.test', password: 'Password@123' });
    const adminToken = loginRes.body.data.token;

    const { resolveLegacyCompanyId } = require('../src/utils/legacyTenantBridge');
    const testCompanyId = await resolveLegacyCompanyId({ allowAutoTestCompany: true });

    const cat = await Category.create({ companyId: testCompanyId, categoryName: 'Cables' });
    const sup = await Supplier.create({
      companyId: testCompanyId,
      supplierName: 'CableCo',
      phone: '9999990021',
      email: 'cable@co.test',
      address: '12 Main Rd',
    });
    const prod = await Product.create({
      companyId: testCompanyId,
      productName: 'HDMI 2.1',
      sku: 'HDMI-21',
      category: cat._id,
      supplier: sup._id,
      purchasePrice: 300,
      sellingPrice: 500,
      stockQuantity: 10,
      minimumStock: 2,
    });

    // Yesterday 23:59:59 IST = 2026-12-04T18:29:59.000Z
    await Sale.create({
      companyId: testCompanyId,
      invoiceNumber: 'INV-YEST-1',
      soldBy: admin._id,
      items: [{ product: prod._id, productNameSnapshot: 'HDMI 2.1', skuSnapshot: 'HDMI-21', unitSnapshot: 'pcs', quantity: 1, sellingPrice: 500, costPrice: 300, subtotal: 500, cogs: 300, grossProfit: 200, costStatus: 'verified' }],
      grossAmount: 500,
      totalAmount: 500,
      totalCogs: 300,
      totalGrossProfit: 200,
      paymentMethod: 'cash',
      paymentStatus: 'paid',
      paidAmount: 500,
      saleDate: new Date('2026-12-04T18:29:59.000Z'),
      status: 'completed',
    });

    // Today 00:00:00 IST = 2026-12-04T18:30:00.000Z
    await Sale.create({
      companyId: testCompanyId,
      invoiceNumber: 'INV-TODAY-1',
      soldBy: admin._id,
      items: [{ product: prod._id, productNameSnapshot: 'HDMI 2.1', skuSnapshot: 'HDMI-21', unitSnapshot: 'pcs', quantity: 2, sellingPrice: 500, costPrice: 300, subtotal: 1000, cogs: 600, grossProfit: 400, costStatus: 'verified' }],
      grossAmount: 1000,
      totalAmount: 1000,
      totalCogs: 600,
      totalGrossProfit: 400,
      paymentMethod: 'upi',
      paymentStatus: 'paid',
      paidAmount: 1000,
      saleDate: new Date('2026-12-04T18:30:00.000Z'),
      status: 'completed',
    });

    const [dashToday, repToday, dashYest, repYest, dash7d, rep7d] = await Promise.all([
      request(app).get('/api/dashboard/summary?datePreset=today').set('Authorization', `Bearer ${adminToken}`),
      request(app).get('/api/reports/sales?datePreset=today').set('Authorization', `Bearer ${adminToken}`),
      request(app).get('/api/dashboard/summary?datePreset=yesterday').set('Authorization', `Bearer ${adminToken}`),
      request(app).get('/api/reports/sales?datePreset=yesterday').set('Authorization', `Bearer ${adminToken}`),
      request(app).get('/api/dashboard/summary?datePreset=7days').set('Authorization', `Bearer ${adminToken}`),
      request(app).get('/api/reports/sales?datePreset=7days').set('Authorization', `Bearer ${adminToken}`),
    ]);

    expect(dashToday.body.data.financial.periodTotalPayable).toBe(1000);
    expect(repToday.body.data.summary.totalRevenue).toBe(1000);
    expect(dashYest.body.data.financial.periodTotalPayable).toBe(500);
    expect(repYest.body.data.summary.totalRevenue).toBe(500);
    expect(dash7d.body.data.financial.periodTotalPayable).toBe(1500);
    expect(rep7d.body.data.summary.totalRevenue).toBe(1500);

    // Inventory valuation (10 * 300 = 3000) is independent of date preset
    expect(dashToday.body.data.financial.inventoryCostValue).toBe(3000);
    expect(dashYest.body.data.financial.inventoryCostValue).toBe(3000);
    expect(dash7d.body.data.financial.inventoryCostValue).toBe(3000);
  });
});
