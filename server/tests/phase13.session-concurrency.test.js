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
const Session = require('../src/models/Session');
const Setting = require('../src/models/Setting');

function extractCookieValue(setCookies = [], name) {
  for (const raw of setCookies) {
    if (raw.startsWith(`${name}=`)) {
      return raw.split(';')[0].slice(name.length + 1);
    }
  }
  return null;
}

let app;

describe('InventIQ 2.0 Phase 13 Session Concurrency & Lifecycle Tests', () => {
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
      Session.deleteMany({}),
      Setting.deleteMany({}),
    ]);

    const { resolveLegacyCompanyId } = require('../src/utils/legacyTenantBridge');
    const testCompanyId = await resolveLegacyCompanyId({ allowAutoTestCompany: true });

    await Setting.create({
      companyId: testCompanyId,
      businessName: 'InventIQ Phase 13 Store',
      minPasswordLength: 8,
      maxLoginAttempts: 5,
      sessionTimeoutMinutes: 60,
      timeZone: 'Asia/Kolkata',
    });
  });

  it('coordinates concurrent multi-tab refresh requests cleanly without revoking the session', async () => {
    const user = await User.create({
      fullName: 'Tab User',
      email: 'tabs@inventiq.test',
      password: 'Password@123',
      phone: '9999980001',
      role: 'admin',
      isActive: true,
    });

    const loginRes = await request(app)
      .post('/api/auth/login')
      .set('Origin', 'https://app.inventiq.test')
      .send({ email: 'tabs@inventiq.test', password: 'Password@123' });

    const setCookies = loginRes.headers['set-cookie'] || [];
    const refreshCookie = extractCookieValue(setCookies, 'inventiq_refresh');
    const csrfCookie = extractCookieValue(setCookies, 'inventiq_csrf');

    // Simulate 3 concurrent tabs refreshing with the exact same refresh cookie
    const responses = await Promise.all([
      request(app)
        .post('/api/auth/refresh')
        .set('Origin', 'https://app.inventiq.test')
        .set('Cookie', [`inventiq_refresh=${refreshCookie}`, `inventiq_csrf=${csrfCookie}`])
        .set('X-CSRF-Token', csrfCookie),
      request(app)
        .post('/api/auth/refresh')
        .set('Origin', 'https://app.inventiq.test')
        .set('Cookie', [`inventiq_refresh=${refreshCookie}`, `inventiq_csrf=${csrfCookie}`])
        .set('X-CSRF-Token', csrfCookie),
      request(app)
        .post('/api/auth/refresh')
        .set('Origin', 'https://app.inventiq.test')
        .set('Cookie', [`inventiq_refresh=${refreshCookie}`, `inventiq_csrf=${csrfCookie}`])
        .set('X-CSRF-Token', csrfCookie),
    ]);

    expect(responses.every((r) => r.status === 200)).toBe(true);
    const activeSessions = await Session.countDocuments({ user: user._id, revokedAt: null });
    expect(activeSessions).toBe(1);
  });

  it('revokes all sessions when a rotated refresh token is replayed after the concurrent grace window', async () => {
    const user = await User.create({
      fullName: 'Replay User',
      email: 'replay@inventiq.test',
      password: 'Password@123',
      phone: '9999980002',
      role: 'admin',
      isActive: true,
    });

    const loginRes = await request(app)
      .post('/api/auth/login')
      .set('Origin', 'https://app.inventiq.test')
      .send({ email: 'replay@inventiq.test', password: 'Password@123' });

    const setCookies = loginRes.headers['set-cookie'] || [];
    const oldRefresh = extractCookieValue(setCookies, 'inventiq_refresh');
    const csrfCookie = extractCookieValue(setCookies, 'inventiq_csrf');

    // Rotate once legitimately
    const rotRes = await request(app)
      .post('/api/auth/refresh')
      .set('Origin', 'https://app.inventiq.test')
      .set('Cookie', [`inventiq_refresh=${oldRefresh}`, `inventiq_csrf=${csrfCookie}`])
      .set('X-CSRF-Token', csrfCookie);
    expect(rotRes.status).toBe(200);

    // Expire the 15s concurrent grace window in DB
    await Session.updateMany(
      { user: user._id },
      { $set: { previousTokenExpiresAt: new Date(Date.now() - 1000) } }
    );

    // Replay the stale refresh token -> 401 & entire session revoked
    const replayRes = await request(app)
      .post('/api/auth/refresh')
      .set('Origin', 'https://app.inventiq.test')
      .set('Cookie', [`inventiq_refresh=${oldRefresh}`, `inventiq_csrf=${csrfCookie}`])
      .set('X-CSRF-Token', csrfCookie);
    expect(replayRes.status).toBe(401);
    expect(await Session.countDocuments({ user: user._id, revokedAt: null })).toBe(0);
  });

  it('rejects sessions past absolute maxExpiresAt in protect and refresh without waiting for MongoDB TTL', async () => {
    const user = await User.create({
      fullName: 'MaxLife User',
      email: 'maxlife@inventiq.test',
      password: 'Password@123',
      phone: '9999980003',
      role: 'admin',
      isActive: true,
    });

    const loginRes = await request(app)
      .post('/api/auth/login')
      .set('Origin', 'https://app.inventiq.test')
      .send({ email: 'maxlife@inventiq.test', password: 'Password@123' });

    const setCookies = loginRes.headers['set-cookie'] || [];
    const accessCookie = extractCookieValue(setCookies, 'inventiq_access');
    const refreshCookie = extractCookieValue(setCookies, 'inventiq_refresh');
    const csrfCookie = extractCookieValue(setCookies, 'inventiq_csrf');

    // Set maxExpiresAt in the past while expiresAt is still in the future
    await Session.updateMany(
      { user: user._id },
      { $set: { maxExpiresAt: new Date(Date.now() - 5000) } }
    );

    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Cookie', [`inventiq_access=${accessCookie}`]);
    expect(meRes.status).toBe(401);

    const refRes = await request(app)
      .post('/api/auth/refresh')
      .set('Origin', 'https://app.inventiq.test')
      .set('Cookie', [`inventiq_refresh=${refreshCookie}`, `inventiq_csrf=${csrfCookie}`])
      .set('X-CSRF-Token', csrfCookie);
    expect(refRes.status).toBe(401);
  });
});
