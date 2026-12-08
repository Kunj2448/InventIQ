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
const Sale = require('../src/models/Sale');
const Purchase = require('../src/models/Purchase');
const InventoryLog = require('../src/models/InventoryLog');
const Notification = require('../src/models/Notification');
const Setting = require('../src/models/Setting');

let app;
let adminUser;
let staffUser;
let adminToken;
let staffToken;
let category;
let supplier;

describe('InventIQ Phase 4: API Optimization, Validation, RBAC Visibility & Explain', () => {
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
      Sale.deleteMany({}),
      Purchase.deleteMany({}),
      InventoryLog.deleteMany({}),
      Notification.deleteMany({}),
      Setting.deleteMany({}),
    ]);

    const { resolveLegacyCompanyId } = require('../src/utils/legacyTenantBridge');
    const testCompanyId = await resolveLegacyCompanyId({ allowAutoTestCompany: true });

    await Setting.create({ companyId: testCompanyId, businessName: 'Phase 4 Store', timeZone: 'Asia/Kolkata' });

    adminUser = await User.create({
      fullName: 'P4 Admin',
      email: 'p4admin@inventiq.local',
      password: 'AdminPassword123!',
      phone: '+1 555-000-2001',
      role: 'admin',
      isActive: true,
    });

    staffUser = await User.create({
      fullName: 'P4 Staff',
      email: 'p4staff@inventiq.local',
      password: 'StaffPassword123!',
      phone: '+1 555-000-2002',
      role: 'staff',
      isActive: true,
      createdBy: adminUser._id,
    });

    category = await Category.create({ companyId: testCompanyId, categoryName: 'Audio', isActive: true });
    supplier = await Supplier.create({
      companyId: testCompanyId,
      supplierName: 'SoundWave Ltd',
      contactPerson: 'Alice',
      email: 'alice@soundwave.com',
      phone: '+1 555-333-4444',
      address: '99 Audio Blvd',
      isActive: true,
    });

    const aRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'p4admin@inventiq.local', password: 'AdminPassword123!' });
    adminToken = aRes.body.data.token;

    const sRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'p4staff@inventiq.local', password: 'StaffPassword123!' });
    staffToken = sRes.body.data.token;
  });

  it('validates payloads, ObjectIds, creates opening-stock ledger, and hides purchasePrice from Staff', async () => {
    const badId = await request(app)
      .get('/api/products/not-an-object-id')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(badId.status).toBe(400);
    expect(badId.body.errorCode).toBe('INVALID_OBJECT_ID');

    const badPayload = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ productName: 'X', purchasePrice: -10 });
    expect(badPayload.status).toBe(400);
    expect(badPayload.body.errorCode).toBe('VALIDATION_ERROR');

    const createProd = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        productName: 'TWS Earbuds Pro',
        sku: 'SKU-TWS-01',
        category: category._id.toString(),
        supplier: supplier._id.toString(),
        purchasePrice: 900,
        sellingPrice: 1999,
        stockQuantity: 15,
        minimumStock: 5,
      });
    expect(createProd.status).toBe(201);
    const prodId = createProd.body.data.product._id;

    // Opening stock ledger entry created
    const ledgerRes = await request(app)
      .get(`/api/inventory/ledger?product=${prodId}&type=opening_stock`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(ledgerRes.status).toBe(200);
    expect(ledgerRes.body.data.logs).toHaveLength(1);
    expect(ledgerRes.body.data.logs[0].newStock).toBe(15);

    // Staff cannot see purchasePrice
    const staffList = await request(app)
      .get('/api/products?status=in_stock')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(staffList.status).toBe(200);
    expect(staffList.body.data.products[0].purchasePrice).toBeUndefined();
    expect(staffList.body.data.products[0].sellingPrice).toBe(1999);

    const adminList = await request(app)
      .get('/api/products')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminList.body.data.products[0].purchasePrice).toBe(900);
  });

  it('preserves historical cost snapshots during sale corrections', async () => {
    const prod = await Product.create({
      companyId: category.companyId,
      productName: 'Power Bank 10K',
      sku: 'SKU-PB-10K',
      category: category._id,
      supplier: supplier._id,
      purchasePrice: 500,
      sellingPrice: 1000,
      stockQuantity: 20,
    });

    const saleRes = await request(app)
      .post('/api/sales')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ items: [{ product: prod._id.toString(), quantity: 2 }] });
    expect(saleRes.status).toBe(201);
    const saleId = saleRes.body.data.sale._id;

    // Product cost increases later
    await Product.updateOne({ _id: prod._id }, { $set: { purchasePrice: 850 } });

    // Admin updates sale quantity from 2 -> 3
    const updateRes = await request(app)
      .put(`/api/sales/${saleId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ items: [{ product: prod._id.toString(), quantity: 3, sellingPrice: 1000 }] });
    expect(updateRes.status).toBe(200);
    // Original historical costPrice (500) must be preserved, not overwritten with 850
    expect(updateRes.body.data.sale.items[0].costPrice).toBe(500);
    expect(updateRes.body.data.sale.totalCogs).toBe(1500);
  });

  it('computes accurate lifetime metrics (>10 records) for Suppliers & Staff and serves options without GET seeding', async () => {
    // Empty categories should NOT auto-seed on GET
    await Category.deleteMany({});
    const emptyCats = await request(app)
      .get('/api/categories')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(emptyCats.status).toBe(200);
    expect(emptyCats.body.data.categories).toHaveLength(0);

    const cat = await Category.create({ companyId: supplier.companyId, categoryName: 'Cables', isActive: true });
    const prod = await Product.create({
      companyId: supplier.companyId,
      productName: 'Type-C Cable',
      sku: 'SKU-CABLE-1',
      category: cat._id,
      supplier: supplier._id,
      purchasePrice: 100,
      sellingPrice: 250,
      stockQuantity: 100,
    });

    // Create 12 purchases & 12 sales (>10)
    const poDocs = Array.from({ length: 12 }, (_, i) => ({
      companyId: supplier.companyId,
      invoiceNumber: `PO-LIFE-${i}`,
      supplier: supplier._id,
      purchasedBy: adminUser._id,
      items: [{ product: prod._id, quantity: 1, purchasePrice: 100, subtotal: 100 }],
      totalAmount: 100,
      status: 'completed',
    }));
    await Purchase.insertMany(poDocs);

    const saleDocs = Array.from({ length: 12 }, (_, i) => ({
      companyId: supplier.companyId,
      invoiceNumber: `INV-LIFE-${i}`,
      soldBy: staffUser._id,
      items: [{ product: prod._id, quantity: 1, sellingPrice: 250, costPrice: 100, subtotal: 250 }],
      totalAmount: 250,
      status: 'completed',
    }));
    await Sale.insertMany(saleDocs);

    const supDetail = await request(app)
      .get(`/api/suppliers/${supplier._id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(supDetail.status).toBe(200);
    expect(supDetail.body.data.supplier.totalPurchasesCount).toBe(12);
    expect(supDetail.body.data.supplier.totalPurchasesAmount).toBe(1200);

    const staffDetail = await request(app)
      .get(`/api/staff/${staffUser._id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(staffDetail.status).toBe(200);
    expect(staffDetail.body.data.user.totalSalesCount).toBe(12);
    expect(staffDetail.body.data.user.totalRevenueGenerated).toBe(3000);

    const catOpts = await request(app)
      .get('/api/categories/options')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(catOpts.status).toBe(200);
    expect(catOpts.body.data.categories[0]).toHaveProperty('categoryName');
  });

  it('enforces Dashboard role visibility, Notification scoping, Settings validation, and explain() index usage', async () => {
    const prod = await Product.create({
      companyId: category.companyId,
      productName: 'Screen Guard',
      sku: 'SKU-SG-01',
      category: category._id,
      supplier: supplier._id,
      purchasePrice: 40,
      sellingPrice: 199,
      stockQuantity: 10,
      minimumStock: 3,
    });

    // Dashboard: Staff gets operational only; Admin gets financial + business
    const staffDash = await request(app)
      .get('/api/dashboard/summary')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(staffDash.status).toBe(200);
    expect(staffDash.body.data.operational).toBeDefined();
    expect(staffDash.body.data.financial).toBeUndefined();

    const adminDash = await request(app)
      .get('/api/dashboard/summary')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminDash.status).toBe(200);
    expect(adminDash.body.data.financial).toBeDefined();
    expect(adminDash.body.data.business).toBeDefined();

    // Notifications: Staff cannot read or mark Admin-module notification
    const adminNotif = await Notification.create({
      companyId: category.companyId,
      scope: 'company',
      title: 'Security Policy Changed',
      message: 'Admin updated settings',
      module: 'settings',
    });
    const staffNotifs = await request(app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(staffNotifs.status).toBe(200);
    expect(staffNotifs.body.data.notifications).toHaveLength(0);

    const markForbidden = await request(app)
      .put(`/api/notifications/${adminNotif._id}/read`)
      .set('Authorization', `Bearer ${staffToken}`);
    expect(markForbidden.status).toBe(403);

    // Settings validation
    const badSetting = await request(app)
      .put('/api/settings/security-policies')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ minPasswordLength: 2 });
    expect(badSetting.status).toBe(400);

    // Explain executionStats check on indexed lookup
    const explainRes = await Product.find({ sku: 'SKU-SG-01' }).explain('executionStats');
    const stats = Array.isArray(explainRes) ? explainRes[0]?.executionStats : explainRes?.executionStats;
    expect(stats).toBeDefined();
    expect(stats.totalDocsExamined).toBeLessThanOrEqual(1);
    expect(stats.nReturned).toBe(1);
  });
});
