import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
const request = require('supertest');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');

process.env.NODE_ENV = 'test';
process.env.MONGODB_TEST_URI =
  process.env.MONGODB_TEST_URI || 'mongodb://127.0.0.1:27018/inventiq_test?replicaSet=rs0';
process.env.JWT_SECRET = 'test_only_jwt_secret_for_automated_suite_32chars';
process.env.CLIENT_URL = 'https://app.inventiq.test';

const { loadEnvConfig } = require('../src/config/env');
const { connectDB, disconnectDB } = require('../src/config/db');
const { createApp } = require('../src/app');
const { resolveLegacyCompanyId } = require('../src/utils/legacyTenantBridge');

const User = require('../src/models/User');
const Category = require('../src/models/Category');
const Supplier = require('../src/models/Supplier');
const Product = require('../src/models/Product');
const Sale = require('../src/models/Sale');
const Setting = require('../src/models/Setting');
const Notification = require('../src/models/Notification');

let app;
let envConfig;
let adminUser;
let staffUser;
let otherStaffUser;
let disabledUser;
let adminToken;
let staffToken;
let testCategory;
let testSupplier;
let testProduct;
let staffSale;
let otherStaffSale;
let testCompanyId;

describe('InventIQ Security, Auth, RBAC & Lifecycle Integration Tests', () => {
  beforeAll(async () => {
    envConfig = loadEnvConfig();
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
      Setting.deleteMany({}),
      Notification.deleteMany({}),
    ]);

    testCompanyId = await resolveLegacyCompanyId({ allowAutoTestCompany: true });

    await Setting.create({
      companyId: testCompanyId,
      businessName: 'InventIQ Test Store',
      minPasswordLength: 8,
      maxLoginAttempts: 3,
      sessionTimeoutMinutes: 60,
    });

    adminUser = await User.create({
      fullName: 'Test Admin',
      email: 'admin@test.inventiq.local',
      password: 'AdminPassword123!',
      phone: '+1 555-000-0001',
      role: 'admin',
      isActive: true,
    });

    staffUser = await User.create({
      fullName: 'Test Staff',
      email: 'staff@test.inventiq.local',
      password: 'StaffPassword123!',
      phone: '+1 555-000-0002',
      role: 'staff',
      isActive: true,
      createdBy: adminUser._id,
    });

    otherStaffUser = await User.create({
      fullName: 'Other Staff',
      email: 'other@test.inventiq.local',
      password: 'OtherPassword123!',
      phone: '+1 555-000-0003',
      role: 'staff',
      isActive: true,
      createdBy: adminUser._id,
    });

    disabledUser = await User.create({
      fullName: 'Disabled Staff',
      email: 'disabled@test.inventiq.local',
      password: 'DisabledPassword123!',
      phone: '+1 555-000-0004',
      role: 'staff',
      isActive: false,
      createdBy: adminUser._id,
    });

    testCategory = await Category.create({
      companyId: testCompanyId,
      categoryName: 'Mobile Accessories',
      isActive: true,
    });

    testSupplier = await Supplier.create({
      companyId: testCompanyId,
      supplierName: 'Test Tech Supply',
      contactPerson: 'Jane Doe',
      email: 'supply@testtech.info',
      phone: '+1 555-111-2222',
      address: '123 Tech Park, Suite 100',
      isActive: true,
    });

    testProduct = await Product.create({
      companyId: testCompanyId,
      productName: 'USB-C Fast Charger',
      sku: 'SKU-TEST-001',
      category: testCategory._id,
      supplier: testSupplier._id,
      purchasePrice: 300,
      sellingPrice: 599,
      stockQuantity: 25,
      minimumStock: 5,
      isActive: true,
    });

    staffSale = await Sale.create({
      companyId: testCompanyId,
      invoiceNumber: 'INV-TEST-001',
      soldBy: staffUser._id,
      items: [
        {
          product: testProduct._id,
          quantity: 1,
          sellingPrice: 599,
          subtotal: 599,
        },
      ],
      totalAmount: 599,
      paymentMethod: 'cash',
      paymentStatus: 'paid',
    });

    otherStaffSale = await Sale.create({
      companyId: testCompanyId,
      invoiceNumber: 'INV-TEST-002',
      soldBy: otherStaffUser._id,
      items: [
        {
          product: testProduct._id,
          quantity: 2,
          sellingPrice: 599,
          subtotal: 1198,
        },
      ],
      totalAmount: 1198,
      paymentMethod: 'upi',
      paymentStatus: 'paid',
    });

    const adminLoginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@test.inventiq.local', password: 'AdminPassword123!' });
    adminToken = adminLoginRes.body.data.token;

    const staffLoginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'staff@test.inventiq.local', password: 'StaffPassword123!' });
    staffToken = staffLoginRes.body.data.token;
  });

  describe('Authentication', () => {
    it('allows Admin and Staff login and never exposes password hashes', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: 'admin@test.inventiq.local', password: 'AdminPassword123!' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.token).toBeTruthy();
      expect(res.body.data.user.role).toBe('admin');
      expect(res.body.data.user.password).toBeUndefined();
    });

    it('returns generic 401 for wrong password and non-existent user, and locks after maxLoginAttempts', async () => {
      const missingRes = await request(app)
        .post('/api/auth/login')
        .send({ email: 'nobody@test.inventiq.local', password: 'WrongPassword1!' });

      const wrongPassRes1 = await request(app)
        .post('/api/auth/login')
        .send({ email: 'staff@test.inventiq.local', password: 'WrongPassword1!' });

      expect(missingRes.status).toBe(401);
      expect(wrongPassRes1.status).toBe(401);
      expect(missingRes.body.message).toBe(wrongPassRes1.body.message);

      // 2nd and 3rd failed attempts trigger lockout (maxLoginAttempts = 3)
      await request(app)
        .post('/api/auth/login')
        .send({ email: 'staff@test.inventiq.local', password: 'WrongPassword1!' });
      await request(app)
        .post('/api/auth/login')
        .send({ email: 'staff@test.inventiq.local', password: 'WrongPassword1!' });

      const lockedRes = await request(app)
        .post('/api/auth/login')
        .send({ email: 'staff@test.inventiq.local', password: 'StaffPassword123!' });
      expect(lockedRes.status).toBe(423);
    });

    it('rejects unauthenticated registration, staff registration, and allows Admin registration', async () => {
      const unauthRes = await request(app).post('/api/auth/register').send({
        fullName: 'Hacker Admin',
        email: 'hacker@test.inventiq.local',
        password: 'Password123!',
        phone: '+1 555-999-0000',
        role: 'admin',
      });
      expect(unauthRes.status).toBe(401);

      const staffRegRes = await request(app)
        .post('/api/auth/register')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          fullName: 'Staff Trying Admin',
          email: 'escalate@test.inventiq.local',
          password: 'Password123!',
          phone: '+1 555-999-0001',
          role: 'admin',
        });
      expect(staffRegRes.status).toBe(403);

      const adminRegRes = await request(app)
        .post('/api/auth/register')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          fullName: 'New Staff Member',
          email: 'newstaff@test.inventiq.local',
          password: 'Password123!',
          phone: '+1 555-999-0002',
          role: 'staff',
        });
      expect(adminRegRes.status).toBe(201);
      expect(adminRegRes.body.data.user.role).toBe('staff');
    });

    it('rejects missing, invalid, expired tokens, and disabled accounts', async () => {
      const missingRes = await request(app).get('/api/auth/me');
      expect(missingRes.status).toBe(401);

      const invalidRes = await request(app)
        .get('/api/auth/me')
        .set('Authorization', 'Bearer invalid.jwt.token');
      expect(invalidRes.status).toBe(401);

      const expiredToken = jwt.sign(
        { id: adminUser._id.toString(), role: 'admin' },
        envConfig.jwtSecret,
        { expiresIn: -10 }
      );
      const expiredRes = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${expiredToken}`);
      expect(expiredRes.status).toBe(401);

      const disabledLogin = await request(app)
        .post('/api/auth/login')
        .send({ email: 'disabled@test.inventiq.local', password: 'DisabledPassword123!' });
      expect(disabledLogin.status).toBe(403);

      const generateToken = require('../src/utils/generateToken');
      const disabledToken = generateToken(disabledUser._id.toString(), 'staff', '1h');
      const disabledMe = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${disabledToken}`);
      expect(disabledMe.status).toBe(403);
    });
  });

  describe('Role-Based Access Control (RBAC) & Ownership', () => {
    it('blocks Staff from administrative and catalog mutation endpoints', async () => {
      const checks = [
        request(app).post('/api/products').set('Authorization', `Bearer ${staffToken}`).send({}),
        request(app).delete(`/api/products/${testProduct._id}`).set('Authorization', `Bearer ${staffToken}`),
        request(app).post('/api/categories').set('Authorization', `Bearer ${staffToken}`).send({ categoryName: 'X' }),
        request(app).get('/api/suppliers').set('Authorization', `Bearer ${staffToken}`),
        request(app).get('/api/purchases').set('Authorization', `Bearer ${staffToken}`),
        request(app).post('/api/purchases').set('Authorization', `Bearer ${staffToken}`).send({}),
        request(app).get('/api/reports/sales').set('Authorization', `Bearer ${staffToken}`),
        request(app).get('/api/staff').set('Authorization', `Bearer ${staffToken}`),
        request(app).put(`/api/staff/${staffUser._id}`).set('Authorization', `Bearer ${staffToken}`).send({ role: 'admin' }),
        request(app).get('/api/settings').set('Authorization', `Bearer ${staffToken}`),
        request(app).get('/api/activity-logs').set('Authorization', `Bearer ${staffToken}`),
        request(app).delete('/api/notifications/clear-all').set('Authorization', `Bearer ${staffToken}`),
        request(app).delete(`/api/sales/${staffSale._id}`).set('Authorization', `Bearer ${staffToken}`),
        request(app).put(`/api/sales/${staffSale._id}`).set('Authorization', `Bearer ${staffToken}`).send({}),
      ];

      const results = await Promise.all(checks);
      results.forEach((res) => {
        expect(res.status).toBe(403);
      });
    });

    it('allows Staff to read products/categories, create POS sales, and view only their own sales', async () => {
      const prodRes = await request(app)
        .get('/api/products')
        .set('Authorization', `Bearer ${staffToken}`);
      expect(prodRes.status).toBe(200);

      const catRes = await request(app)
        .get('/api/categories')
        .set('Authorization', `Bearer ${staffToken}`);
      expect(catRes.status).toBe(200);

      const createSaleRes = await request(app)
        .post('/api/sales')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          items: [{ product: testProduct._id.toString(), quantity: 2, sellingPrice: 599 }],
          paymentMethod: 'cash',
          paymentStatus: 'paid',
        });
      expect(createSaleRes.status).toBe(201);

      const listSalesRes = await request(app)
        .get('/api/sales')
        .set('Authorization', `Bearer ${staffToken}`);
      expect(listSalesRes.status).toBe(200);
      const ids = listSalesRes.body.data.sales.map((s) => s._id);
      expect(ids).toContain(staffSale._id.toString());
      expect(ids).not.toContain(otherStaffSale._id.toString());

      const otherSaleRes = await request(app)
        .get(`/api/sales/${otherStaffSale._id}`)
        .set('Authorization', `Bearer ${staffToken}`);
      expect(otherSaleRes.status).toBe(403);
    });
  });

  describe('Input Validation, Query Hardening, CORS & Health', () => {
    it('rejects invalid payloads and safely handles regex/pagination query parameters', async () => {
      const badLogin = await request(app)
        .post('/api/auth/login')
        .send({ email: 'not-an-email', password: '' });
      expect(badLogin.status).toBe(400);

      const badRegexSearch = await request(app)
        .get('/api/products?search=.*+?^${}()|[]\\&limit=5000')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(badRegexSearch.status).toBe(200);
      expect(badRegexSearch.body.data.pagination.limit).toBe(100);
    });

    it('enforces CORS allowlist for allowed vs disallowed origins', async () => {
      const allowedRes = await request(app)
        .get('/api/health/live')
        .set('Origin', 'https://app.inventiq.test');
      expect(allowedRes.status).toBe(200);
      expect(allowedRes.headers['access-control-allow-origin']).toBe('https://app.inventiq.test');

      const blockedRes = await request(app)
        .get('/api/health/live')
        .set('Origin', 'https://evil.attacker.com');
      expect(blockedRes.status).toBe(403);
    });

    it('reports health readiness accurately when DB is connected vs disconnected', async () => {
      const readyRes = await request(app).get('/api/health');
      expect(readyRes.status).toBe(200);
      expect(readyRes.body.database).toBe('Connected');

      await disconnectDB();
      const unreadyRes = await request(app).get('/api/health');
      expect(unreadyRes.status).toBe(503);
      expect(unreadyRes.body.database).toBe('Disconnected');

      const liveRes = await request(app).get('/api/health/live');
      expect(liveRes.status).toBe(200);

      await connectDB(envConfig.mongoUri);
    });
  });
});
