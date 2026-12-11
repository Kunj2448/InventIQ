import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
const zlib = require('zlib');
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
const { generateXlsxBuffer } = require('../src/utils/xlsxExport');

const User = require('../src/models/User');
const Category = require('../src/models/Category');
const Supplier = require('../src/models/Supplier');
const Product = require('../src/models/Product');
const Purchase = require('../src/models/Purchase');
const Sale = require('../src/models/Sale');
const InventoryLog = require('../src/models/InventoryLog');
const Notification = require('../src/models/Notification');

/**
 * Minimal independent ZIP reader using Node's zlib.inflateRawSync.
 * Parses Local File Headers from a generated .xlsx buffer and returns { [entryName]: utf8Text }.
 */
function parseZipEntries(buffer) {
  const entries = {};
  let offset = 0;
  while (offset + 30 <= buffer.length) {
    const sig = buffer.readUInt32LE(offset);
    if (sig !== 0x04034b50) break;
    const compression = buffer.readUInt16LE(offset + 8);
    const compressedSize = buffer.readUInt32LE(offset + 18);
    const nameLen = buffer.readUInt16LE(offset + 26);
    const extraLen = buffer.readUInt16LE(offset + 28);
    const nameStart = offset + 30;
    const dataStart = nameStart + nameLen + extraLen;
    const name = buffer.slice(nameStart, nameStart + nameLen).toString('utf8');
    const compressed = buffer.slice(dataStart, dataStart + compressedSize);
    const content = compression === 8 ? zlib.inflateRawSync(compressed) : compressed;
    entries[name] = content.toString('utf8');
    offset = dataStart + compressedSize;
  }
  return entries;
}

let app;
let adminToken;
let staffToken;
let cat;
let sup;

describe('InventIQ 2.0 Phase 11 Integration & Regression Tests', () => {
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
      Purchase.deleteMany({}),
      Sale.deleteMany({}),
      InventoryLog.deleteMany({}),
      Notification.deleteMany({}),
    ]);

    await User.create({
      fullName: 'Phase 11 Admin',
      email: 'p11admin@inventiq.test',
      password: 'Password@123',
      phone: '9876543210',
      role: 'admin',
      isActive: true,
    });
    await User.create({
      fullName: 'Phase 11 Staff',
      email: 'p11staff@inventiq.test',
      password: 'Password@123',
      phone: '9876543211',
      role: 'staff',
      isActive: true,
    });

    const loginAdmin = await request(app).post('/api/auth/login').send({
      email: 'p11admin@inventiq.test',
      password: 'Password@123',
    });
    adminToken = loginAdmin.body.data.token;

    const loginStaff = await request(app).post('/api/auth/login').send({
      email: 'p11staff@inventiq.test',
      password: 'Password@123',
    });
    staffToken = loginStaff.body.data.token;

    const { resolveLegacyCompanyId } = require('../src/utils/legacyTenantBridge');
    const testCompanyId = await resolveLegacyCompanyId({ allowAutoTestCompany: true });

    cat = await Category.create({ companyId: testCompanyId, categoryName: 'Audio', isActive: true });
    sup = await Supplier.create({
      companyId: testCompanyId,
      supplierName: 'SoundCorp India',
      contactPerson: 'Vikram Patel',
      phone: '9876543210',
      email: 'vikram@soundcorp.test',
      address: '100 Market St, Mumbai',
      isActive: true,
    });
  });

  it('generates valid OOXML .xlsx buffers verified by independent ZIP+XML parsing (data, special chars, empty)', async () => {
    const buf = generateXlsxBuffer({
      sheetName: 'Sales/Report:2026*',
      headers: ['Invoice', 'Customer & Notes', 'Total'],
      rows: [
        ['INV-1', 'Riya & Co <VIP>', 2499.5],
        ['INV-2', '=CMD("calc")', 0],
      ],
    });
    const entries = parseZipEntries(buf);
    expect(Object.keys(entries)).toEqual([
      '[Content_Types].xml',
      '_rels/.rels',
      'xl/workbook.xml',
      'xl/_rels/workbook.xml.rels',
      'xl/worksheets/sheet1.xml',
    ]);
    expect(entries['xl/workbook.xml']).toContain('name="SalesReport2026"');
    const sheet = entries['xl/worksheets/sheet1.xml'];
    expect(sheet).toContain('<c r="A1" t="inlineStr"><is><t>Invoice</t></is></c>');
    expect(sheet).toContain('Riya &amp; Co &lt;VIP&gt;');
    expect(sheet).toContain('&apos;=CMD(&quot;calc&quot;)');
    expect(sheet).toContain('<c r="C2"><v>2499.5</v></c>');
    expect(sheet).toContain('<c r="C3"><v>0</v></c>');

    // Empty report validity
    const emptyBuf = generateXlsxBuffer({
      sheetName: 'EmptySheet',
      headers: ['ColA', 'ColB'],
      rows: [],
    });
    const emptyEntries = parseZipEntries(emptyBuf);
    expect(emptyEntries['xl/worksheets/sheet1.xml']).toContain('<row r="1">');
    expect(emptyEntries['xl/worksheets/sheet1.xml']).not.toContain('<row r="2">');

    // HTTP export endpoint returns valid parseable .xlsx
    const res = await request(app)
      .get('/api/reports/export?reportType=inventory&format=xlsx')
      .set('Authorization', `Bearer ${adminToken}`)
      .buffer(true)
      .parse((resp, cb) => {
        const chunks = [];
        resp.on('data', (c) => chunks.push(c));
        resp.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    expect(res.status).toBe(200);
    const httpEntries = parseZipEntries(res.body);
    expect(httpEntries['xl/workbook.xml']).toContain('name="inventory"');
    expect(httpEntries['xl/worksheets/sheet1.xml']).toContain('<row r="1">');
  });

  it('reconciles full inventory lifecycle (Opening -> Purchase -> Sale -> Adjustment -> Cancel) and syncs low-stock notifications', async () => {
    // 1. Opening Stock = 10, minimumStock = 10 -> triggers Low Stock alert immediately or on sale
    const prodRes = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        productName: 'Studio Mic Pro',
        sku: 'MIC-PRO-11',
        category: cat._id.toString(),
        supplier: sup._id.toString(),
        purchasePrice: 1200,
        sellingPrice: 2000,
        stockQuantity: 10,
        minimumStock: 10,
        unit: 'pcs',
      });
    expect(prodRes.status).toBe(201);
    const productId = prodRes.body.data.product._id;

    // 2. Purchase +15 => Stock = 25
    const purRes = await request(app)
      .post('/api/purchases')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        supplier: sup._id.toString(),
        items: [{ product: productId, quantity: 15, purchasePrice: 1200 }],
        paymentStatus: 'paid',
        paidAmount: 18000,
      });
    expect(purRes.status).toBe(201);
    let updated = await Product.findById(productId);
    expect(updated.stockQuantity).toBe(25);

    // 3. Sale -18 => Stock = 7 (<= minimumStock 10 -> unread Low Stock Alert created)
    const saleRes = await request(app)
      .post('/api/sales')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        items: [{ product: productId, quantity: 18 }],
        paymentMethod: 'cash',
        paymentStatus: 'paid',
        paidAmount: 36000,
        cashTendered: 36000,
      });
    expect(saleRes.status).toBe(201);
    const saleId = saleRes.body.data.sale._id;
    updated = await Product.findById(productId);
    expect(updated.stockQuantity).toBe(7);

    let unreadAlerts = await Notification.find({
      module: 'products',
      isRead: false,
      title: 'Low Stock Alert: Studio Mic Pro',
    });
    expect(unreadAlerts.length).toBe(1);

    // 4. Manual Adjustment +5 => Stock = 12 (> minimumStock 10 -> auto-resolves Low Stock Alert)
    const adjRes = await request(app)
      .post(`/api/products/${productId}/adjust-stock`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ quantityChange: 5, reason: 'Found extra box in store' });
    expect(adjRes.status).toBe(200);
    updated = await Product.findById(productId);
    expect(updated.stockQuantity).toBe(12);

    unreadAlerts = await Notification.find({
      module: 'products',
      isRead: false,
      title: { $in: ['Low Stock Alert: Studio Mic Pro', 'Out of Stock: Studio Mic Pro'] },
    });
    expect(unreadAlerts.length).toBe(0);

    // 5. Cancel Sale (+18) => Stock = 30
    const cancelRes = await request(app)
      .post(`/api/sales/${saleId}/cancel`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Customer returned order' });
    expect(cancelRes.status).toBe(200);

    updated = await Product.findById(productId);
    expect(updated.stockQuantity).toBe(30);

    // 6. Ledger reconciliation: sum of all InventoryLog quantityChange === final stockQuantity (30)
    const logs = await InventoryLog.find({ product: productId }).sort({ createdAt: 1 });
    expect(logs.length).toBe(5);
    const ledgerSum = logs.reduce((acc, log) => acc + log.quantityChange, 0);
    expect(ledgerSum).toBe(30);
    expect(logs.map((l) => l.type)).toEqual([
      'opening_stock',
      'purchase_in',
      'sale_out',
      'manual_adjustment',
      'sale_cancellation',
    ]);
  });

  it('enforces strict purchase payment validation and partial -> paid completion', async () => {
    const prod = await Product.create({
      companyId: cat.companyId,
      productName: 'USB-C Hub',
      sku: 'HUB-11',
      category: cat._id,
      supplier: sup._id,
      purchasePrice: 500,
      sellingPrice: 900,
      stockQuantity: 10,
      minimumStock: 2,
      unit: 'pcs',
    });

    // Reject paid with mismatched paidAmount
    const badPaid = await request(app)
      .post('/api/purchases')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        supplier: sup._id.toString(),
        items: [{ product: prod._id.toString(), quantity: 4, purchasePrice: 500 }],
        paymentStatus: 'paid',
        paidAmount: 1000,
      });
    expect(badPaid.status).toBe(400);

    // Reject pending with non-zero paidAmount
    const badPending = await request(app)
      .post('/api/purchases')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        supplier: sup._id.toString(),
        items: [{ product: prod._id.toString(), quantity: 4, purchasePrice: 500 }],
        paymentStatus: 'pending',
        paidAmount: 500,
      });
    expect(badPending.status).toBe(400);

    // Reject partial with paidAmount >= totalAmount
    const badPartial = await request(app)
      .post('/api/purchases')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        supplier: sup._id.toString(),
        items: [{ product: prod._id.toString(), quantity: 4, purchasePrice: 500 }],
        paymentStatus: 'partial',
        paidAmount: 2000,
      });
    expect(badPartial.status).toBe(400);

    // Valid partial purchase (2000 total, 800 paid -> 1200 outstanding)
    const okPartial = await request(app)
      .post('/api/purchases')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        supplier: sup._id.toString(),
        items: [{ product: prod._id.toString(), quantity: 4, purchasePrice: 500 }],
        paymentStatus: 'partial',
        paidAmount: 800,
      });
    expect(okPartial.status).toBe(201);
    const purId = okPartial.body.data.purchase._id;

    // Complete payment via recordPurchasePayment
    const payRes = await request(app)
      .post(`/api/purchases/${purId}/payments`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ amount: 1200, paymentMethod: 'upi' });
    expect(payRes.status).toBe(200);
    expect(payRes.body.data.purchase.paymentStatus).toBe('paid');
    expect(payRes.body.data.purchase.paidAmount).toBe(2000);
  });

  it('prevents staff RBAC nested leaks in low-stock notifications endpoint', async () => {
    await Product.create({
      companyId: cat.companyId,
      productName: 'Low Stock Cable',
      sku: 'CBL-11',
      category: cat._id,
      supplier: sup._id,
      purchasePrice: 99,
      sellingPrice: 199,
      stockQuantity: 1,
      minimumStock: 5,
      unit: 'pcs',
    });

    const staffRes = await request(app)
      .get('/api/notifications/low-stock')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(staffRes.status).toBe(200);
    const lowList = staffRes.body.data.lowStockProducts;
    expect(lowList.length).toBe(1);
    expect(lowList[0].purchasePrice).toBeUndefined();
    expect(lowList[0].supplier?.supplierName).toBe('SoundCorp India');
    expect(lowList[0].supplier?.contactPerson).toBeUndefined();
    expect(lowList[0].supplier?.phone).toBeUndefined();
    expect(lowList[0].supplier?.email).toBeUndefined();
  });
});
