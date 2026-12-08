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
const ActivityLog = require('../src/models/ActivityLog');
const Setting = require('../src/models/Setting');

let app;
let adminUser;
let staffUser;
let adminToken;
let staffToken;
let category;
let supplier;

describe('InventIQ Phase 5: Real Dashboard Analytics & Consistency', () => {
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
      ActivityLog.deleteMany({}),
      Setting.deleteMany({}),
    ]);

    const { resolveLegacyCompanyId } = require('../src/utils/legacyTenantBridge');
    const testCompanyId = await resolveLegacyCompanyId({ allowAutoTestCompany: true });

    await Setting.create({ companyId: testCompanyId, businessName: 'Phase 5 Store', timeZone: 'Asia/Kolkata', currency: 'INR' });

    adminUser = await User.create({
      fullName: 'P5 Admin',
      email: 'p5admin@inventiq.local',
      password: 'AdminPassword123!',
      phone: '+1 555-000-3001',
      role: 'admin',
      isActive: true,
    });

    staffUser = await User.create({
      fullName: 'P5 Staff',
      email: 'p5staff@inventiq.local',
      password: 'StaffPassword123!',
      phone: '+1 555-000-3002',
      role: 'staff',
      isActive: true,
      createdBy: adminUser._id,
    });

    category = await Category.create({ companyId: testCompanyId, categoryName: 'Adapters', isActive: true });
    supplier = await Supplier.create({
      companyId: testCompanyId,
      supplierName: 'VoltCorp',
      contactPerson: 'Sam',
      email: 'sam@voltcorp.com',
      phone: '+1 555-444-5555',
      address: '10 Volt St',
      isActive: true,
    });

    const aRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'p5admin@inventiq.local', password: 'AdminPassword123!' });
    adminToken = aRes.body.data.token;

    const sRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'p5staff@inventiq.local', password: 'StaffPassword123!' });
    staffToken = sRes.body.data.token;
  });

  it('returns genuine zero metrics on an empty database and rejects invalid date ranges', async () => {
    const emptyRes = await request(app)
      .get('/api/dashboard/summary?datePreset=7days')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(emptyRes.status).toBe(200);
    expect(emptyRes.body.data.operational.periodSalesRevenue).toBe(0);
    expect(emptyRes.body.data.operational.salesGrowthPct).toBeNull();
    expect(emptyRes.body.data.financial.periodGrossProfit).toBe(0);
    expect(emptyRes.body.data.business.activeSuppliers).toBe(1);

    const invalidPreset = await request(app)
      .get('/api/dashboard/summary?datePreset=invalid_preset')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(invalidPreset.status).toBe(400);

    const invalidCustom = await request(app)
      .get('/api/dashboard/summary?datePreset=custom&startDate=2026-12-10&endDate=2026-12-01')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(invalidCustom.status).toBe(400);
  });

  it('matches Report totals exactly, excludes cancelled transactions, and includes archived stock in valuation', async () => {
    const prodActive = await Product.create({
      companyId: category.companyId,
      productName: '20W Adapter',
      sku: 'SKU-20W',
      category: category._id,
      supplier: supplier._id,
      purchasePrice: 400,
      sellingPrice: 1000,
      stockQuantity: 10,
      minimumStock: 3,
      isActive: true,
      status: 'active',
    });

    await Product.create({
      companyId: category.companyId,
      productName: 'Archived Stock Item',
      sku: 'SKU-ARCH-STK',
      category: category._id,
      supplier: supplier._id,
      purchasePrice: 200,
      sellingPrice: 500,
      stockQuantity: 4,
      minimumStock: 2,
      isActive: false,
      status: 'archived',
    });

    // Completed sale by Staff (2 units @ 1000, cost 400 -> rev 2000, cogs 800, profit 1200)
    await request(app)
      .post('/api/sales')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ items: [{ product: prodActive._id.toString(), quantity: 2 }] });

    // Cancelled sale (must be excluded)
    const cancelledSale = await request(app)
      .post('/api/sales')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ items: [{ product: prodActive._id.toString(), quantity: 1 }] });
    await request(app)
      .post(`/api/sales/${cancelledSale.body.data.sale._id}/cancel`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Test exclude' });

    // Completed purchase (5 units @ 350 -> 1750)
    await request(app)
      .post('/api/purchases')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        supplier: supplier._id.toString(),
        items: [{ product: prodActive._id.toString(), quantity: 5, purchasePrice: 350 }],
      });

    const [dashRes, salesRep, profitRep, invRep] = await Promise.all([
      request(app)
        .get('/api/dashboard/summary?datePreset=today')
        .set('Authorization', `Bearer ${adminToken}`),
      request(app)
        .get('/api/reports/sales?datePreset=today')
        .set('Authorization', `Bearer ${adminToken}`),
      request(app)
        .get('/api/reports/profit?datePreset=today')
        .set('Authorization', `Bearer ${adminToken}`),
      request(app)
        .get('/api/reports/inventory')
        .set('Authorization', `Bearer ${adminToken}`),
    ]);

    const dash = dashRes.body.data;
    expect(dash.operational.periodSalesRevenue).toBe(salesRep.body.data.summary.totalRevenue);
    expect(dash.operational.periodSalesCount).toBe(salesRep.body.data.summary.totalSalesCount);
    expect(dash.financial.periodCogs).toBe(profitRep.body.data.summary.totalCostOfGoodsSold);
    expect(dash.financial.periodGrossProfit).toBe(profitRep.body.data.summary.grossProfit);
    expect(dash.financial.inventoryCostValue).toBe(invRep.body.data.summary.totalInventoryValue);
    // Inventory cost = (13 active * 400) + (4 archived * 200) = 5200 + 800 = 6000
    expect(dash.financial.inventoryCostValue).toBe(6000);
  });

  it('enforces strict Staff financial exclusion and handles missing historical cost transparently', async () => {
    const prod = await Product.create({
      companyId: category.companyId,
      productName: 'USB Hub',
      sku: 'SKU-HUB',
      category: category._id,
      supplier: supplier._id,
      purchasePrice: 300,
      sellingPrice: 700,
      stockQuantity: 10,
      minimumStock: 3,
    });

    await ActivityLog.create({
      companyId: category.companyId,
      user: adminUser._id,
      action: 'SETTINGS_UPDATED',
      module: 'settings',
      description: 'Admin changed security policy',
    });

    // Legacy sale with unavailable cost
    await Sale.create({
      companyId: category.companyId,
      invoiceNumber: 'INV-P5-LEGACY',
      soldBy: staffUser._id,
      items: [
        {
          product: prod._id,
          productNameSnapshot: 'USB Hub',
          skuSnapshot: 'SKU-HUB',
          quantity: 1,
          sellingPrice: 700,
          costPrice: null,
          costStatus: 'unavailable',
          subtotal: 700,
          cogs: null,
          grossProfit: null,
        },
      ],
      grossAmount: 700,
      totalAmount: 700,
      hasUnverifiedCost: true,
    });

    const staffDash = await request(app)
      .get('/api/dashboard/summary?datePreset=7days')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(staffDash.status).toBe(200);
    expect(staffDash.body.data.financial).toBeUndefined();
    expect(staffDash.body.data.business).toBeUndefined();
    expect(staffDash.body.data.recentPurchases).toBeUndefined();
    expect(staffDash.body.data.recentActivities).toHaveLength(0); // Admin settings log hidden

    const adminDash = await request(app)
      .get('/api/dashboard/summary?datePreset=7days')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminDash.status).toBe(200);
    expect(adminDash.body.data.financial.hasUnverifiedCost).toBe(true);
    expect(adminDash.body.data.financial.periodGrossProfit).toBeNull();
    expect(adminDash.body.data.financial.periodCogs).toBeNull();
    expect(adminDash.body.data.financial.unverifiedSalesCount).toBe(1);
  });

  it('calculates partial payment collected vs outstanding amounts accurately', async () => {
    const prod = await Product.create({
      companyId: category.companyId,
      productName: 'Smartwatch Band',
      sku: 'SKU-BAND-1',
      category: category._id,
      supplier: supplier._id,
      purchasePrice: 200,
      sellingPrice: 500,
      stockQuantity: 10,
    });

    const partialSale = await request(app)
      .post('/api/sales')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        items: [{ product: prod._id.toString(), quantity: 2 }], // totalAmount = 1000
        paymentStatus: 'partial',
        paidAmount: 400,
      });
    expect(partialSale.status).toBe(201);
    expect(partialSale.body.data.sale.paidAmount).toBe(400);

    const dashRes = await request(app)
      .get('/api/dashboard/summary?datePreset=today')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(dashRes.status).toBe(200);
    expect(dashRes.body.data.financial.periodTotalPayable).toBe(1000);
    expect(dashRes.body.data.financial.periodCollectedAmount).toBe(400);
    expect(dashRes.body.data.financial.periodOutstandingAmount).toBe(600);
    expect(dashRes.body.data.financial.paymentBreakdown).toEqual({
      paidCount: 0,
      partialCount: 1,
      pendingCount: 0,
      legacyWithoutPaidAmountCount: 0,
    });
    expect(dashRes.body.data.charts.categoryBreakdown[0].salesRevenue).toBe(1000);
    expect(dashRes.body.data.charts.categoryBreakdown[0].unitsSold).toBe(2);
    expect(dashRes.body.data.charts.salesPurchaseTrend[0]).toHaveProperty('netSalesExclTax');
    expect(dashRes.body.data.productPerformance.topByRevenue[0].unit).toBe('pcs');

    // Staff must not receive category salesRevenue or financial paymentBreakdown
    const staffRes = await request(app)
      .get('/api/dashboard/summary?datePreset=today')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(staffRes.status).toBe(200);
    expect(staffRes.body.data.financial).toBeUndefined();
    expect(staffRes.body.data.charts.categoryBreakdown[0].salesRevenue).toBeUndefined();

    // Updating paymentStatus to 'paid' synchronizes paidAmount to 1000
    const updRes = await request(app)
      .put(`/api/sales/${partialSale.body.data.sale._id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ paymentStatus: 'paid' });
    expect(updRes.status).toBe(200);
    expect(updRes.body.data.sale.paidAmount).toBe(1000);
  });

  it('returns total authorized unread notification count even when limit=8 is requested', async () => {
    const Notification = require('../src/models/Notification');
    await Notification.deleteMany({});
    const docs = Array.from({ length: 11 }).map((_, idx) => ({
      companyId: category.companyId,
      scope: 'company',
      title: `Alert ${idx + 1}`,
      message: `Low stock alert ${idx + 1}`,
      type: 'warning',
      targetRole: 'all',
      isRead: false,
    }));
    await Notification.insertMany(docs);

    const res = await request(app)
      .get('/api/notifications?limit=8')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.notifications).toHaveLength(8);
    expect(res.body.data.unreadCount).toBe(11);
  });
});
