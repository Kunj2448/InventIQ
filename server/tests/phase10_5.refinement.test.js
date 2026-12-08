import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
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
const Category = require('../src/models/Category');
const Supplier = require('../src/models/Supplier');
const Product = require('../src/models/Product');
const Purchase = require('../src/models/Purchase');
const Notification = require('../src/models/Notification');

let app;
let adminUser;
let adminToken;
let staffToken;
let cat;
let sup;
let prod;

describe('InventIQ 2.0 Phase 10.5 Refinement & Financial Regression Tests', () => {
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
      User.deleteMany({}),
      Category.deleteMany({}),
      Supplier.deleteMany({}),
      Product.deleteMany({}),
      Purchase.deleteMany({}),
      Notification.deleteMany({}),
    ]);

    adminUser = await User.create({
      fullName: 'Admin One',
      email: 'admin.refinement@inventiq.test',
      password: 'Password123!',
      phone: '9876543210',
      role: 'admin',
      isActive: true,
    });
    await User.create({
      fullName: 'Staff One',
      email: 'staff.refinement@inventiq.test',
      password: 'Password123!',
      phone: '9876543211',
      role: 'staff',
      isActive: true,
    });

    const adminLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin.refinement@inventiq.test', password: 'Password123!' });
    adminToken = adminLogin.body.data.token;

    const staffLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'staff.refinement@inventiq.test', password: 'Password123!' });
    staffToken = staffLogin.body.data.token;

    const { resolveLegacyCompanyId } = require('../src/utils/legacyTenantBridge');
    const testCompanyId = await resolveLegacyCompanyId({ allowAutoTestCompany: true });

    cat = await Category.create({ companyId: testCompanyId, categoryName: 'Accessories' });
    sup = await Supplier.create({
      companyId: testCompanyId,
      supplierName: 'Apex Vendor',
      phone: '9999999999',
      email: 'vendor@apex.test',
      address: '123 Industrial Estate, Ahmedabad',
    });
    prod = await Product.create({
      companyId: testCompanyId,
      productName: '=CMD|Calc!A0',
      sku: 'SKU-SAFE-1',
      category: cat._id,
      supplier: sup._id,
      purchasePrice: 100,
      sellingPrice: 150,
      stockQuantity: 2,
      minimumStock: 5,
      unit: 'pcs',
      status: 'active',
      isActive: true,
    });
  });

  it('tracks unverifiedPartialAmount separately from verifiedPaidAmount and verifiedOutstandingAmount', async () => {
    await Purchase.create([
      {
        companyId: cat.companyId,
        invoiceNumber: 'PO-PAID-1',
        supplier: sup._id,
        purchasedBy: adminUser._id,
        items: [{ product: prod._id, quantity: 1, purchasePrice: 100, subtotal: 100 }],
        totalAmount: 1000,
        paidAmount: 1000,
        paymentStatus: 'paid',
        status: 'completed',
      },
      {
        companyId: cat.companyId,
        invoiceNumber: 'PO-LEGACY-PARTIAL',
        supplier: sup._id,
        purchasedBy: adminUser._id,
        items: [{ product: prod._id, quantity: 1, purchasePrice: 100, subtotal: 100 }],
        totalAmount: 500,
        paymentStatus: 'partial',
        status: 'completed',
      },
    ]);

    const res = await request(app)
      .get('/api/purchases')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.summary.periodPurchasesAmount).toBe(1500);
    expect(res.body.data.summary.verifiedPaidAmount).toBe(1000);
    expect(res.body.data.summary.verifiedOutstandingAmount).toBe(0);
    expect(res.body.data.summary.unverifiedPaymentCount).toBe(1);
    expect(res.body.data.summary.unverifiedPartialAmount).toBe(500);
  });

  it('generates genuine XLSX export, sanitizes CSV formula injection, and blocks Staff exports', async () => {
    const staffRes = await request(app)
      .get('/api/reports/export?reportType=inventory&format=excel')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(staffRes.status).toBe(403);

    const xlsxRes = await request(app)
      .get('/api/reports/export?reportType=inventory&format=excel')
      .set('Authorization', `Bearer ${adminToken}`)
      .buffer(true)
      .parse((res, cb) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      });

    expect(xlsxRes.status).toBe(200);
    expect(xlsxRes.headers['content-type']).toContain(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    // ZIP/XLSX magic bytes PK\x03\x04
    expect(xlsxRes.body.slice(0, 2).toString('utf8')).toBe('PK');

    const csvRes = await request(app)
      .get('/api/reports/export?reportType=inventory&format=csv')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(csvRes.status).toBe(200);
    expect(csvRes.text).toContain("'=CMD|Calc!A0");
  });

  it('prevents demoting or deactivating the final active administrator', async () => {
    const toggleRes = await request(app)
      .put(`/api/staff/${adminUser._id}/toggle-status`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(toggleRes.status).toBe(400);

    const demoteRes = await request(app)
      .put(`/api/staff/${adminUser._id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ role: 'staff', isActive: false });
    expect(demoteRes.status).toBe(400);
  });

  it('auto-resolves unread low-stock notification when purchase restocks above minimumStock', async () => {
    await Notification.create({
      companyId: cat.companyId,
      scope: 'company',
      title: `Low Stock Alert: ${prod.productName}`,
      message: 'Low stock',
      type: 'warning',
      priority: 'medium',
      module: 'products',
      isRead: false,
    });

    const purRes = await request(app)
      .post('/api/purchases')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', 'refinement-restock-key-1')
      .send({
        supplier: sup._id.toString(),
        items: [{ product: prod._id.toString(), quantity: 10, purchasePrice: 100 }],
        paymentMethod: 'bank_transfer',
        paymentStatus: 'paid',
        paidAmount: 1000,
      });

    expect(purRes.status).toBe(201);

    const unreadCount = await Notification.countDocuments({ module: 'products', isRead: false });
    expect(unreadCount).toBe(0);
  });

  it('allows Idempotency-Key header in CORS preflight requests from allowed origins', async () => {
    const preflight = await request(app)
      .options('/api/sales')
      .set('Origin', 'https://app.inventiq.test')
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'content-type,authorization,idempotency-key');

    expect(preflight.status).toBe(204);
    expect(preflight.headers['access-control-allow-headers']?.toLowerCase()).toContain('idempotency-key');
  });
});
