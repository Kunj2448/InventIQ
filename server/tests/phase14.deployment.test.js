import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
const request = require('supertest');
const mongoose = require('mongoose');

process.env.NODE_ENV = 'test';
process.env.MONGODB_TEST_URI =
  process.env.MONGODB_TEST_URI || 'mongodb://127.0.0.1:27018/inventiq_test?replicaSet=rs0';
process.env.JWT_SECRET = 'test_only_jwt_secret_for_automated_suite_32chars';
process.env.CLIENT_URL = 'https://app.inventiq.test';

const { spawnSync } = require('child_process');
const path = require('path');
const { loadEnvConfig } = require('../src/config/env');
const { connectDB, disconnectDB } = require('../src/config/db');
const { createApp } = require('../src/app');
const { rotateAccountPassword, validateStrongPassword, validateCliArgs } = require('../src/scripts/rotatePasswords');

const User = require('../src/models/User');
const Session = require('../src/models/Session');
const Category = require('../src/models/Category');
const Supplier = require('../src/models/Supplier');
const Product = require('../src/models/Product');
const Sale = require('../src/models/Sale');
const Purchase = require('../src/models/Purchase');

let app;
let adminToken;
let adminUser;
let cat;
let sup;
let prod;

describe('InventIQ 2.0 Phase 14 Report Pagination, Static Hosting & Production Env Guards', () => {
  beforeAll(async () => {
    const envConfig = loadEnvConfig();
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
    await Promise.all([
      mongoose.connection.collection('companies').deleteMany({}),
      User.deleteMany({}),
      Category.deleteMany({}),
      Supplier.deleteMany({}),
      Product.deleteMany({}),
      Sale.deleteMany({}),
      Purchase.deleteMany({}),
    ]);

    adminUser = await User.create({
      fullName: 'P14 Admin',
      email: 'p14admin@inventiq.test',
      password: 'Password@123',
      phone: '9999970001',
      role: 'admin',
      isActive: true,
    });

    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'p14admin@inventiq.test', password: 'Password@123' });
    adminToken = loginRes.body.data.token;

    const { resolveLegacyCompanyId } = require('../src/utils/legacyTenantBridge');
    const testCompanyId = await resolveLegacyCompanyId({ allowAutoTestCompany: true });

    cat = await Category.create({ companyId: testCompanyId, categoryName: 'P14 Cat', isActive: true });
    sup = await Supplier.create({
      companyId: testCompanyId,
      supplierName: 'P14 Sup',
      phone: '9999970002',
      email: 'p14sup@inventiq.test',
      address: '14 Cloud Way',
      isActive: true,
    });
    prod = await Product.create({
      companyId: testCompanyId,
      productName: 'P14 Widget',
      sku: 'P14-WID-1',
      category: cat._id,
      supplier: sup._id,
      purchasePrice: 100,
      sellingPrice: 200,
      stockQuantity: 100,
      minimumStock: 5,
    });
  });

  it('paginates report endpoints while preserving complete filtered financial summaries', async () => {
    // Seed 5 sales (total 1000) and 4 purchases (total 400)
    const saleDocs = Array.from({ length: 5 }, (_, i) => ({
      companyId: prod.companyId,
      invoiceNumber: `INV-P14-${i + 1}`,
      soldBy: adminUser._id,
      items: [{ product: prod._id, productNameSnapshot: 'P14 Widget', skuSnapshot: 'P14-WID-1', unitSnapshot: 'pcs', quantity: 1, sellingPrice: 200, costPrice: 100, subtotal: 200, cogs: 100, grossProfit: 100, costStatus: 'verified' }],
      grossAmount: 200,
      totalAmount: 200,
      totalCogs: 100,
      totalGrossProfit: 100,
      paymentMethod: 'cash',
      paymentStatus: 'paid',
      paidAmount: 200,
      status: 'completed',
      saleDate: new Date(Date.now() - i * 60000),
    }));
    await Sale.insertMany(saleDocs);

    const purDocs = Array.from({ length: 4 }, (_, i) => ({
      companyId: prod.companyId,
      invoiceNumber: `PUR-P14-${i + 1}`,
      supplier: sup._id,
      purchasedBy: adminUser._id,
      items: [{ product: prod._id, productNameSnapshot: 'P14 Widget', skuSnapshot: 'P14-WID-1', unitSnapshot: 'pcs', quantity: 1, purchasePrice: 100, subtotal: 100 }],
      totalAmount: 100,
      paidAmount: 100,
      paymentStatus: 'paid',
      status: 'completed',
      purchaseDate: new Date(Date.now() - i * 60000),
    }));
    await Purchase.insertMany(purDocs);

    const salesRes = await request(app)
      .get('/api/reports/sales?page=2&limit=2')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(salesRes.status).toBe(200);
    expect(salesRes.body.data.report).toHaveLength(2);
    expect(salesRes.body.data.pagination).toEqual({
      page: 2,
      limit: 2,
      totalCount: 5,
      totalPages: 3,
    });
    // Summary must reflect all 5 filtered sales (1000), not just the 2 on page 2 (400)
    expect(salesRes.body.data.summary.totalSalesCount).toBe(5);
    expect(salesRes.body.data.summary.totalRevenue).toBe(1000);

    const purRes = await request(app)
      .get('/api/reports/purchases?page=1&limit=2')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(purRes.status).toBe(200);
    expect(purRes.body.data.report).toHaveLength(2);
    expect(purRes.body.data.pagination).toEqual({
      page: 1,
      limit: 2,
      totalCount: 4,
      totalPages: 2,
    });
    expect(purRes.body.data.summary.totalPurchasesCount).toBe(4);
    expect(purRes.body.data.summary.totalExpenditure).toBe(400);

    // Export exposes X-Export-Limit and X-Export-Truncated headers
    const expRes = await request(app)
      .get('/api/reports/export?reportType=sales&format=csv')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(expRes.status).toBe(200);
    expect(expRes.headers['x-export-limit']).toBe('5000');
    expect(expRes.headers['x-export-truncated']).toBe('false');
  });

  it('serves production SPA static assets, returns JSON 404 for unknown /api routes, and blocks dotfiles', async () => {
    const prodApp = createApp({
      nodeEnv: 'production',
      isProduction: true,
      isTest: false,
      port: 5000,
      mongoUri: 'mongodb+srv://cluster.example.mongodb.net/inventiq_prod',
      jwtSecret: 'prod_only_secret_at_least_32_characters_long',
      allowedOrigins: ['https://app.inventiq.test'],
      trustProxyHops: 1,
      allowDemoSeed: false,
    });

    // Deep link to React Router route serves index.html with no-store Cache-Control & HSTS
    const spaRes = await request(prodApp).get('/dashboard');
    expect(spaRes.status).toBe(200);
    expect(spaRes.headers['content-type']).toContain('text/html');
    expect(spaRes.headers['cache-control']).toContain('no-store');
    expect(spaRes.headers['strict-transport-security']).toContain('max-age=31536000');
    expect(spaRes.text).toContain('src="/theme-init.js"');

    // External theme-init script is served from 'self' to satisfy strict script-src 'self' CSP
    const themeScriptRes = await request(prodApp).get('/theme-init.js');
    expect(themeScriptRes.status).toBe(200);
    expect(themeScriptRes.headers['content-type']).toMatch(/javascript/);

    // Unknown /api route returns JSON 404 instead of SPA HTML
    const api404 = await request(prodApp).get('/api/does-not-exist');
    expect(api404.status).toBe(404);
    expect(api404.headers['content-type']).toContain('application/json');
    expect(api404.body.success).toBe(false);

    // Dotfile access does not expose .env
    const dotRes = await request(prodApp).get('/.env');
    expect([403, 404, 200]).toContain(dotRes.status);
    expect(dotRes.text).not.toContain('JWT_SECRET');
    expect(dotRes.text).not.toContain('MONGODB_URI');
  });

  it('rejects insecure or invalid production environment configurations', () => {
    const saved = { ...process.env };
    try {
      delete process.env.APP_ENV;
      process.env.NODE_ENV = 'production';
      process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/inventiq';
      process.env.JWT_SECRET = 'valid_strong_secret_at_least_32_chars_long';
      process.env.CLIENT_URL = 'https://inventiq.example.com';
      expect(() => loadEnvConfig()).toThrow(/localhost|127\.0\.0\.1/i);

      process.env.MONGODB_URI = 'mongodb+srv://user:pass@cluster.mongodb.net/inventiq';
      process.env.ALLOW_DEMO_SEED = 'true';
      expect(() => loadEnvConfig()).toThrow(/ALLOW_DEMO_SEED/i);

      process.env.ALLOW_DEMO_SEED = 'false';
      process.env.CLIENT_URL = '*';
      expect(() => loadEnvConfig()).toThrow(/Wildcard/i);
    } finally {
      process.env = saved;
    }
  });

  it('enforces strong password rotation, revokes existing sessions, and preserves references', async () => {
    const legacyStaff = await User.create({
      employeeId: 'EMP-2001',
      fullName: 'Rotation Test User',
      email: 'rotate.staff@inventiq.test',
      password: 'OldWeakPassword1!',
      phone: '+91 90000 00001',
      role: 'staff',
    });

    const sale = await Sale.create({
      companyId: prod.companyId,
      invoiceNumber: 'INV-ROT-001',
      customerName: 'Walk-in',
      soldBy: legacyStaff._id,
      items: [
        {
          product: prod._id,
          productNameSnapshot: prod.productName,
          skuSnapshot: prod.sku,
          unitSnapshot: 'pcs',
          quantity: 1,
          sellingPrice: 200,
          costPrice: 100,
          subtotal: 200,
          cogs: 100,
          grossProfit: 100,
          costStatus: 'verified',
        },
      ],
      grossAmount: 200,
      taxAmount: 0,
      totalAmount: 200,
      totalCogs: 100,
      totalGrossProfit: 100,
      paymentMethod: 'cash',
      paymentStatus: 'paid',
      paidAmount: 200,
      status: 'completed',
    });

    // Establish active session using old password
    const oldLogin = await request(app).post('/api/auth/login').send({
      email: 'rotate.staff@inventiq.test',
      password: 'OldWeakPassword1!',
    });
    expect(oldLogin.status).toBe(200);
    const oldCookies = oldLogin.headers['set-cookie'];

    // Weak / short / email-containing / >72-byte candidates rejected
    expect(validateStrongPassword('admin123', 'rotate.staff@inventiq.test')).toMatch(/weak|compromised/i);
    expect(validateStrongPassword('Short1!', 'rotate.staff@inventiq.test')).toMatch(/8 characters/i);
    expect(validateStrongPassword('RotatePass!123', 'rotate.staff@inventiq.test')).toMatch(/email prefix/i);
    expect(validateStrongPassword('A1!' + 'x'.repeat(72), 'user@inventiq.test')).toMatch(/72 UTF-8 bytes/i);

    const newSecret = 'V3ryStr0ng!ProdKey#2026';
    const rotated = await rotateAccountPassword({
      email: 'rotate.staff@inventiq.test',
      newPassword: newSecret,
    });

    expect(rotated.userId).toBe(String(legacyStaff._id));
    expect(rotated.employeeId).toBe('EMP-2001');
    expect(rotated.role).toBe('staff');
    expect(rotated.revokedSessions).toBeGreaterThanOrEqual(1);
    expect(rotated.verified).toBe(true);

    // Existing session cookies are revoked and rejected
    const activeSessions = await Session.countDocuments({ user: legacyStaff._id, revokedAt: null });
    expect(activeSessions).toBe(0);
    const staleMe = await request(app).get('/api/auth/me').set('Cookie', oldCookies);
    expect(staleMe.status).toBe(401);

    // Old password is rejected; new password logs in cleanly
    const failedOld = await request(app).post('/api/auth/login').send({
      email: 'rotate.staff@inventiq.test',
      password: 'OldWeakPassword1!',
    });
    expect(failedOld.status).toBe(401);

    const goodNew = await request(app).post('/api/auth/login').send({
      email: 'rotate.staff@inventiq.test',
      password: newSecret,
    });
    expect(goodNew.status).toBe(200);

    // Account ID, employeeId, role, and historical Sale reference remain preserved
    const reloadedUser = await User.findById(legacyStaff._id);
    expect(reloadedUser.employeeId).toBe('EMP-2001');
    expect(reloadedUser.role).toBe('staff');
    const reloadedSale = await Sale.findById(sale._id);
    expect(String(reloadedSale.soldBy)).toBe(String(legacyStaff._id));
  });

  it('issues Secure HttpOnly cookies behind Render TLS reverse proxy and serves route refreshes', async () => {
    const prodApp = createApp({
      nodeEnv: 'production',
      isProduction: true,
      isTest: false,
      port: 10000,
      mongoUri: 'mongodb+srv://cluster.example.mongodb.net/inventiq',
      jwtSecret: 'prod_only_secret_at_least_32_characters_long',
      allowedOrigins: ['https://inventiq.onrender.com'],
      trustProxyHops: 1,
      allowDemoSeed: false,
    });

    const savedEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      const loginRes = await request(prodApp)
        .post('/api/auth/login')
        .set('Origin', 'https://inventiq.onrender.com')
        .set('X-Forwarded-Proto', 'https')
        .send({ email: 'p14admin@inventiq.test', password: 'Password@123' });

      expect(loginRes.status).toBe(200);
      const setCookies = loginRes.headers['set-cookie'] || [];
      const accessCookie = setCookies.find((c) => c.startsWith('inventiq_access='));
      const refreshCookie = setCookies.find((c) => c.startsWith('inventiq_refresh='));
      const csrfCookie = setCookies.find((c) => c.startsWith('inventiq_csrf='));

      expect(accessCookie).toContain('HttpOnly');
      expect(accessCookie).toContain('Secure');
      expect(accessCookie).toContain('SameSite=Lax');
      expect(accessCookie).toContain('Path=/api');

      expect(refreshCookie).toContain('HttpOnly');
      expect(refreshCookie).toContain('Secure');
      expect(refreshCookie).toContain('SameSite=Strict');
      expect(refreshCookie).toContain('Path=/api/auth');

      expect(csrfCookie).not.toContain('HttpOnly');
      expect(csrfCookie).toContain('Secure');
      expect(csrfCookie).toContain('SameSite=Lax');
      expect(csrfCookie).toContain('Path=/');

      // Deep-link refresh on multiple React Router routes serves SPA HTML
      for (const route of ['/dashboard', '/products', '/pos', '/reports', '/settings']) {
        const res = await request(prodApp).get(route).set('X-Forwarded-Proto', 'https');
        expect(res.status).toBe(200);
        expect(res.headers['content-type']).toContain('text/html');
      }
    } finally {
      process.env.NODE_ENV = savedEnv;
    }
  });

  it('validates rotatePasswords CLI arguments without tripping on script path and rejects non-TTY or password flags', () => {
    expect(validateCliArgs([])).toEqual({ requestedEmail: null });
    expect(validateCliArgs(['--email', 'Admin@InventIQ.com'])).toEqual({ requestedEmail: 'admin@inventiq.com' });
    expect(validateCliArgs(['--email=staff@inventiq.com'])).toEqual({ requestedEmail: 'staff@inventiq.com' });

    expect(() => validateCliArgs(['--password', 'secret'])).toThrow(/never be passed as command-line arguments/i);
    expect(() => validateCliArgs(['--pwd=secret'])).toThrow(/never be passed as command-line arguments/i);
    expect(() => validateCliArgs(['BareSecret123!'])).toThrow(/Unexpected command-line argument/i);

    const scriptPath = path.resolve(__dirname, '../src/scripts/rotatePasswords.js');

    // Normal CLI invocation under non-TTY piped stdin reaches TTY guard (not argv[1] false positive)
    const normalNonTty = spawnSync(process.execPath, [scriptPath], {
      input: '',
      encoding: 'utf8',
      env: { ...process.env, MONGODB_URI: process.env.MONGODB_TEST_URI },
    });
    expect(normalNonTty.status).toBe(1);
    expect(normalNonTty.stderr).toMatch(/Interactive TTY terminal is required/i);
    expect(normalNonTty.stderr).not.toMatch(/command-line arguments/i);

    // Passing password flag still fails immediately with argument error
    const withPassFlag = spawnSync(process.execPath, [scriptPath, '--password', 'x'], {
      input: '',
      encoding: 'utf8',
      env: { ...process.env, MONGODB_URI: process.env.MONGODB_TEST_URI },
    });
    expect(withPassFlag.status).toBe(1);
    expect(withPassFlag.stderr).toMatch(/never be passed as command-line arguments/i);

    // Root package.json forwards --email directly without nested npm prefix dropping flags
    const rootPkg = require('../../package.json');
    expect(rootPkg.scripts['db:rotate-passwords']).toBe('node server/src/scripts/rotatePasswords.js');
  });
});
