import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const { createApp } = require('../src/app');
const { Category, Supplier, Product, Sale, Purchase, Setting } = require('../src/models');
const {
  toPaise,
  fromPaise,
  roundMoney,
  multiplyMoney,
  sumMoney,
  calculateSaleFinancials,
  calculateGrossMarginPct,
} = require('../src/utils/money');

let app;

function extractCookies(res) {
  const setCookie = res.headers['set-cookie'] || [];
  const map = {};
  for (const c of setCookie) {
    const [pair] = c.split(';');
    const idx = pair.indexOf('=');
    if (idx > 0) map[pair.slice(0, idx)] = pair.slice(idx + 1);
  }
  return map;
}

function cookieHeader(map) {
  return Object.entries(map).map(([k, v]) => `${k}=${v}`).join('; ');
}

async function setupCompanyAdmin(email = 'fin.p21@inventiq.test') {
  const password = 'StrongPassword!21';
  await request(app).post('/api/auth/register/company-admin').send({
    fullName: 'Finance Admin',
    email,
    phone: '9876500021',
    password,
    confirmPassword: password,
    termsAccepted: true,
  });
  const loginRes = await request(app).post('/api/auth/login').send({ email, password });
  const cookies = extractCookies(loginRes);
  const cookieStr = cookieHeader(cookies);
  const csrf = cookies.inventiq_csrf;

  const onb = await request(app)
    .post('/api/onboarding/company')
    .set('Cookie', cookieStr)
    .set('x-csrf-token', csrf)
    .send({
      companyName: 'Phase 21 Retail',
      businessCategory: 'Electronics',
      city: 'Ahmedabad',
      state: 'Gujarat',
      country: 'India',
      currency: 'INR',
    });
  return { cookieStr, csrf, companyId: onb.body.data.company.id, userId: loginRes.body.data.user._id };
}

describe('InventIQ 3.0 Phase 21 — Financial Unit Accuracy & Invoice Format Regression', () => {
  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.INVENTIQ_RUNTIME_ARCHITECTURE = 'v3';
    process.env.EMAIL_TRANSPORT = 'test';
    process.env.JWT_SECRET = 'phase21-test-jwt-secret-key-min-32-chars!!';
    process.env.JWT_REFRESH_SECRET = 'phase21-test-refresh-secret-min-32-chars!';
    process.env.MONGODB_URI = 'mongodb://127.0.0.1:27018/inventiq_v3_test?replicaSet=rs0';
    await mongoose.connect(process.env.MONGODB_URI);
    app = createApp();
  });

  afterAll(async () => {
    const db = mongoose.connection.db;
    const cols = await db.listCollections().toArray();
    for (const col of cols) {
      await db.collection(col.name).deleteMany({});
    }
    await mongoose.disconnect();
  });

  beforeEach(async () => {
    const db = mongoose.connection.db;
    const cols = await db.listCollections().toArray();
    for (const col of cols) {
      await db.collection(col.name).deleteMany({});
    }
  });

  it('1. toPaise and fromPaise handle integer and decimal rupee amounts without floating-point drift', () => {
    expect(toPaise(54000)).toBe(5400000);
    expect(fromPaise(5400000)).toBe(54000);
    expect(roundMoney(19.99 * 3)).toBe(59.97);
    expect(roundMoney(0.1 + 0.2)).toBe(0.3);
  });

  it('2. multiplyMoney and sumMoney preserve exact paise-backed rupee arithmetic', () => {
    expect(multiplyMoney(54000, 2)).toBe(108000);
    expect(multiplyMoney(199.99, 3)).toBe(599.97);
    expect(sumMoney([0.1, 0.2, 0.3])).toBe(0.6);
  });

  it('3. calculateSaleFinancials computes exact netSales, COGS, grossProfit, and margin for ₹40,500/₹54,000', () => {
    const fin = calculateSaleFinancials({
      items: [{ quantity: 2, sellingPrice: 54000, costPrice: 40500 }],
      discountAmount: 0,
      taxAmount: 0,
    });
    expect(fin.grossAmount).toBe(108000);
    expect(fin.netSalesExclTax).toBe(108000);
    expect(fin.totalAmount).toBe(108000);
    expect(fin.totalCogs).toBe(81000);
    expect(fin.totalGrossProfit).toBe(27000);
    expect(calculateGrossMarginPct(fin.totalGrossProfit, fin.netSalesExclTax)).toBe(25);
  });

  it('4. calculateSaleFinancials handles decimal rupee prices, discounts, and tax accurately', () => {
    const fin = calculateSaleFinancials({
      items: [{ quantity: 3, sellingPrice: 199.99, costPrice: 120.5 }],
      discountAmount: 50,
      taxAmount: 98.99,
    });
    expect(fin.grossAmount).toBe(599.97);
    expect(fin.discountAmount).toBe(50);
    expect(fin.netSalesExclTax).toBe(549.97);
    expect(fin.taxAmount).toBe(98.99);
    expect(fin.totalAmount).toBe(648.96);
    expect(fin.totalCogs).toBe(361.5);
  });

  it('5. calculateGrossMarginPct returns 0 when netSales is zero or negative', () => {
    expect(calculateGrossMarginPct(0, 0)).toBe(0);
    expect(calculateGrossMarginPct(100, 0)).toBe(0);
  });

  it('6. reconciles realistic Indian retail dataset (₹40,500 cost, ₹54,000 sell, 10 stock, 2 sold) across APIs and CSV', async () => {
    const admin = await setupCompanyAdmin();
    const cat = await request(app)
      .post('/api/categories')
      .set('Cookie', admin.cookieStr)
      .set('x-csrf-token', admin.csrf)
      .send({ categoryName: 'Smartphones' });
    const sup = await request(app)
      .post('/api/suppliers')
      .set('Cookie', admin.cookieStr)
      .set('x-csrf-token', admin.csrf)
      .send({
        supplierName: 'Bharat Telecom',
        contactPerson: 'Vikram',
        email: 'bharat@example.com',
        phone: '9876500099',
        address: 'Ahmedabad',
      });
    const catId = cat.body.data._id || cat.body.data.category?._id;
    const supId = sup.body.data._id || sup.body.data.supplier?._id;
    const prod = await request(app)
      .post('/api/products')
      .set('Cookie', admin.cookieStr)
      .set('x-csrf-token', admin.csrf)
      .send({
        productName: 'Pixel Phone Pro',
        sku: 'PIX-PRO-21',
        category: catId,
        supplier: supId,
        unit: 'pcs',
        purchasePrice: 40500,
        sellingPrice: 54000,
        stockQuantity: 10,
        minimumStock: 2,
      });
    expect(prod.status).toBe(201);
    const prodId = prod.body.data._id || prod.body.data.product?._id;

    const saleRes = await request(app)
      .post('/api/sales')
      .set('Cookie', admin.cookieStr)
      .set('x-csrf-token', admin.csrf)
      .send({
        items: [{ product: prodId, quantity: 2 }],
        paymentMethod: 'cash',
        amountPaid: 108000,
      });
    expect(saleRes.status).toBe(201);
    const sale = saleRes.body.data.sale || saleRes.body.data;

    expect(sale.invoiceNumber).toMatch(/^INV-2026-\d{5}$/);
    expect(sale.invoiceNumber).not.toContain('--');
    expect(sale.totalAmount).toBe(108000);

    const prodAfter = await Product.findById(prodId).lean();
    expect(prodAfter.stockQuantity).toBe(8);
    expect(prodAfter.purchasePrice).toBe(40500);
    expect(prodAfter.sellingPrice).toBe(54000);

    const dash = await request(app).get('/api/dashboard/summary').set('Cookie', admin.cookieStr);
    expect(dash.status).toBe(200);
    const dashStr = JSON.stringify(dash.body.data);
    expect(dashStr).toContain('108000');
    expect(dashStr).toContain('27000');
    expect(dashStr).toContain('324000');

    const repRes = await request(app).get('/api/reports/sales').set('Cookie', admin.cookieStr);
    expect(repRes.status).toBe(200);

    const csvRes = await request(app).get('/api/products/export').set('Cookie', admin.cookieStr);
    expect(csvRes.status).toBe(200);
    expect(csvRes.text).toContain('54000');
    expect(csvRes.text).not.toContain('5400000');
  });

  it('7. strips trailing hyphens from custom invoicePrefix & purchasePrefix without altering historical invoices', async () => {
    const admin = await setupCompanyAdmin('inv.p21@inventiq.test');
    await Setting.updateOne(
      { companyId: admin.companyId },
      { $set: { invoicePrefix: 'INV-2026---', purchasePrefix: 'PO-2026--' } }
    );
    const cat = await Category.create({ companyId: admin.companyId, categoryName: 'Audio', createdBy: admin.userId });
    const sup = await Supplier.create({
      companyId: admin.companyId,
      supplierName: 'Audio Dist',
      email: 'aud@example.com',
      phone: '9876500088',
      address: 'Surat',
      createdBy: admin.userId,
    });
    const prod = await Product.create({
      companyId: admin.companyId,
      productName: 'Earbuds',
      sku: 'EAR-21',
      category: cat._id,
      supplier: sup._id,
      unit: 'pcs',
      purchasePrice: 1000,
      sellingPrice: 1500,
      stockQuantity: 10,
      createdBy: admin.userId,
    });

    const saleRes = await request(app)
      .post('/api/sales')
      .set('Cookie', admin.cookieStr)
      .set('x-csrf-token', admin.csrf)
      .send({ items: [{ product: String(prod._id), quantity: 1 }], paymentMethod: 'cash', amountPaid: 1500 });
    expect(saleRes.status).toBe(201);
    const sale = saleRes.body.data.sale || saleRes.body.data;
    expect(sale.invoiceNumber).toMatch(/^INV-2026-\d{5}$/);
    expect(sale.invoiceNumber).not.toContain('--');

    const purchRes = await request(app)
      .post('/api/purchases')
      .set('Cookie', admin.cookieStr)
      .set('x-csrf-token', admin.csrf)
      .send({
        supplier: String(sup._id),
        items: [{ product: String(prod._id), quantity: 5, purchasePrice: 1000 }],
        paymentMethod: 'cash',
        amountPaid: 5000,
      });
    expect(purchRes.status).toBe(201);
    const purch = purchRes.body.data.purchase || purchRes.body.data;
    expect(purch.invoiceNumber).toMatch(/^PO-2026-\d{5}$/);
    expect(purch.invoiceNumber).not.toContain('--');
  });

  const roundingCases = [
    [100.005, 100.01],
    [100.004, 100],
    [0.015, 0.02],
    [999.999, 1000],
    [40500, 40500],
    [54000, 54000],
    [108000, 108000],
    [1234.56, 1234.56],
    [0, 0],
    [0.1 + 0.2, 0.3],
    [19.99 * 3, 59.97],
    [33.33 * 3, 99.99],
    [149.5 * 2, 299],
  ];

  it.each(roundingCases)('8-20. roundMoney(%s) === %s', (input, expected) => {
    expect(roundMoney(input)).toBe(expected);
  });

  it('21. neutralizes CSV formula injection while preserving numeric values and validates exportReport bounds/COGS', async () => {
    const { cookieStr, csrf, companyId, userId } = await setupCompanyAdmin('fin.p21.csv@inventiq.test');
    const { escapeCsvCell } = require('../src/middleware/securityMiddleware');
    expect(escapeCsvCell('=SUM(A1:A2)')).toBe(`"'=SUM(A1:A2)"`);
    expect(escapeCsvCell('\n+cmd|calc')).toBe(`"'\n+cmd|calc"`);
    expect(escapeCsvCell(' @HYPERLINK("http://evil")')).toBe(`"' @HYPERLINK(""http://evil"")"`);
    expect(escapeCsvCell(-150.5)).toBe('-150.5');
    expect(escapeCsvCell(2500)).toBe('2500');

    // Reject array parameters & invalid reportType
    const arrRes = await request(app)
      .get('/api/reports/export?reportType=sales&reportType=profit')
      .set('Cookie', cookieStr)
      .set('x-csrf-token', csrf);
    expect(arrRes.status).toBe(400);
    expect(arrRes.body.errorCode).toBe('INVALID_EXPORT_QUERY');

    const badTypeRes = await request(app)
      .get('/api/reports/export?reportType=unknown_type')
      .set('Cookie', cookieStr)
      .set('x-csrf-token', csrf);
    expect(badTypeRes.status).toBe(400);
    expect(badTypeRes.body.errorCode).toBe('INVALID_REPORT_TYPE');

    const hugeRangeRes = await request(app)
      .get('/api/reports/export?reportType=sales&startDate=2024-01-01&endDate=2026-12-31')
      .set('Cookie', cookieStr)
      .set('x-csrf-token', csrf);
    expect(hugeRangeRes.status).toBe(400);
    expect(hugeRangeRes.body.errorCode).toBe('DATE_RANGE_TOO_LARGE');

    // Unknown historical COGS outputs 'Unavailable' instead of 0 in profit CSV
    await Sale.create({
      companyId,
      invoiceNumber: 'INV-UNVERIFIED-1',
      soldBy: userId,
      saleDate: new Date(),
      items: [
        {
          product: new mongoose.Types.ObjectId(),
          productNameSnapshot: '=LegacyItem',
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
      amountPaid: 500,
      paymentMethod: 'cash',
      paymentStatus: 'paid',
      status: 'completed',
    });

    const profitCsvRes = await request(app)
      .get('/api/reports/export?reportType=profit&format=csv')
      .set('Cookie', cookieStr)
      .set('x-csrf-token', csrf);
    expect(profitCsvRes.status).toBe(200);
    expect(profitCsvRes.text).toContain(`"'=LegacyItem"`);
    expect(profitCsvRes.text).toContain('"Unavailable"');
  });
});
