import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const { createApp } = require('../src/app');

describe('InventIQ 3.0 Phase 23A — Maintenance Write-Freeze Safeguard', () => {
  let app;
  const origFreeze = process.env.MAINTENANCE_WRITE_FREEZE;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.INVENTIQ_RUNTIME_ARCHITECTURE = 'v3';
    process.env.JWT_SECRET = 'phase23a-test-jwt-secret-key-min-32-chars!!';
    process.env.JWT_REFRESH_SECRET = 'phase23a-test-refresh-secret-min-32-chars!';
    process.env.MONGODB_URI = 'mongodb://127.0.0.1:27018/inventiq_v3_test?replicaSet=rs0';
    await mongoose.connect(process.env.MONGODB_URI);
    app = createApp();
  });

  afterEach(() => {
    if (origFreeze === undefined) {
      delete process.env.MAINTENANCE_WRITE_FREEZE;
    } else {
      process.env.MAINTENANCE_WRITE_FREEZE = origFreeze;
    }
  });

  afterAll(async () => {
    await mongoose.disconnect();
  });

  it('1. blocks public registration and business write mutations with 503 MAINTENANCE_MODE when MAINTENANCE_WRITE_FREEZE=true', async () => {
    process.env.MAINTENANCE_WRITE_FREEZE = 'true';

    const regRes = await request(app)
      .post('/api/auth/register/company-admin')
      .send({ email: 'freeze@example.com' });
    expect(regRes.status).toBe(503);
    expect(regRes.body.code).toBe('MAINTENANCE_MODE');
    expect(regRes.headers['retry-after']).toBe('300');

    const saleRes = await request(app).post('/api/sales').send({});
    expect(saleRes.status).toBe(503);
    expect(saleRes.body.code).toBe('MAINTENANCE_MODE');

    const prodRes = await request(app).put('/api/products/123').send({});
    expect(prodRes.status).toBe(503);
    expect(prodRes.body.code).toBe('MAINTENANCE_MODE');
  });

  it('2. allows GET /api/health and POST /api/auth/logout during MAINTENANCE_WRITE_FREEZE=true', async () => {
    process.env.MAINTENANCE_WRITE_FREEZE = 'true';

    const healthRes = await request(app).get('/api/health');
    expect(healthRes.status).toBe(200);

    const logoutRes = await request(app).post('/api/auth/logout');
    expect(logoutRes.status).not.toBe(503);
  });
});
