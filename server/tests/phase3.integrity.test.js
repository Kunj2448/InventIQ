import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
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
const { calculateSaleFinancials, calculateGrossMarginPct, roundMoney } = require('../src/utils/money');

const User = require('../src/models/User');
const Category = require('../src/models/Category');
const Supplier = require('../src/models/Supplier');
const Product = require('../src/models/Product');
const Sale = require('../src/models/Sale');
const Purchase = require('../src/models/Purchase');
const InventoryLog = require('../src/models/InventoryLog');
const IdempotencyRecord = require('../src/models/IdempotencyRecord');
const Setting = require('../src/models/Setting');

let app;
let adminUser;
let staffUser;
let adminToken;
let staffToken;
let category;
let supplier;
let productA;
let archivedProduct;

describe('InventIQ Phase 3: Transactions, Inventory Ledger & Financial Integrity', () => {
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
      InventoryLog.deleteMany({}),
      IdempotencyRecord.deleteMany({}),
      Setting.deleteMany({}),
    ]);

    const { resolveLegacyCompanyId } = require('../src/utils/legacyTenantBridge');
    const testCompanyId = await resolveLegacyCompanyId({ allowAutoTestCompany: true });

    await Setting.create({ companyId: testCompanyId, businessName: 'Phase 3 Test Store', minPasswordLength: 8 });

    adminUser = await User.create({
      fullName: 'Phase3 Admin',
      email: 'p3admin@inventiq.local',
      password: 'AdminPassword123!',
      phone: '+1 555-000-1001',
      role: 'admin',
      isActive: true,
    });

    staffUser = await User.create({
      fullName: 'Phase3 Staff',
      email: 'p3staff@inventiq.local',
      password: 'StaffPassword123!',
      phone: '+1 555-000-1002',
      role: 'staff',
      isActive: true,
      createdBy: adminUser._id,
    });

    category = await Category.create({ companyId: testCompanyId, categoryName: 'Chargers', isActive: true });
    supplier = await Supplier.create({
      companyId: testCompanyId,
      supplierName: 'Apex Distributors',
      contactPerson: 'Bob',
      email: 'bob@apexdist.com',
      phone: '+1 555-222-3333',
      address: '45 Industrial Way',
      isActive: true,
    });

    productA = await Product.create({
      companyId: testCompanyId,
      productName: 'GaN 65W Charger',
      sku: 'SKU-GAN-65',
      category: category._id,
      supplier: supplier._id,
      purchasePrice: 800,
      sellingPrice: 1500,
      stockQuantity: 10,
      minimumStock: 3,
      unit: 'pcs',
      isActive: true,
      status: 'active',
    });

    archivedProduct = await Product.create({
      companyId: testCompanyId,
      productName: 'Legacy MicroUSB Cable',
      sku: 'SKU-OLD-USB',
      category: category._id,
      supplier: supplier._id,
      purchasePrice: 50,
      sellingPrice: 150,
      stockQuantity: 5,
      minimumStock: 2,
      unit: 'pcs',
      isActive: false,
      status: 'archived',
    });

    const aLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'p3admin@inventiq.local', password: 'AdminPassword123!' });
    adminToken = aLogin.body.data.token;

    const sLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'p3staff@inventiq.local', password: 'StaffPassword123!' });
    staffToken = sLogin.body.data.token;
  });

  describe('Sales Transactions, Concurrency & Rollback', () => {
    it('creates sale, deducts stock, snapshots cost, and appends InventoryLog', async () => {
      const res = await request(app)
        .post('/api/sales')
        .set('Authorization', `Bearer ${staffToken}`)
        .set('Idempotency-Key', 'sale-key-001')
        .send({
          items: [{ product: productA._id.toString(), quantity: 2, sellingPrice: 1 }], // Staff price override ignored
          paymentMethod: 'upi',
        });

      expect(res.status).toBe(201);
      const sale = res.body.data.sale;
      expect(sale.totalAmount).toBe(3000); // Authoritative 2 * 1500
      // Staff API response must exclude cost/profit snapshots
      expect(sale.totalCogs).toBeUndefined();
      expect(sale.totalGrossProfit).toBeUndefined();
      expect(sale.items[0].costPrice).toBeUndefined();

      const storedSale = await Sale.findById(sale._id).lean();
      expect(storedSale.totalCogs).toBe(1600); // 2 * 800
      expect(storedSale.totalGrossProfit).toBe(1400);
      expect(storedSale.items[0].costPrice).toBe(800);

      const updatedProd = await Product.findById(productA._id).lean();
      expect(updatedProd.stockQuantity).toBe(8);

      const logs = await InventoryLog.find({ product: productA._id }).lean();
      expect(logs).toHaveLength(1);
      expect(logs[0].type).toBe('sale_out');
      expect(logs[0].previousStock).toBe(10);
      expect(logs[0].newStock).toBe(8);
      expect(logs[0].quantityChange).toBe(-2);
    });

    it('aggregates duplicate product rows and rejects insufficient stock or archived products', async () => {
      const dupRes = await request(app)
        .post('/api/sales')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          items: [
            { product: productA._id.toString(), quantity: 6 },
            { product: productA._id.toString(), quantity: 6 }, // total 12 > stock 10
          ],
        });
      expect(dupRes.status).toBe(409);

      const archivedRes = await request(app)
        .post('/api/sales')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ items: [{ product: archivedProduct._id.toString(), quantity: 1 }] });
      expect(archivedRes.status).toBe(400);

      const fractionalRes = await request(app)
        .post('/api/sales')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ items: [{ product: productA._id.toString(), quantity: 1.5 }] });
      expect(fractionalRes.status).toBe(400);

      const prodAfter = await Product.findById(productA._id).lean();
      expect(prodAfter.stockQuantity).toBe(10);
    });

    it('prevents overselling under concurrent sales against limited stock', async () => {
      await Product.updateOne({ _id: productA._id }, { $set: { stockQuantity: 5 } });

      const requests = Array.from({ length: 5 }, (_, idx) =>
        request(app)
          .post('/api/sales')
          .set('Authorization', `Bearer ${staffToken}`)
          .set('Idempotency-Key', `concurrent-sale-${idx}`)
          .send({ items: [{ product: productA._id.toString(), quantity: 3 }] })
      );

      const responses = await Promise.all(requests);
      const successes = responses.filter((r) => r.status === 201);
      const failures = responses.filter((r) => r.status === 409);

      expect(successes).toHaveLength(1);
      expect(failures).toHaveLength(4);

      const finalProd = await Product.findById(productA._id).lean();
      expect(finalProd.stockQuantity).toBe(2);
    });

    it('rolls back stock and sale record completely when InventoryLog write fails', async () => {
      const spy = vi.spyOn(InventoryLog, 'create').mockRejectedValueOnce(new Error('Simulated ledger failure'));

      const res = await request(app)
        .post('/api/sales')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ items: [{ product: productA._id.toString(), quantity: 3 }] });

      spy.mockRestore();
      expect(res.status).toBe(500);

      const prodAfter = await Product.findById(productA._id).lean();
      expect(prodAfter.stockQuantity).toBe(10);
      expect(await Sale.countDocuments({})).toBe(0);
    });

    it('enforces idempotency on duplicate sale requests and rejects payload conflicts', async () => {
      const key = 'idem-sale-xyz';
      const first = await request(app)
        .post('/api/sales')
        .set('Authorization', `Bearer ${staffToken}`)
        .set('Idempotency-Key', key)
        .send({ items: [{ product: productA._id.toString(), quantity: 2 }] });

      const replay = await request(app)
        .post('/api/sales')
        .set('Authorization', `Bearer ${staffToken}`)
        .set('Idempotency-Key', key)
        .send({ items: [{ product: productA._id.toString(), quantity: 2 }] });

      expect(first.status).toBe(201);
      expect(replay.status).toBe(201);
      expect(replay.body.data.sale._id).toBe(first.body.data.sale._id);

      const prodAfter = await Product.findById(productA._id).lean();
      expect(prodAfter.stockQuantity).toBe(8); // Deducted only once

      const conflict = await request(app)
        .post('/api/sales')
        .set('Authorization', `Bearer ${staffToken}`)
        .set('Idempotency-Key', key)
        .send({ items: [{ product: productA._id.toString(), quantity: 4 }] });
      expect(conflict.status).toBe(422);
    });

    it('preserves historical profit after product purchasePrice changes and excludes cancelled sales', async () => {
      const createRes = await request(app)
        .post('/api/sales')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ items: [{ product: productA._id.toString(), quantity: 2 }] });
      expect(createRes.status).toBe(201);

      // Change product cost later
      await Product.updateOne({ _id: productA._id }, { $set: { purchasePrice: 1200 } });

      const profitRes = await request(app)
        .get('/api/reports/profit')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(profitRes.status).toBe(200);
      expect(profitRes.body.data.summary.totalCostOfGoodsSold).toBe(1600);
      expect(profitRes.body.data.summary.grossProfit).toBe(1400);

      // Cancel the sale
      const cancelRes = await request(app)
        .post(`/api/sales/${createRes.body.data.sale._id}/cancel`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ reason: 'Customer returned order' });
      expect(cancelRes.status).toBe(200);
      expect(cancelRes.body.data.sale.status).toBe('cancelled');

      const prodAfter = await Product.findById(productA._id).lean();
      expect(prodAfter.stockQuantity).toBe(10);

      const profitAfterCancel = await request(app)
        .get('/api/reports/profit')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(profitAfterCancel.body.data.summary.totalRevenue).toBe(0);
    });
  });

  describe('Purchases, Updates, Cancellations & Rollback', () => {
    it('creates, updates (increase/decrease), and blocks unsafe cancellation when stock sold', async () => {
      const createPo = await request(app)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${adminToken}`)
        .set('Idempotency-Key', 'po-key-001')
        .send({
          supplier: supplier._id.toString(),
          items: [{ product: productA._id.toString(), quantity: 5, purchasePrice: 750 }],
        });
      expect(createPo.status).toBe(201);
      expect((await Product.findById(productA._id).lean()).stockQuantity).toBe(15);

      const poId = createPo.body.data.purchase._id;

      // Update increase 5 -> 8
      const incRes = await request(app)
        .put(`/api/purchases/${poId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ items: [{ product: productA._id.toString(), quantity: 8, purchasePrice: 750 }] });
      expect(incRes.status).toBe(200);
      expect((await Product.findById(productA._id).lean()).stockQuantity).toBe(18);

      // Update decrease 8 -> 4
      const decRes = await request(app)
        .put(`/api/purchases/${poId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ items: [{ product: productA._id.toString(), quantity: 4, purchasePrice: 750 }] });
      expect(decRes.status).toBe(200);
      expect((await Product.findById(productA._id).lean()).stockQuantity).toBe(14);

      // Sell 12 units so only 2 remain (< 4 in purchase)
      await request(app)
        .post('/api/sales')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ items: [{ product: productA._id.toString(), quantity: 12 }] });
      expect((await Product.findById(productA._id).lean()).stockQuantity).toBe(2);

      // Attempt to cancel purchase of 4 units -> must fail with 409
      const unsafeCancel = await request(app)
        .post(`/api/purchases/${poId}/cancel`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ reason: 'Test unsafe cancel' });
      expect(unsafeCancel.status).toBe(409);
      expect((await Product.findById(productA._id).lean()).stockQuantity).toBe(2);
    });
  });

  describe('Product Archiving, Ledger Immutability, Financials & CSV', () => {
    it('blocks deleting referenced products, supports archiving, and enforces append-only InventoryLog', async () => {
      await request(app)
        .post('/api/sales')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ items: [{ product: productA._id.toString(), quantity: 1 }] });

      const delRef = await request(app)
        .delete(`/api/products/${productA._id}`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(delRef.status).toBe(409);

      const archConflict = await request(app)
        .patch(`/api/products/${productA._id}/archive`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({});
      expect(archConflict.status).toBe(409);

      const archForce = await request(app)
        .patch(`/api/products/${productA._id}/archive`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ forceArchiveWithStock: true });
      expect(archForce.status).toBe(200);
      expect(archForce.body.data.product.status).toBe('archived');

      // Ledger is append-only
      await expect(InventoryLog.updateOne({}, { $set: { newStock: 999 } })).rejects.toThrow(/append-only/i);
    });

    it('calculates money without float drift, handles missing legacy costs, and escapes CSV formulas', async () => {
      expect(roundMoney(0.1 + 0.2)).toBe(0.3);
      expect(calculateGrossMarginPct(0, 0)).toBe(0);

      const fin = calculateSaleFinancials({
        items: [{ product: productA._id, quantity: 2, sellingPrice: 19.99, costPrice: null }],
      });
      expect(fin.hasUnverifiedCost).toBe(true);
      expect(fin.totalCogs).toBeNull();
      expect(fin.totalGrossProfit).toBeNull();

      // Legacy sale with unavailable cost
      await Sale.create({
        companyId: productA.companyId,
        invoiceNumber: 'INV-LEGACY-01',
        soldBy: staffUser._id,
        items: [
          {
            product: productA._id,
            productNameSnapshot: '=CMD("calc")',
            quantity: 1,
            sellingPrice: 500,
            costPrice: null,
            costStatus: 'unavailable',
            subtotal: 500,
            cogs: null,
            grossProfit: null,
          },
        ],
        grossAmount: 500,
        totalAmount: 500,
        hasUnverifiedCost: true,
      });

      const profitRes = await request(app)
        .get('/api/reports/profit')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(profitRes.status).toBe(200);
      expect(profitRes.body.data.summary.hasUnverifiedCost).toBe(true);
      expect(profitRes.body.data.summary.grossProfit).toBeNull();

      // CSV formula escaping
      await Product.create({
        companyId: productA.companyId,
        productName: '=HYPERLINK("http://evil","Click")',
        sku: 'SKU-CSV-TEST',
        category: category._id,
        supplier: supplier._id,
        purchasePrice: 10,
        sellingPrice: 20,
        stockQuantity: 1,
      });

      const csvRes = await request(app)
        .get('/api/reports/export?reportType=inventory')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(csvRes.status).toBe(200);
      expect(csvRes.text).toContain('"\'=HYPERLINK(""http://evil"",""Click"")"');
    });
  });
});
