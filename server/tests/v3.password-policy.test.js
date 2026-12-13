import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const { createApp } = require('../src/app');
const { User } = require('../src/models');
const {
  MIN_PASSWORD_LENGTH,
  MAX_PASSWORD_BYTES,
  validateCompanyAdminPassword,
} = require('../src/utils/passwordPolicy');
const { generateRecoveryCodes } = require('../src/utils/recoveryCodes');

let app;

describe('InventIQ 3.0 — 8-Character Password Policy & Compatibility', () => {
  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.JWT_SECRET = 'pw-policy-test-jwt-secret-min-32-chars!!';
    process.env.MONGODB_URI = 'mongodb://127.0.0.1:27018/inventiq_v3_test?replicaSet=rs0';
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(process.env.MONGODB_URI);
    }
    app = createApp();
  });

  beforeEach(async () => {
    const db = mongoose.connection.db;
    const cols = await db.listCollections().toArray();
    for (const c of cols) {
      await db.collection(c.name).deleteMany({});
    }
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

  it('enforces 8-char min, 72-byte max, and multibyte UTF-8 limits in validateCompanyAdminPassword', () => {
    expect(MIN_PASSWORD_LENGTH).toBe(8);
    expect(MAX_PASSWORD_BYTES).toBe(72);

    expect(validateCompanyAdminPassword('').valid).toBe(false);
    expect(validateCompanyAdminPassword('Abcdef7').valid).toBe(false); // 7 chars
    expect(validateCompanyAdminPassword('Abcdef8!').valid).toBe(true); // 8 chars
    expect(validateCompanyAdminPassword('Abcdefg9!').valid).toBe(true); // 9 chars
    expect(validateCompanyAdminPassword('StrongPass12!').valid).toBe(true); // 13 chars
    expect(validateCompanyAdminPassword('A'.repeat(72)).valid).toBe(false); // single repeated char
    expect(validateCompanyAdminPassword(`A${'b'.repeat(71)}`).valid).toBe(true); // 72 bytes
    expect(validateCompanyAdminPassword(`A${'b'.repeat(72)}`).valid).toBe(false); // 73 bytes

    // Multibyte UTF-8: '€' is 3 bytes. 24 * 3 = 72 bytes (valid); 25 * 3 = 75 bytes (rejected)
    expect(validateCompanyAdminPassword(`A${'€'.repeat(23)}bb`).valid).toBe(true); // 1 + 69 + 2 = 72 bytes
    expect(validateCompanyAdminPassword(`A${'€'.repeat(24)}`).valid).toBe(false); // 1 + 72 = 73 bytes
  });

  it('supports Company Admin & Staff registration, password change, and password recovery with 8-character passwords', async () => {
    // 7-char rejected
    const badReg = await request(app).post('/api/auth/register/staff').send({
      fullName: 'Short Pass',
      email: 'short7@example.com',
      password: 'Pass12!',
      confirmPassword: 'Pass12!',
      termsAccepted: true,
    });
    expect(badReg.status).toBe(400);

    // Mismatch rejected
    const mismatchReg = await request(app).post('/api/auth/register/staff').send({
      fullName: 'Mismatch Pass',
      email: 'mismatch@example.com',
      password: 'Pass123!',
      confirmPassword: 'Pass124!',
      termsAccepted: true,
    });
    expect(mismatchReg.status).toBe(400);

    // 8-char Staff registration accepted
    const pass8 = 'Staff8!a';
    const goodStaff = await request(app).post('/api/auth/register/staff').send({
      fullName: 'Staff Eight',
      email: 'staff8@example.com',
      password: pass8,
      confirmPassword: pass8,
      termsAccepted: true,
    });
    expect(goodStaff.status).toBe(201);
    const recoveryCode = goodStaff.body.data.recoveryCodes[0];

    // Login with 8-char password
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'staff8@example.com', password: pass8 });
    expect(loginRes.status).toBe(200);
    const cookies = loginRes.headers['set-cookie'];
    const csrfToken = loginRes.body.data.csrfToken;

    // Change password to another 8-char password
    const pass8New = 'New8Chr!';
    const chgRes = await request(app)
      .post('/api/account/change-password')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrfToken)
      .send({
        currentPassword: pass8,
        newPassword: pass8New,
        confirmPassword: pass8New,
      });
    expect(chgRes.status).toBe(200);

    // Recover password to a third 8-char password
    const pass8Rec = 'Rec8Chr!';
    const recRes = await request(app).post('/api/auth/recover-password').send({
      email: 'staff8@example.com',
      recoveryCode,
      newPassword: pass8Rec,
      confirmPassword: pass8Rec,
    });
    expect(recRes.status).toBe(200);

    // Login with recovered 8-char password
    const relogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'staff8@example.com', password: pass8Rec });
    expect(relogin.status).toBe(200);
  });

  it('supports Super Admin with 8-char password while preserving mandatory MFA & existing 12+ char account compatibility', async () => {
    const legacyLongPass = 'ExistingStrong12+Pass!';
    await User.create({
      fullName: 'Legacy Long User',
      email: 'legacy12@example.com',
      phone: '+91 90000 00010',
      password: legacyLongPass,
      platformRole: 'user',
      accountType: 'staff',
      role: 'staff',
      status: 'active',
      isActive: true,
    });

    const loginLegacy = await request(app)
      .post('/api/auth/login')
      .send({ email: 'legacy12@example.com', password: legacyLongPass });
    expect(loginLegacy.status).toBe(200);

    // Super Admin with 8-char password still enforces MFA
    const ownerPass8 = 'Owner8!a';
    const { hashedCodes } = generateRecoveryCodes(8);
    await User.create({
      fullName: 'Owner Eight',
      email: 'owner8@inventiq.test',
      phone: '+91 90000 00011',
      password: ownerPass8,
      platformRole: 'super_admin',
      accountType: null,
      role: 'admin',
      status: 'active',
      isActive: true,
      mfaEnabled: false,
      passwordRecoveryCodeHashes: hashedCodes,
    });

    const ownerLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'owner8@inventiq.test', password: ownerPass8 });
    expect(ownerLogin.status).toBe(200);
    expect(ownerLogin.body.data.accessState).toBe('MFA_ENROLLMENT_REQUIRED');
  });
});
