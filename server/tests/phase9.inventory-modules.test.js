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
const InventoryLog = require('../src/models/InventoryLog');

let app;
let adminUser;
let adminToken;
let staffToken;
let catA;
let catB;
let supA;

describe('InventIQ Phase 9: Products, Categories & Suppliers APIs', () => {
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
      InventoryLog.deleteMany({}),
    ]);

    adminUser = await User.create({
      fullName: 'P9 Admin',
      email: 'p9admin@inventiq.local',
      password: 'AdminPassword123!',
      phone: '+91 98000 00001',
      role: 'admin',
      isActive: true,
    });

    await User.create({
      fullName: 'P9 Staff',
      email: 'p9staff@inventiq.local',
      password: 'StaffPassword123!',
      phone: '+91 98000 00002',
      role: 'staff',
      isActive: true,
      createdBy: adminUser._id,
    });

    const { resolveLegacyCompanyId } = require('../src/utils/legacyTenantBridge');
    const testCompanyId = await resolveLegacyCompanyId({ allowAutoTestCompany: true });

    catA = await Category.create({ companyId: testCompanyId, categoryName: 'Chargers', isActive: true });
    catB = await Category.create({ companyId: testCompanyId, categoryName: 'Earbuds', isActive: true });
    supA = await Supplier.create({
      companyId: testCompanyId,
      supplierName: 'Surat Tech Distributors',
      contactPerson: 'Rajesh',
      phone: '+91 98250 11223',
      email: 'rajesh@surattech.in',
      address: 'Ring Road, Surat',
      isActive: true,
    });

    const aRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'p9admin@inventiq.local', password: 'AdminPassword123!' });
    adminToken = aRes.body.data.token;

    const sRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'p9staff@inventiq.local', password: 'StaffPassword123!' });
    staffToken = sRes.body.data.token;
  });

  it('supports combined search + archived status, range filters, complete summary, and Staff field exclusion', async () => {
    await Product.create([
      {
        companyId: catA.companyId,
        productName: 'Samsung 25W Charger',
        sku: 'SAM-25W',
        barcode: '8901234567890',
        category: catA._id,
        supplier: supA._id,
        purchasePrice: 500,
        sellingPrice: 999,
        stockQuantity: 10,
        minimumStock: 3,
        unit: 'pcs',
        status: 'active',
        isActive: true,
      },
      {
        companyId: catB.companyId,
        productName: 'Boat Airdopes Legacy',
        sku: 'BOAT-LEG',
        category: catB._id,
        supplier: supA._id,
        purchasePrice: 700,
        sellingPrice: 1499,
        stockQuantity: 0,
        minimumStock: 2,
        unit: 'box',
        status: 'archived',
        isActive: false,
      },
    ]);

    const archivedSearch = await request(app)
      .get('/api/products?status=archived&search=Legacy')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(archivedSearch.status).toBe(200);
    expect(archivedSearch.body.data.products).toHaveLength(1);
    expect(archivedSearch.body.data.products[0].sku).toBe('BOAT-LEG');
    expect(archivedSearch.body.data.summary).toEqual({
      activeCount: 1,
      inStockCount: 1,
      lowStockCount: 0,
      outOfStockCount: 0,
      archivedCount: 1,
      inventoryCostValue: 5000,
    });

    const barcodeRes = await request(app)
      .get('/api/products?search=8901234567890&minPrice=900&maxPrice=1100&unit=pcs')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(barcodeRes.status).toBe(200);
    expect(barcodeRes.body.data.products).toHaveLength(1);
    expect(barcodeRes.body.data.products[0].purchasePrice).toBeUndefined();
    expect(barcodeRes.body.data.summary.inventoryCostValue).toBeUndefined();
  });

  it('handles archive with stock guard, restore, bulk partial failures, and Staff blocking', async () => {
    const p1 = await Product.create({
      companyId: catA.companyId,
      productName: 'In-Stock Cable',
      sku: 'CBL-01',
      category: catA._id,
      supplier: supA._id,
      purchasePrice: 100,
      sellingPrice: 250,
      stockQuantity: 5,
      minimumStock: 2,
    });
    const p2 = await Product.create({
      companyId: catA.companyId,
      productName: 'Zero-Stock Adapter',
      sku: 'ADP-00',
      category: catA._id,
      supplier: supA._id,
      purchasePrice: 200,
      sellingPrice: 400,
      stockQuantity: 0,
      minimumStock: 2,
    });

    // Archive p1 without force fails 409
    const failArch = await request(app)
      .patch(`/api/products/${p1._id}/archive`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ forceArchiveWithStock: false });
    expect(failArch.status).toBe(409);

    // Bulk archive without force: p2 succeeds, p1 fails partially
    const bulkRes = await request(app)
      .post('/api/products/bulk')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        action: 'archive',
        productIds: [p1._id.toString(), p2._id.toString()],
        forceArchiveWithStock: false,
      });
    expect(bulkRes.status).toBe(200);
    expect(bulkRes.body.data.succeededCount).toBe(1);
    expect(bulkRes.body.data.failedCount).toBe(1);

    // Restore p2
    const restRes = await request(app)
      .patch(`/api/products/${p2._id}/restore`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(restRes.status).toBe(200);
    expect(restRes.body.data.product.status).toBe('active');

    // Staff cannot call bulk endpoint
    const staffBulk = await request(app)
      .post('/api/products/bulk')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ action: 'archive', productIds: [p2._id.toString()] });
    expect(staffBulk.status).toBe(403);
  });

  it('prevents CSV formula injection and hides purchasePrice from Staff CSV exports', async () => {
    await Product.create({
      companyId: catA.companyId,
      productName: '=CMD("calc")',
      sku: 'CSV-01',
      category: catA._id,
      supplier: supA._id,
      purchasePrice: 123,
      sellingPrice: 456,
      stockQuantity: 4,
    });

    const staffCsv = await request(app)
      .get('/api/products/export')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(staffCsv.status).toBe(200);
    expect(staffCsv.headers['content-type']).toContain('text/csv');
    expect(staffCsv.text).toContain("'=CMD");
    expect(staffCsv.text).not.toContain('Purchase Price');
    expect(staffCsv.text).not.toContain('123.00');

    const adminCsv = await request(app)
      .get('/api/products/export')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminCsv.status).toBe(200);
    expect(adminCsv.text).toContain('Purchase Price (INR)');
    expect(adminCsv.text).toContain('123.00');
  });

  it('returns category health/pagination and supplier lifetime totals across >10 purchases', async () => {
    const prod = await Product.create({
      companyId: catA.companyId,
      productName: 'Anker Cable',
      sku: 'ANK-01',
      category: catA._id,
      supplier: supA._id,
      purchasePrice: 300,
      sellingPrice: 600,
      stockQuantity: 2,
      minimumStock: 5,
    });

    // Category detail with health & pagination
    const catDetail = await request(app)
      .get(`/api/categories/${catA._id}?page=1&limit=5`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(catDetail.status).toBe(200);
    expect(catDetail.body.data.category.health.lowStockCount).toBe(1);
    expect(catDetail.body.data.category.health.inventoryCostValue).toBe(600);
    expect(catDetail.body.data.products).toHaveLength(1);

    // Block category delete when assigned
    const catDel = await request(app)
      .delete(`/api/categories/${catA._id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(catDel.status).toBe(400);

    // Create 12 purchases for supA
    const purchases = Array.from({ length: 12 }).map((_, i) => ({
      companyId: catA.companyId,
      invoiceNumber: `PUR-P9-${i + 1}`,
      supplier: supA._id,
      purchasedBy: adminUser._id,
      items: [{ product: prod._id, quantity: 1, purchasePrice: 300, subtotal: 300 }],
      totalAmount: 300,
      paymentStatus: 'paid',
      purchaseDate: new Date(Date.now() - i * 86400000),
    }));
    await Purchase.insertMany(purchases);

    const supDetail = await request(app)
      .get(`/api/suppliers/${supA._id}?purchasePage=2&purchaseLimit=8`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(supDetail.status).toBe(200);
    expect(supDetail.body.data.supplier.totalPurchasesCount).toBe(12);
    expect(supDetail.body.data.supplier.totalPurchasesAmount).toBe(3600);
    expect(supDetail.body.data.supplier.purchasesHistory).toHaveLength(4);
    expect(supDetail.body.data.supplier.purchasesPagination.pages).toBe(2);

    // Staff blocked from suppliers
    const staffSup = await request(app)
      .get('/api/suppliers')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(staffSup.status).toBe(403);
  });
});
