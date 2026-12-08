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

let app;
let adminUser;
let staffUser;
let adminToken;
let staffToken;
let cat;
let sup;
let prod;

describe('InventIQ Phase 10: POS, Sales & Purchase Management APIs', () => {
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
    ]);

    adminUser = await User.create({
      fullName: 'P10 Admin',
      email: 'p10admin@inventiq.local',
      password: 'AdminPassword123!',
      phone: '+91 98000 10001',
      role: 'admin',
      isActive: true,
    });

    staffUser = await User.create({
      fullName: 'P10 Staff',
      email: 'p10staff@inventiq.local',
      password: 'StaffPassword123!',
      phone: '+91 98000 10002',
      role: 'staff',
      isActive: true,
      createdBy: adminUser._id,
    });

    const { resolveLegacyCompanyId } = require('../src/utils/legacyTenantBridge');
    const testCompanyId = await resolveLegacyCompanyId({ allowAutoTestCompany: true });

    cat = await Category.create({ companyId: testCompanyId, categoryName: 'Power Banks', isActive: true });
    sup = await Supplier.create({
      companyId: testCompanyId,
      supplierName: 'Gujarat Wholesale',
      contactPerson: 'Ketan',
      phone: '+91 98240 22334',
      email: 'ketan@gujwholesale.in',
      address: 'CG Road, Ahmedabad',
      isActive: true,
    });

    prod = await Product.create({
      companyId: testCompanyId,
      productName: 'Mi 20000mAh Power Bank',
      sku: 'MI-PB-20K',
      barcode: '8901112223334',
      category: cat._id,
      supplier: sup._id,
      purchasePrice: 1200,
      sellingPrice: 2000,
      stockQuantity: 10,
      minimumStock: 2,
      unit: 'pcs',
      status: 'active',
      isActive: true,
    });

    const aRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'p10admin@inventiq.local', password: 'AdminPassword123!' });
    adminToken = aRes.body.data.token;

    const sRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'p10staff@inventiq.local', password: 'StaffPassword123!' });
    staffToken = sRes.body.data.token;
  });

  it('enforces server-authoritative Staff pricing, cash tendered validation, paymentHistory, and hides cost/profit from Staff', async () => {
    // Reject invalid partial payment >= total
    const badPartial = await request(app)
      .post('/api/sales')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        items: [{ product: prod._id.toString(), quantity: 1 }],
        paymentStatus: 'partial',
        paidAmount: 2000,
      });
    expect(badPartial.status).toBe(400);

    // Reject cashTendered < paidAmount
    const badCash = await request(app)
      .post('/api/sales')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        items: [{ product: prod._id.toString(), quantity: 1 }],
        paymentMethod: 'cash',
        paymentStatus: 'paid',
        paidAmount: 2000,
        cashTendered: 1500,
      });
    expect(badCash.status).toBe(400);

    // Valid Staff sale attempting sellingPrice override (must be ignored)
    const saleRes = await request(app)
      .post('/api/sales')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        items: [{ product: prod._id.toString(), quantity: 2, sellingPrice: 10 }],
        customerName: '=CMD("evil")',
        discountAmount: 200,
        taxAmount: 100,
        paymentMethod: 'cash',
        paymentStatus: 'partial',
        paidAmount: 1500,
        cashTendered: 2000,
      });
    expect(saleRes.status).toBe(201);
    const s = saleRes.body.data.sale;
    expect(s.grossAmount).toBe(4000);
    expect(s.totalAmount).toBe(3900);
    expect(s.paidAmount).toBe(1500);
    expect(s.changeDue).toBe(500);
    expect(s.items[0].unitSnapshot).toBe('pcs');
    expect(s.paymentHistory).toHaveLength(1);
    // Staff must NEVER receive cost or profit
    expect(s.totalCogs).toBeUndefined();
    expect(s.totalGrossProfit).toBeUndefined();
    expect(s.items[0].costPrice).toBeUndefined();
    expect(s.items[0].grossProfit).toBeUndefined();

    // Staff CSV export excludes Profit and escapes formula
    const csvRes = await request(app)
      .get('/api/sales/export')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(csvRes.status).toBe(200);
    expect(csvRes.text).toContain("'=CMD");
    expect(csvRes.text).not.toContain('Gross Profit');

    // Admin records subsequent payment atomically
    const payRes = await request(app)
      .post(`/api/sales/${s._id}/payments`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ amount: 2400, paymentMethod: 'upi', note: 'UPI balance' });
    expect(payRes.status).toBe(200);
    expect(payRes.body.data.sale.paymentStatus).toBe('paid');
    expect(payRes.body.data.sale.paidAmount).toBe(3900);
    expect(payRes.body.data.sale.paymentHistory).toHaveLength(2);
  });

  it('supports purchase discount/tax, payment tracking, archived product blocking, and stock-safe cancellation', async () => {
    const archivedProd = await Product.create({
      companyId: cat.companyId,
      productName: 'Archived Item',
      sku: 'ARC-01',
      category: cat._id,
      supplier: sup._id,
      purchasePrice: 100,
      sellingPrice: 200,
      stockQuantity: 0,
      status: 'archived',
      isActive: false,
    });

    const badPur = await request(app)
      .post('/api/purchases')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        supplier: sup._id.toString(),
        items: [{ product: archivedProd._id.toString(), quantity: 5, purchasePrice: 100 }],
      });
    expect(badPur.status).toBe(400);

    const purRes = await request(app)
      .post('/api/purchases')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        supplier: sup._id.toString(),
        supplierInvoiceNumber: 'SUP-9001',
        items: [{ product: prod._id.toString(), quantity: 5, purchasePrice: 1250 }],
        discountAmount: 250,
        taxAmount: 500,
        paymentMethod: 'bank_transfer',
        paymentStatus: 'partial',
        paidAmount: 3000,
      });
    expect(purRes.status).toBe(201);
    const pur = purRes.body.data.purchase;
    expect(pur.totalAmount).toBe(6500);
    expect(pur.paidAmount).toBe(3000);
    expect(pur.paymentHistory).toHaveLength(1);

    const listRes = await request(app)
      .get('/api/purchases')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.summary.periodPurchasesAmount).toBe(6500);
    expect(listRes.body.data.summary.verifiedPaidAmount).toBe(3000);
    expect(listRes.body.data.summary.verifiedOutstandingAmount).toBe(3500);

    // Record remaining supplier payment
    const payRes = await request(app)
      .post(`/api/purchases/${pur._id}/payments`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ amount: 3500, paymentMethod: 'upi' });
    expect(payRes.status).toBe(200);
    expect(payRes.body.data.purchase.paymentStatus).toBe('paid');
    expect(payRes.body.data.purchase.paidAmount).toBe(6500);

    // Cancel purchase reverses stock safely
    const cancelRes = await request(app)
      .post(`/api/purchases/${pur._id}/cancel`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Supplier returned shipment' });
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.data.purchase.status).toBe('cancelled');
    const refreshed = await Product.findById(prod._id).lean();
    expect(refreshed.stockQuantity).toBe(10);
  });
});

