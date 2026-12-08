import { describe, it, expect, beforeEach, afterEach } from 'vitest';
const { loadEnvConfig } = require('../src/config/env');

describe('Environment Configuration Validation', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...originalEnv };
    delete process.env.APP_ENV;
    delete process.env.MONGODB_DB_NAME;
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it('fails fast when JWT_SECRET is missing', () => {
    process.env.NODE_ENV = 'development';
    process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/inventiq_dev';
    delete process.env.JWT_SECRET;

    expect(() => loadEnvConfig()).toThrow(/JWT_SECRET is required/i);
  });

  it('rejects localhost MONGODB_URI in production', () => {
    process.env.NODE_ENV = 'production';
    process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/inventiq';
    process.env.JWT_SECRET = 'a_very_strong_random_secret_with_more_than_32_characters';
    process.env.CLIENT_URL = 'https://inventiq.example.com';

    expect(() => loadEnvConfig()).toThrow(/cannot point to localhost/i);
  });

  it('rejects short or placeholder JWT_SECRET in production', () => {
    process.env.NODE_ENV = 'production';
    process.env.MONGODB_URI = 'mongodb+srv://user:pass@cluster0.mongodb.net/inventiq';
    process.env.JWT_SECRET = 'short_secret';
    process.env.CLIENT_URL = 'https://inventiq.example.com';

    expect(() => loadEnvConfig()).toThrow(/at least 32 characters/i);
  });

  it('rejects Atlas mongodb+srv URI in test mode', () => {
    process.env.NODE_ENV = 'test';
    process.env.MONGODB_TEST_URI = 'mongodb+srv://user:pass@cluster0.mongodb.net/inventiq';
    process.env.JWT_SECRET = 'test_secret_1234567890';

    expect(() => loadEnvConfig()).toThrow(/Refuses to run against an Atlas/i);
  });
});
