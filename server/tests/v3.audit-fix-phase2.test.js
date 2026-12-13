import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const { createApp } = require('../src/app');
const {
  User,
  Company,
  Membership,
  Category,
  Supplier,
  Product,
  Sale,
  Purchase,
  InventoryLog,
  IdempotencyRecord,
} = require('../src/models');
const { parsePagination } = require('../src/middleware/securityMiddleware');

let app;

async function registerCompanyAndLogin({ name, email, password, companyName }) {
  const regRes = await request(app).post('/api/auth/register/company-admin').send({
    fullName: name,
    email,
    password,
    confirmPassword: password,
    termsAccepted: true,
    companyName,
  });
  expect(regRes.status).toBe(201);

  const loginRes = await request(app).post('/api/auth/login').send({ email, password });
  expect(loginRes.status).toBe(200);
  const cookies = loginRes.headers['set-cookie'];
  const csrfToken = loginRes.body.data.csrfToken;
  return {
    user: loginRes.body.data.user,
    company: loginRes.body.data.workspace,
    cookies,
    csrfToken,
  };
}

describe('InventIQ 3.0 — Audit Fix Phase 2 (Pagination, Idempotency & Financial Updates)', () => {
  let companyA;
  let companyB;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.JWT_SECRET = 'audit-p2-test-jwt-secret-min-32-chars!!';
    process.env.MONGODB_URI = 'mongodb://127.0.0.1:27018/inventiq_v3_test?replicaSet=rs0';
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(process.env.MONGODB_URI);
    }
    app = createApp();
  });

  afterAll(async () => {
    const db = mongoose.connection.db;
    if (db) {
      const cols = await db.listCollections().toArray();
      for (const c of cols) {
        await db.collection(c.name).deleteMany({});
      }
    }
  });

  beforeEach(async () => {
    const db = mongoose.connection.db;
    const cols = await db.listCollections().toArray();
    for (const c of cols) {
      await db.collection(c.name).deleteMany({});
    }
    companyA = await registerCompanyAndLogin({
      name: 'Owner Alpha',
      email: 'owner.p2.a@example.com',
      password: 'StrongPassword!2026A',
      companyName: 'Alpha P2 Retail',
    });
    companyB = await registerCompanyAndLogin({
      name: 'Owner Beta',
      email: 'owner.p2.b@example.com',
      password: 'StrongPassword!2026B',
      companyName: 'Beta P2 Retail',
    });
  });

  it('F-06: parsePagination handles numeric, options-object, omitted, invalid, duplicate, and unsafe params safely', () => {
    expect(parsePagination({}, 10)).toEqual({ page: 1, limit: 10, skip: 0 });
    expect(parsePagination({}, { defaultLimit: 25, maxLimit: 100 })).toEqual({
      page: 1,
      limit: 25,
      skip: 0,
    });
    expect(parsePagination({ page: '3', limit: '15' }, { defaultLimit: 12, maxLimit: 50 })).toEqual({
      page: 3,
      limit: 15,
      skip: 30,
    });
    expect(parsePagination({ page: '0', limit: '-5' }, { defaultLimit: 12, maxLimit: 50 })).toEqual({
      page: 1,
      limit: 12,
      skip: 0,
    });
    expect(parsePagination({ page: '1.5', limit: 'abc' }, { defaultLimit: 25, maxLimit: 100 })).toEqual({
      page: 1,
      limit: 25,
      skip: 0,
    });
    expect(parsePagination({ page: ['2', '4'], limit: '999' }, { defaultLimit: 12, maxLimit: 50 })).toEqual({
      page: 2,
      limit: 50,
      skip: 50,
    });
    expect(parsePagination({ page: String(Number.MAX_SAFE_INTEGER + 100), limit: '' }, 10)).toEqual({
      page: 1,
      limit: 10,
      skip: 0,
    });
  });

  it('F-06: report endpoints return valid non-NaN pagination when page & limit are omitted or invalid', async () => {
    const endpoints = [
      '/api/reports/sales',
      '/api/reports/purchases',
      '/api/reports/inventory',
      '/api/reports/profit',
      '/api/reports/product-performance',
      '/api/reports/supplier-performance',
    ];

    for (const ep of endpoints) {
      const res = await request(app).get(ep).set('Cookie', companyA.cookies);
      expect(res.status).toBe(200);
      expect(res.body.data.pagination.page).toBe(1);
      expect(res.body.data.pagination.limit).toBe(25);
      expect(Number.isNaN(res.body.data.pagination.pages)).toBe(false);

      const badRes = await request(app)
        .get(`${ep}?page=-1&limit=abc`)
        .set('Cookie', companyA.cookies);
      expect(badRes.status).toBe(200);
      expect(badRes.body.data.pagination.page).toBe(1);
      expect(badRes.body.data.pagination.limit).toBe(25);
    }
  });

  it('F-07: Sale & Purchase payment idempotency completes record, replays 200, blocks concurrent duplicates & payload conflicts, and isolates tenants', async () => {
    const cat = await Category.create({
      companyId: companyA.company.companyId,
      categoryName: 'P2 Electronics',
    });
    const sup = await Supplier.create({
      companyId: companyA.company.companyId,
      supplierName: 'P2 Supplier',
      email: 'p2sup@example.com',
      address: '123 Audit Lane',
      phone: '+91 90000 11111',
    });
    const prod = await Product.create({
      companyId: companyA.company.companyId,
      productName: 'P2 Phone',
      sku: 'P2-PH-01',
      category: cat._id,
      supplier: sup._id,
      purchasePrice: 1000,
      sellingPrice: 1500,
      stockQuantity: 10,
      unit: 'pcs',
      status: 'active',
      isActive: true,
    });

    // Create partial purchase (total 3000, paid 1000)
    const purRes = await request(app)
      .post('/api/purchases')
      .set('Cookie', companyA.cookies)
      .set('X-CSRF-Token', companyA.csrfToken)
      .send({
        supplier: sup._id.toString(),
        items: [{ product: prod._id.toString(), quantity: 3, purchasePrice: 1000 }],
        paymentStatus: 'partial',
        paidAmount: 1000,
        paymentMethod: 'bank_transfer',
      });
    expect(purRes.status).toBe(201);
    const purchaseId = purRes.body.data.purchase._id;

    // Concurrent identical purchase payments with same Idempotency-Key
    const purKey = 'p2-pur-pay-key-1';
    const [p1, p2] = await Promise.all([
      request(app)
        .post(`/api/purchases/${purchaseId}/payments`)
        .set('Cookie', companyA.cookies)
        .set('X-CSRF-Token', companyA.csrfToken)
        .set('Idempotency-Key', purKey)
        .send({ amount: 500, paymentMethod: 'upi' }),
      request(app)
        .post(`/api/purchases/${purchaseId}/payments`)
        .set('Cookie', companyA.cookies)
        .set('X-CSRF-Token', companyA.csrfToken)
        .set('Idempotency-Key', purKey)
        .send({ amount: 500, paymentMethod: 'upi' }),
    ]);
    const purStatuses = [p1.status, p2.status].sort((a, b) => a - b);
    if (![200, 409].includes(purStatuses[0])) {
      throw new Error(`Unexpected concurrent statuses: ${JSON.stringify([p1.status, p1.body, p2.status, p2.body])}`);
    }
    expect([200, 409]).toContain(purStatuses[0]);
    expect(purStatuses.includes(200)).toBe(true);

    // Retry with same key must replay 200 and not double-pay
    const purReplay = await request(app)
      .post(`/api/purchases/${purchaseId}/payments`)
      .set('Cookie', companyA.cookies)
      .set('X-CSRF-Token', companyA.csrfToken)
      .set('Idempotency-Key', purKey)
      .send({ amount: 500, paymentMethod: 'upi' });
    expect(purReplay.status).toBe(200);
    expect(purReplay.body.data.purchase.paidAmount).toBe(1500);
    expect(purReplay.body.data.purchase.paymentHistory.length).toBe(2);

    const purIdemDoc = await IdempotencyRecord.findOne({ key: purKey }).lean();
    expect(purIdemDoc.status).toBe('completed');

    // Different payload with same key -> 422
    const purConflict = await request(app)
      .post(`/api/purchases/${purchaseId}/payments`)
      .set('Cookie', companyA.cookies)
      .set('X-CSRF-Token', companyA.csrfToken)
      .set('Idempotency-Key', purKey)
      .send({ amount: 600, paymentMethod: 'upi' });
    expect(purConflict.status).toBe(422);

    // Create partial sale (total 3000, paid 1000)
    const saleRes = await request(app)
      .post('/api/sales')
      .set('Cookie', companyA.cookies)
      .set('X-CSRF-Token', companyA.csrfToken)
      .send({
        items: [{ product: prod._id.toString(), quantity: 2 }],
        paymentStatus: 'partial',
        paidAmount: 1000,
        paymentMethod: 'cash',
      });
    expect(saleRes.status).toBe(201);
    const saleId = saleRes.body.data.sale._id;

    const saleKey = 'p2-sale-pay-key-1';
    const s1 = await request(app)
      .post(`/api/sales/${saleId}/payments`)
      .set('Cookie', companyA.cookies)
      .set('X-CSRF-Token', companyA.csrfToken)
      .set('Idempotency-Key', saleKey)
      .send({ amount: 500, paymentMethod: 'upi' });
    expect(s1.status).toBe(200);
    expect(s1.body.data.sale.paidAmount).toBe(1500);

    const sReplay = await request(app)
      .post(`/api/sales/${saleId}/payments`)
      .set('Cookie', companyA.cookies)
      .set('X-CSRF-Token', companyA.csrfToken)
      .set('Idempotency-Key', saleKey)
      .send({ amount: 500, paymentMethod: 'upi' });
    expect(sReplay.status).toBe(200);
    expect(sReplay.body.data.sale.paidAmount).toBe(1500);
    expect(sReplay.body.data.sale.paymentHistory.length).toBe(2);

    // Cross-company B cannot replay or pay Company A's sale
    const crossPay = await request(app)
      .post(`/api/sales/${saleId}/payments`)
      .set('Cookie', companyB.cookies)
      .set('X-CSRF-Token', companyB.csrfToken)
      .set('Idempotency-Key', saleKey)
      .send({ amount: 500, paymentMethod: 'upi' });
    expect(crossPay.status).toBe(404);
  });

  it('F-08: Sale & Purchase updates handle discount-only, tax-only, explicit zero, unitSnapshot preservation, and payment protection', async () => {
    const cat = await Category.create({
      companyId: companyA.company.companyId,
      categoryName: 'P2 Gadgets',
    });
    const sup = await Supplier.create({
      companyId: companyA.company.companyId,
      supplierName: 'P2 Gadget Sup',
      email: 'p2gadget@example.com',
      address: '456 Audit Lane',
      phone: '+91 90000 22222',
    });
    const prod = await Product.create({
      companyId: companyA.company.companyId,
      productName: 'P2 Charger',
      sku: 'P2-CHG-01',
      category: cat._id,
      supplier: sup._id,
      purchasePrice: 400,
      sellingPrice: 800,
      stockQuantity: 20,
      unit: 'pcs',
      status: 'active',
      isActive: true,
    });

    // 1. Purchase discount & tax updates without items
    const purRes = await request(app)
      .post('/api/purchases')
      .set('Cookie', companyA.cookies)
      .set('X-CSRF-Token', companyA.csrfToken)
      .send({
        supplier: sup._id.toString(),
        items: [{ product: prod._id.toString(), quantity: 5, purchasePrice: 400 }],
        discountAmount: 100,
        taxAmount: 200,
        paymentStatus: 'partial',
        paidAmount: 1500,
      });
    expect(purRes.status).toBe(201);
    const purId = purRes.body.data.purchase._id;
    // Total = 2000 - 100 + 200 = 2100

    // Discount-only update (tax preserved at 200, total = 2000 - 0 + 200 = 2200)
    const purUpd1 = await request(app)
      .put(`/api/purchases/${purId}`)
      .set('Cookie', companyA.cookies)
      .set('X-CSRF-Token', companyA.csrfToken)
      .send({ discountAmount: 0 });
    expect(purUpd1.status).toBe(200);
    expect(purUpd1.body.data.purchase.discountAmount).toBe(0);
    expect(purUpd1.body.data.purchase.taxAmount).toBe(200);
    expect(purUpd1.body.data.purchase.totalAmount).toBe(2200);
    expect(purUpd1.body.data.purchase.items[0].unitSnapshot).toBe('pcs');

    // Protect existing payment: reducing total below paidAmount (1500) must fail with 400
    const purBadDiscount = await request(app)
      .put(`/api/purchases/${purId}`)
      .set('Cookie', companyA.cookies)
      .set('X-CSRF-Token', companyA.csrfToken)
      .send({ discountAmount: 1000, taxAmount: 0 });
    expect(purBadDiscount.status).toBe(400);

    // 2. Sale discount-only, tax-only, explicit zero, unitSnapshot, and payment protection
    const saleRes = await request(app)
      .post('/api/sales')
      .set('Cookie', companyA.cookies)
      .set('X-CSRF-Token', companyA.csrfToken)
      .send({
        items: [{ product: prod._id.toString(), quantity: 2 }],
        discountAmount: 100,
        taxAmount: 50,
        paymentStatus: 'partial',
        paidAmount: 1200,
      });
    expect(saleRes.status).toBe(201);
    const saleId = saleRes.body.data.sale._id;
    // Gross = 1600, Total = 1600 - 100 + 50 = 1550

    const logsBefore = await InventoryLog.countDocuments({ companyId: companyA.company.companyId });

    // Tax-only update to 0 (discount preserved at 100 -> Total = 1500)
    const saleUpd1 = await request(app)
      .put(`/api/sales/${saleId}`)
      .set('Cookie', companyA.cookies)
      .set('X-CSRF-Token', companyA.csrfToken)
      .send({ taxAmount: 0 });
    expect(saleUpd1.status).toBe(200);
    expect(saleUpd1.body.data.sale.discountAmount).toBe(100);
    expect(saleUpd1.body.data.sale.taxAmount).toBe(0);
    expect(saleUpd1.body.data.sale.totalAmount).toBe(1500);
    expect(saleUpd1.body.data.sale.items[0].unitSnapshot).toBe('pcs');

    const logsAfter = await InventoryLog.countDocuments({ companyId: companyA.company.companyId });
    expect(logsAfter).toBe(logsBefore); // Discount/tax-only edit must not create stock movements

    // Increasing quantity preserves unitSnapshot and historical costPrice
    await Product.updateOne({ _id: prod._id }, { $set: { purchasePrice: 999 } });
    const saleUpd2 = await request(app)
      .put(`/api/sales/${saleId}`)
      .set('Cookie', companyA.cookies)
      .set('X-CSRF-Token', companyA.csrfToken)
      .send({ items: [{ product: prod._id.toString(), quantity: 3 }] });
    expect(saleUpd2.status).toBe(200);
    expect(saleUpd2.body.data.sale.items[0].unitSnapshot).toBe('pcs');
    expect(saleUpd2.body.data.sale.items[0].costPrice).toBe(400);

    // Reducing total below paidAmount (1200) must fail with 400
    const saleBadTotal = await request(app)
      .put(`/api/sales/${saleId}`)
      .set('Cookie', companyA.cookies)
      .set('X-CSRF-Token', companyA.csrfToken)
      .send({ items: [{ product: prod._id.toString(), quantity: 1 }] });
    expect(saleBadTotal.status).toBe(400);
  });
});
