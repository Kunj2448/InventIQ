import { describe, it, expect, beforeEach, afterEach } from 'vitest';
const { loadEnvConfig } = require('../src/config/env');
const { connectDB, resolveAppEnv, resolveEffectiveDbName } = require('../src/config/db');
const seedUsers = require('../src/utils/seedUsers');
const fixtures = require('../src/fixtures/v3SyntheticFixtures');

describe('InventIQ 3.0 Phase 2 Database & Environment Isolation Guards', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...originalEnv };
    delete process.env.APP_ENV;
    delete process.env.MONGODB_DB_NAME;
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it('rejects conflicting database names between MONGODB_URI and MONGODB_DB_NAME', () => {
    process.env.NODE_ENV = 'development';
    process.env.APP_ENV = 'development';
    process.env.MONGODB_URI = 'mongodb://127.0.0.1:27019/inventiq_v3_dev?replicaSet=rs0';
    process.env.MONGODB_DB_NAME = 'inventiq_other';
    process.env.JWT_SECRET = 'dev_secret_for_testing_isolation_only_32chars';

    expect(() => loadEnvConfig()).toThrow(/Conflicting database configuration/i);
  });

  it('prevents development, test, and staging from targeting production inventiq database', () => {
    process.env.JWT_SECRET = 'dev_secret_for_testing_isolation_only_32chars';

    // Development targeting production 'inventiq' via URI
    process.env.NODE_ENV = 'development';
    process.env.APP_ENV = 'development';
    process.env.MONGODB_URI = 'mongodb://127.0.0.1:27019/inventiq?replicaSet=rs0';
    expect(() => loadEnvConfig()).toThrow(/production database "inventiq"/i);

    // Development targeting production 'inventiq' via MONGODB_DB_NAME
    process.env.MONGODB_URI = 'mongodb://127.0.0.1:27019/?replicaSet=rs0';
    process.env.MONGODB_DB_NAME = 'inventiq';
    expect(() => loadEnvConfig()).toThrow(/production database "inventiq"/i);

    // Test targeting 'inventiq'
    delete process.env.MONGODB_DB_NAME;
    process.env.NODE_ENV = 'test';
    process.env.APP_ENV = 'test';
    process.env.MONGODB_TEST_URI = 'mongodb://127.0.0.1:27018/inventiq?replicaSet=rs0';
    expect(() => loadEnvConfig()).toThrow(/production database "inventiq"/i);

    // Staging targeting 'inventiq'
    process.env.NODE_ENV = 'production';
    process.env.APP_ENV = 'staging';
    process.env.MONGODB_URI = 'mongodb+srv://cluster.example/inventiq?retryWrites=true';
    process.env.CLIENT_URL = 'https://staging.inventiq.test';
    expect(() => loadEnvConfig()).toThrow(/production database "inventiq"/i);
  });

  it('prevents using production inventiq_app credentials outside live production', () => {
    process.env.NODE_ENV = 'production';
    process.env.APP_ENV = 'staging';
    const prodDbUser = 'inventiq_' + 'app';
    process.env.MONGODB_URI = `mongodb+srv://${prodDbUser}@cluster.example/inventiq_v3_staging`;
    process.env.JWT_SECRET = 'staging_secret_at_least_32_characters_long_xx';
    process.env.CLIENT_URL = 'https://staging.inventiq.test';

    expect(() => loadEnvConfig()).toThrow(/inventiq_app/i);
  });

  it('rejects non-test databases in test mode and invalid APP_ENV / NODE_ENV combinations', () => {
    process.env.JWT_SECRET = 'test_secret_at_least_32_characters_long_xx';
    process.env.NODE_ENV = 'test';
    process.env.APP_ENV = 'test';
    process.env.MONGODB_TEST_URI = 'mongodb://127.0.0.1:27018/inventiq_v3_dev?replicaSet=rs0';
    expect(() => loadEnvConfig()).toThrow(/non-test database/i);

    expect(() => resolveAppEnv('test', 'staging')).toThrow(/Conflicting environment/i);
    expect(() => resolveAppEnv('production', 'test')).toThrow(/requires NODE_ENV="test"/i);
    expect(() => resolveAppEnv('development', 'production')).toThrow(/requires NODE_ENV="production"/i);
    expect(() => resolveAppEnv('development', 'unknown_env')).toThrow(/Invalid APP_ENV/i);
  });

  it('resolves isolated database names cleanly across development, test, staging, and production', () => {
    process.env.JWT_SECRET = 'a_very_strong_random_secret_with_more_than_32_characters';

    // Development -> inventiq_v3_dev
    process.env.NODE_ENV = 'development';
    process.env.APP_ENV = 'development';
    process.env.MONGODB_URI = 'mongodb://127.0.0.1:27019/inventiq_v3_dev?replicaSet=rs0';
    expect(loadEnvConfig().mongoDbName).toBe('inventiq_v3_dev');

    // Test -> inventiq_v3_test
    process.env.NODE_ENV = 'test';
    process.env.APP_ENV = 'test';
    process.env.MONGODB_TEST_URI = 'mongodb://127.0.0.1:27018/inventiq_v3_test?replicaSet=rs0';
    expect(loadEnvConfig().mongoDbName).toBe('inventiq_v3_test');

    // Staging -> inventiq_v3_staging (with production NODE_ENV for HTTPS/cookie behavior)
    process.env.NODE_ENV = 'production';
    process.env.APP_ENV = 'staging';
    process.env.MONGODB_URI = 'mongodb+srv://cluster.example/inventiq_v3_staging';
    process.env.CLIENT_URL = 'https://staging.inventiq.test';
    process.env.MFA_ENCRYPTION_KEY = 'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90';
    const stagingCfg = loadEnvConfig();
    expect(stagingCfg.mongoDbName).toBe('inventiq_v3_staging');
    expect(stagingCfg.isStaging).toBe(true);
    expect(stagingCfg.isLiveProduction).toBe(false);

    // Production -> inventiq
    process.env.APP_ENV = 'production';
    process.env.MONGODB_URI = 'mongodb+srv://cluster.example/inventiq';
    process.env.CLIENT_URL = 'https://inventiq-5gk1.onrender.com';
    const prodCfg = loadEnvConfig();
    expect(prodCfg.mongoDbName).toBe('inventiq');
    expect(prodCfg.isLiveProduction).toBe(true);
  });

  it('connectDB fails fast if non-production attempts to connect to inventiq and seedUsers blocks staging/prod', async () => {
    process.env.NODE_ENV = 'development';
    process.env.APP_ENV = 'development';
    await expect(connectDB('mongodb://127.0.0.1:27019/inventiq?replicaSet=rs0')).rejects.toThrow(
      /production database "inventiq"/i
    );

    process.env.NODE_ENV = 'production';
    process.env.APP_ENV = 'staging';
    await expect(seedUsers()).rejects.toThrow(/disabled in production and staging/i);

    expect(
      resolveEffectiveDbName({ uri: 'mongodb://127.0.0.1:27019/', dbNameOverride: '', appEnv: 'development' }).dbName
    ).toBe('inventiq_v3_dev');
  });

  it('provides synthetic multi-tenant fixtures with zero production data or secrets', () => {
    expect(fixtures.SYNTHETIC_COMPANIES.companyA.slug).toBe('apex-retail-electronics');
    expect(fixtures.SYNTHETIC_COMPANIES.companyB.slug).toBe('nova-gadgets-supply');
    expect(fixtures.SYNTHETIC_PRODUCTS.companyA[0].sku).toBe(fixtures.SYNTHETIC_PRODUCTS.companyB[0].sku);
    expect(fixtures.SYNTHETIC_USERS.unconnectedStaff.companyKey).toBeNull();
    expect(JSON.stringify(fixtures)).not.toMatch(/shree|vaghanikunj|admin@inventiq\.com|staff@inventiq\.com/i);
  });
});
