import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import crypto from 'crypto';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const { createApp } = require('../src/app');
const { loadEnvConfig } = require('../src/config/env');
const {
  resolveMfaEncryptionKey,
  encryptMfaSecret,
  decryptMfaSecret,
} = require('../src/utils/mfaCrypto');
const {
  isProductionTarget,
  validateSuperAdminPassword,
  provisionSuperAdmin,
} = require('../src/scripts/seedSuperAdmin');
const { resetSuperAdminMfa } = require('../src/scripts/resetSuperAdminMfa');
const User = require('../src/models/User');
const Session = require('../src/models/Session');
const PlatformAuditLog = require('../src/models/PlatformAuditLog');

describe('InventIQ 3.0 — Audit Fix Phase 3 Regression Suite', () => {
  const originalEnv = { ...process.env };
  const validHexKey = 'f0e1d2c3b4a5968778695a4b3c2d1e0ff0e1d2c3b4a5968778695a4b3c2d1e0f';
  const validBase64Key = crypto.randomBytes(32).toString('base64');
  let app;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.APP_ENV = 'test';
    process.env.INVENTIQ_RUNTIME_ARCHITECTURE = 'v3';
    process.env.JWT_SECRET = 'phase3-test-jwt-secret-key-at-least-32-chars!!';
    process.env.JWT_REFRESH_SECRET = 'phase3-test-refresh-secret-min-32-chars!';
    process.env.MONGODB_URI = 'mongodb://127.0.0.1:27018/inventiq_v3_test?replicaSet=rs0';
    process.env.MONGODB_TEST_URI = 'mongodb://127.0.0.1:27018/inventiq_v3_test?replicaSet=rs0';
    process.env.MFA_ENCRYPTION_KEY = validHexKey;
    await mongoose.connect(process.env.MONGODB_TEST_URI);
    await User.syncIndexes();
    app = createApp();
  });

  afterEach(async () => {
    process.env = { ...originalEnv };
    process.env.NODE_ENV = 'test';
    process.env.APP_ENV = 'test';
    process.env.INVENTIQ_RUNTIME_ARCHITECTURE = 'v3';
    process.env.JWT_SECRET = 'phase3-test-jwt-secret-key-at-least-32-chars!!';
    process.env.JWT_REFRESH_SECRET = 'phase3-test-refresh-secret-min-32-chars!';
    process.env.MONGODB_URI = 'mongodb://127.0.0.1:27018/inventiq_v3_test?replicaSet=rs0';
    process.env.MONGODB_TEST_URI = 'mongodb://127.0.0.1:27018/inventiq_v3_test?replicaSet=rs0';
    process.env.MFA_ENCRYPTION_KEY = validHexKey;
    await Promise.all([
      User.deleteMany({}),
      Session.deleteMany({}),
      PlatformAuditLog.deleteMany({}),
    ]);
  });

  afterAll(async () => {
    process.env = originalEnv;
    await mongoose.disconnect();
  });

  describe('1. MFA_ENCRYPTION_KEY startup validation & crypto preservation', () => {
    it('rejects missing, malformed, placeholder, and JWT_SECRET-identical MFA_ENCRYPTION_KEY in production and staging', () => {
      for (const appEnv of ['production', 'staging']) {
        process.env.NODE_ENV = 'production';
        process.env.APP_ENV = appEnv;
        process.env.MONGODB_URI = `mongodb+srv://cluster.example/inventiq_v3_${appEnv}`;
        process.env.JWT_SECRET = 'a_very_strong_random_jwt_secret_exceeding_32_characters';
        process.env.CLIENT_URL = 'https://inventiq.example.com';

        delete process.env.MFA_ENCRYPTION_KEY;
        expect(() => loadEnvConfig()).toThrow(/MFA_ENCRYPTION_KEY is required/i);

        process.env.MFA_ENCRYPTION_KEY = '0'.repeat(64);
        expect(() => loadEnvConfig()).toThrow(/placeholder|repeated/i);

        process.env.MFA_ENCRYPTION_KEY = 'short_key';
        expect(() => loadEnvConfig()).toThrow(/64 hex chars or 44 base64 chars/i);

        process.env.JWT_SECRET = validHexKey;
        process.env.MFA_ENCRYPTION_KEY = validHexKey;
        expect(() => loadEnvConfig()).toThrow(/independent from JWT_SECRET/i);
      }
    });

    it('accepts valid 64-hex and 44-base64 32-byte keys and preserves encrypted MFA roundtrip', () => {
      process.env.NODE_ENV = 'production';
      process.env.NODE_ENV = 'production';
      process.env.APP_ENV = 'production';
      process.env.MONGODB_URI = 'mongodb+srv://cluster.example/inventiq_v3';
      process.env.JWT_SECRET = 'a_very_strong_random_jwt_secret_exceeding_32_characters';
      process.env.CLIENT_URL = 'https://inventiq.example.com';

      process.env.MFA_ENCRYPTION_KEY = validHexKey;
      const prodCfgHex = loadEnvConfig();
      expect(prodCfgHex.isLiveProduction).toBe(true);
      expect(resolveMfaEncryptionKey().length).toBe(32);

      const encrypted = encryptMfaSecret('JBSWY3DPEHPK3PXP');
      expect(decryptMfaSecret(encrypted)).toBe('JBSWY3DPEHPK3PXP');

      process.env.MFA_ENCRYPTION_KEY = validBase64Key;
      const prodCfgB64 = loadEnvConfig();
      expect(prodCfgB64.isLiveProduction).toBe(true);
      expect(resolveMfaEncryptionKey().length).toBe(32);
    });
  });

  describe('2. Super Admin CLI guardrails, 8-char password policy, and MFA reset', () => {
    it('identifies production targets and blocks unconfirmed production provisioning/reset', async () => {
      expect(isProductionTarget('production', 'inventiq_v3_dev')).toBe(true);
      expect(isProductionTarget('development', 'inventiq')).toBe(true);
      expect(isProductionTarget('development', 'inventiq_v3')).toBe(true);
      expect(isProductionTarget('development', 'inventiq_v3_dev')).toBe(false);

      process.env.NODE_ENV = 'production';
      process.env.APP_ENV = 'production';
      process.env.MONGODB_URI = 'mongodb+srv://cluster.example/inventiq_v3';

      await expect(
        provisionSuperAdmin({
          fullName: 'Owner',
          email: 'owner@inventiq.test',
          password: 'OwnerPass8',
          confirmPassword: 'OwnerPass8',
          allowProduction: false,
        })
      ).rejects.toThrow(/--confirm-production/i);

      await expect(
        resetSuperAdminMfa({
          ownerEmail: 'owner@inventiq.test',
          allowProduction: false,
        })
      ).rejects.toThrow(/--confirm-production/i);
    });

    it('enforces 8-char min / 72-byte max password policy and provisions singleton Super Admin with emailVerifiedAt: null', async () => {
      expect(() => validateSuperAdminPassword('Short7!')).toThrow(/at least 8 characters/i);
      expect(() => validateSuperAdminPassword('A'.repeat(73))).toThrow(/72 UTF-8 bytes/i);
      expect(() => validateSuperAdminPassword('aaaaaaaa')).toThrow(/repeated character/i);
      expect(() => validateSuperAdminPassword('Owner8ch')).not.toThrow();

      const created = await provisionSuperAdmin({
        fullName: 'Platform Owner',
        email: 'owner.p3@inventiq.test',
        password: 'Owner8ch',
        confirmPassword: 'Owner8ch',
      });

      expect(created.email).toBe('owner.p3@inventiq.test');
      expect(created.enrollmentToken).toHaveLength(64);

      const saved = await User.findById(created.id).lean();
      expect(saved.platformRole).toBe('super_admin');
      expect(saved.emailVerifiedAt).toBeNull();
      expect(saved.mfaEnabled).toBe(false);

      // Duplicate provisioning fails closed
      await expect(
        provisionSuperAdmin({
          fullName: 'Second Owner',
          email: 'owner2.p3@inventiq.test',
          password: 'Owner8ch',
          confirmPassword: 'Owner8ch',
        })
      ).rejects.toThrow(/already exists/i);
    });

    it('rejects concurrent Super Admin provisioning attempts and resets MFA + revokes sessions safely', async () => {
      const results = await Promise.allSettled([
        provisionSuperAdmin({
          fullName: 'Owner A',
          email: 'ownera@inventiq.test',
          password: 'OwnerPass8A',
          confirmPassword: 'OwnerPass8A',
        }),
        provisionSuperAdmin({
          fullName: 'Owner B',
          email: 'ownerb@inventiq.test',
          password: 'OwnerPass8B',
          confirmPassword: 'OwnerPass8B',
        }),
      ]);

      const fulfilled = results.filter((r) => r.status === 'fulfilled');
      expect(fulfilled.length).toBe(1);
      const ownerId = fulfilled[0].value.id;
      const ownerEmail = fulfilled[0].value.email;

      await Session.create({
        user: ownerId,
        refreshTokenHash: crypto.randomBytes(32).toString('hex'),
        expiresAt: new Date(Date.now() + 3600_000),
        maxExpiresAt: new Date(Date.now() + 7 * 24 * 3600_000),
      });

      await expect(resetSuperAdminMfa({ ownerEmail: 'unknown@inventiq.test' })).rejects.toThrow(
        /Designated Super Admin account not found/i
      );

      const resetRes = await resetSuperAdminMfa({ ownerEmail });
      expect(resetRes.reset).toBe(true);
      expect(resetRes.revokedSessions).toBe(1);

      const activeSessions = await Session.countDocuments({ user: ownerId, revokedAt: null });
      expect(activeSessions).toBe(0);
    });
  });

  describe('3. Maintenance write-freeze blocks all mutations including /platform/*', () => {
    it('blocks business, auth registration, and platform mutations with 503 while preserving health and logout', async () => {
      process.env.MAINTENANCE_WRITE_FREEZE = 'true';

      const healthRes = await request(app).get('/api/health');
      expect(healthRes.status).toBe(200);

      const readyRes = await request(app).get('/api/health/ready');
      expect(readyRes.status).toBe(200);

      const platformSuspendRes = await request(app)
        .post('/api/platform/companies/000000000000000000000000/suspend')
        .send({ reason: 'test' });
      expect(platformSuspendRes.status).toBe(503);
      expect(platformSuspendRes.headers['retry-after']).toBe('300');
      expect(platformSuspendRes.body.code).toBe('MAINTENANCE_MODE');

      const platformSettingsRes = await request(app)
        .patch('/api/platform/settings')
        .send({ maintenanceBanner: 'test' });
      expect(platformSettingsRes.status).toBe(503);
      expect(platformSettingsRes.body.code).toBe('MAINTENANCE_MODE');

      const salesRes = await request(app).post('/api/sales').send({});
      expect(salesRes.status).toBe(503);

      const logoutRes = await request(app).post('/api/auth/logout');
      expect(logoutRes.status).not.toBe(503);
    });
  });

  describe('4. Email-free production configuration', () => {
    it('loads production config without any email environment variables', () => {
      process.env.NODE_ENV = 'production';
      process.env.APP_ENV = 'production';
      process.env.MONGODB_URI = 'mongodb+srv://inventiq_app:pass@cluster.mongodb.net/inventiq_v3?retryWrites=true&w=majority';
      process.env.JWT_SECRET = 'prod-strong-jwt-secret-at-least-32-characters-long';
      process.env.MFA_ENCRYPTION_KEY = validHexKey;
      process.env.CLIENT_URL = 'https://inventiq-5gk1.onrender.com';
      delete process.env.EMAIL_TRANSPORT;
      delete process.env.BREVO_API_KEY;
      delete process.env.EMAIL_FROM_ADDRESS;

      const cfg = loadEnvConfig();
      expect(cfg.isLiveProduction).toBe(true);
      expect(cfg.mongoDbName).toBe('inventiq_v3');
    });
  });
});
