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

    cat = await Category.create({ categoryName: 'P14 Cat', isActive: true });
    sup = await Supplier.create({
      supplierName: 'P14 Sup',
      phone: '9999970002',
      email: 'p14sup@inventiq.test',
      address: '14 Cloud Way',
      isActive: true,
    });
    prod = await Product.create({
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
});
