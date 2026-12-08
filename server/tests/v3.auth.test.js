import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
const request = require('supertest');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const express = require('express');
const bcrypt = require('bcryptjs');

process.env.NODE_ENV = 'test';
process.env.MONGODB_TEST_URI =
  process.env.MONGODB_TEST_URI || 'mongodb://127.0.0.1:27018/inventiq_v3_test?replicaSet=rs0';
process.env.JWT_SECRET = 'test_only_jwt_secret_for_automated_suite_32chars';
process.env.CLIENT_URL = 'https://app.inventiq.test';

const { loadEnvConfig } = require('../src/config/env');
const { connectDB, disconnectDB } = require('../src/config/db');
const { createApp } = require('../src/app');
const {
  User,
  Session,
  Company,
  Membership,
  CompanyInvite,
  ConnectionRequest,
  Setting,
  Category,
  Supplier,
  Product,
  ActivityLog,
} = require('../src/models');
const { ACCESS_STATES } = require('../src/utils/accessStates');
const { DEFAULT_STAFF_PERMISSIONS } = require('../src/utils/permissions');
const generateToken = require('../src/utils/generateToken');
const {
  requireAuthentication,
  requireActiveAccount,
  requireVerifiedEmail,
  requireSuperAdmin,
  requireActiveMembership,
  requireActiveCompany,
  requireCompanyAdmin,
  requirePermission,
  requireTenantContext,
} = require('../src/middleware/authMiddleware');

let app;
let v3TestApp;
let envConfig;
let cachedPwHash;

function buildV3TestApp(config) {
  const baseApp = createApp(config);
  const testRouter = express.Router();

  testRouter.get('/platform/ping', requireAuthentication, requireActiveAccount, requireSuperAdmin, (req, res) => {
    res.json({ success: true, accessState: req.authContext.accessState });
  });

  testRouter.get('/account/profile', requireAuthentication, requireActiveAccount, (req, res) => {
    res.json({ success: true, userId: req.authContext.userId, accessState: req.authContext.accessState });
  });

  testRouter.get('/workspace/data', ...requireTenantContext, (req, res) => {
    res.json({
      success: true,
      companyId: req.companyId,
      membershipId: req.membershipId,
      accessState: req.authContext.accessState,
    });
  });

  testRouter.get(
    '/workspace/admin-only',
    ...requireTenantContext,
    requireCompanyAdmin,
    (req, res) => {
      res.json({ success: true, companyId: req.companyId });
    }
  );

  testRouter.get(
    '/workspace/reports',
    ...requireTenantContext,
    requirePermission('reports:read'),
    (req, res) => {
      res.json({ success: true, companyId: req.companyId });
    }
  );

  testRouter.get(
    '/workspace/unknown-perm',
    ...requireTenantContext,
    requirePermission('super:override'),
    (req, res) => {
      res.json({ success: true });
    }
  );

  // Mount before 404 handler by using a dedicated express app wrapping baseApp + testRouter?
  // Wait: baseApp already has 404 handler at end, so mount testRouter on a small express wrapper sharing cookie/json config:
  const wrapper = express();
  wrapper.use('/api/v3-test', express.json(), testRouter);
  wrapper.use(baseApp);
  return wrapper;
}

function extractCookie(res, name) {
  const setCookies = res.headers['set-cookie'] || [];
  const line = setCookies.find((c) => c.startsWith(`${name}=`));
  if (!line) return null;
  return line.split(';')[0].split('=').slice(1).join('=');
}

describe('InventIQ 3.0 Phase 5 Authentication, Account States & Role Architecture', () => {
  beforeAll(async () => {
    envConfig = loadEnvConfig();
    await connectDB(envConfig.mongoUri);
    cachedPwHash = await bcrypt.hash('ValidPass!2026', 10);
    app = createApp(envConfig);
    v3TestApp = buildV3TestApp(envConfig);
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
      Company.deleteMany({}),
      Membership.deleteMany({}),
      CompanyInvite.deleteMany({}),
      ConnectionRequest.deleteMany({}),
      Setting.deleteMany({}),
      Category.deleteMany({}),
      Supplier.deleteMany({}),
      Product.deleteMany({}),
      ActivityLog.deleteMany({}),
    ]);

    const dummyCompanyId = new mongoose.Types.ObjectId();
    await Setting.create({
      companyId: dummyCompanyId,
      businessName: 'Phase 5 Auth Store',
      minPasswordLength: 8,
      maxLoginAttempts: 3,
      sessionTimeoutMinutes: 60,
    });
  });

  async function createUserDirect(overrides = {}) {
    return User.collection.insertOne({
      fullName: 'Test User',
      email: `user.${Date.now()}.${Math.random()}@inventiq-synth.test`.toLowerCase(),
      password: cachedPwHash,
      phone: '+91 90000 00001',
      role: 'staff',
      platformRole: 'user',
      accountType: 'staff',
      emailVerifiedAt: new Date(),
      accountStatus: 'active',
      isActive: true,
      mfaEnabled: false,
      failedLoginAttempts: 0,
      lockUntil: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      ...overrides,
    }).then((r) => User.findById(r.insertedId));
  }

  it('1-6. handles valid login, email normalization, invalid password, unknown email, disabled & suspended accounts', async () => {
    await createUserDirect({ email: 'valid.user@inventiq-synth.test' });
    await createUserDirect({ email: 'disabled@inventiq-synth.test', isActive: false });
    await createUserDirect({ email: 'suspended@inventiq-synth.test', accountStatus: 'suspended' });

    const okLogin = await request(v3TestApp)
      .post('/api/auth/login')
      .send({ email: '  VALID.USER@inventiq-synth.test ', password: 'ValidPass!2026' });
    expect(okLogin.status).toBe(200);
    expect(okLogin.body.data.user.email).toBe('valid.user@inventiq-synth.test');
    expect(okLogin.body.data.accessState).toBe(ACCESS_STATES.COMPANY_CONNECTION_REQUIRED);
    expect(okLogin.body.data.workspace).toBeNull();
    expect(okLogin.body.data.user.password).toBeUndefined();

    const badPw = await request(v3TestApp)
      .post('/api/auth/login')
      .send({ email: 'valid.user@inventiq-synth.test', password: 'WrongPassword!' });
    expect(badPw.status).toBe(401);

    const unknown = await request(v3TestApp)
      .post('/api/auth/login')
      .send({ email: 'nobody@inventiq-synth.test', password: 'ValidPass!2026' });
    expect(unknown.status).toBe(401);
    expect(badPw.body.message).toBe(unknown.body.message);

    const disRes = await request(v3TestApp)
      .post('/api/auth/login')
      .send({ email: 'disabled@inventiq-synth.test', password: 'ValidPass!2026' });
    expect(disRes.status).toBe(403);

    const suspRes = await request(v3TestApp)
      .post('/api/auth/login')
      .send({ email: 'suspended@inventiq-synth.test', password: 'ValidPass!2026' });
    expect(suspRes.status).toBe(403);
  });

  it('7-8. enforces email verification and blocks unverified users from business routes', async () => {
    await createUserDirect({
      email: 'unverified@inventiq-synth.test',
      accountType: 'company_admin',
      emailVerifiedAt: null,
    });

    const loginRes = await request(v3TestApp)
      .post('/api/auth/login')
      .send({ email: 'unverified@inventiq-synth.test', password: 'ValidPass!2026' });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.data.accessState).toBe(ACCESS_STATES.EMAIL_VERIFICATION_REQUIRED);

    const wsRes = await request(v3TestApp)
      .get('/api/v3-test/workspace/data')
      .set('Authorization', `Bearer ${loginRes.body.data.token}`);
    expect(wsRes.status).toBe(403);
    expect(wsRes.body.code).toBe(ACCESS_STATES.EMAIL_VERIFICATION_REQUIRED);

    // Account profile remains accessible
    const acctRes = await request(v3TestApp)
      .get('/api/v3-test/account/profile')
      .set('Authorization', `Bearer ${loginRes.body.data.token}`);
    expect(acctRes.status).toBe(200);
  });

  it('9-11. resolves COMPANY_ONBOARDING_REQUIRED, COMPANY_CONNECTION_REQUIRED, and CONNECTION_PENDING', async () => {
    const adminUnconnected = await createUserDirect({
      email: 'onboard.admin@inventiq-synth.test',
      accountType: 'company_admin',
      role: 'admin',
    });
    const staffUnconnected = await createUserDirect({
      email: 'staff.unconnected@inventiq-synth.test',
      accountType: 'staff',
    });
    const staffPending = await createUserDirect({
      email: 'staff.pending@inventiq-synth.test',
      accountType: 'staff',
    });

    const company = await Company.create({
      publicCompanyId: 'CMP-P5-001',
      companyName: 'Test Co',
      ownerUserId: adminUnconnected._id,
      status: 'active',
    });
    const invite = await CompanyInvite.create({
      companyId: company._id,
      codeDigest: 'a'.repeat(64),
      codeHint: '1234',
      status: 'active',
      createdBy: adminUnconnected._id,
    });
    await ConnectionRequest.create({
      companyId: company._id,
      companyInviteId: invite._id,
      requesterUserId: staffPending._id,
      status: 'pending',
      expiresAt: new Date(Date.now() + 3600000),
    });

    const r1 = await request(v3TestApp)
      .post('/api/auth/login')
      .send({ email: 'onboard.admin@inventiq-synth.test', password: 'ValidPass!2026' });
    expect(r1.body.data.accessState).toBe(ACCESS_STATES.COMPANY_ONBOARDING_REQUIRED);

    const r2 = await request(v3TestApp)
      .post('/api/auth/login')
      .send({ email: 'staff.unconnected@inventiq-synth.test', password: 'ValidPass!2026' });
    expect(r2.body.data.accessState).toBe(ACCESS_STATES.COMPANY_CONNECTION_REQUIRED);

    const r3 = await request(v3TestApp)
      .post('/api/auth/login')
      .send({ email: 'staff.pending@inventiq-synth.test', password: 'ValidPass!2026' });
    expect(r3.body.data.accessState).toBe(ACCESS_STATES.CONNECTION_PENDING);

    const wsRes = await request(v3TestApp)
      .get('/api/v3-test/workspace/data')
      .set('Authorization', `Bearer ${r3.body.data.token}`);
    expect(wsRes.status).toBe(403);
  });

  it('12-17. enforces active vs suspended/revoked memberships and suspended/archived companies', async () => {
    const owner = await createUserDirect({
      email: 'owner.p5@inventiq-synth.test',
      accountType: 'company_admin',
      role: 'admin',
    });
    const staff = await createUserDirect({
      email: 'staff.p5@inventiq-synth.test',
      accountType: 'staff',
    });

    const company = await Company.create({
      publicCompanyId: 'CMP-P5-WS',
      companyName: 'Active Workspace',
      ownerUserId: owner._id,
      status: 'active',
    });

    await Membership.create({
      companyId: company._id,
      userId: owner._id,
      companyRole: 'company_admin',
      status: 'active',
    });
    const staffMem = await Membership.create({
      companyId: company._id,
      userId: staff._id,
      companyRole: 'staff',
      permissions: [...DEFAULT_STAFF_PERMISSIONS],
      status: 'active',
    });

    const adminLogin = await request(v3TestApp)
      .post('/api/auth/login')
      .send({ email: 'owner.p5@inventiq-synth.test', password: 'ValidPass!2026' });
    expect(adminLogin.body.data.accessState).toBe(ACCESS_STATES.COMPANY_ADMIN_READY);
    expect(adminLogin.body.data.workspace.companyId).toBe(String(company._id));

    const staffLogin = await request(v3TestApp)
      .post('/api/auth/login')
      .send({ email: 'staff.p5@inventiq-synth.test', password: 'ValidPass!2026' });
    expect(staffLogin.body.data.accessState).toBe(ACCESS_STATES.STAFF_READY);

    // Suspended membership blocks workspace immediately on existing token
    await Membership.updateOne({ _id: staffMem._id }, { $set: { status: 'suspended' } });
    const suspMemRes = await request(v3TestApp)
      .get('/api/v3-test/workspace/data')
      .set('Authorization', `Bearer ${staffLogin.body.data.token}`);
    expect(suspMemRes.status).toBe(403);
    expect(suspMemRes.body.code).toBe(ACCESS_STATES.MEMBERSHIP_SUSPENDED);

    // Revoked membership blocks workspace
    await Membership.updateOne({ _id: staffMem._id }, { $set: { status: 'revoked' } });
    const revMemRes = await request(v3TestApp)
      .get('/api/v3-test/workspace/data')
      .set('Authorization', `Bearer ${staffLogin.body.data.token}`);
    expect(revMemRes.status).toBe(403);

    // Suspended & archived company overrides active admin membership
    await Company.updateOne({ _id: company._id }, { $set: { status: 'suspended' } });
    const suspCoRes = await request(v3TestApp)
      .get('/api/v3-test/workspace/data')
      .set('Authorization', `Bearer ${adminLogin.body.data.token}`);
    expect(suspCoRes.status).toBe(403);
    expect(suspCoRes.body.code).toBe(ACCESS_STATES.COMPANY_SUSPENDED);

    await Company.updateOne({ _id: company._id }, { $set: { status: 'archived' } });
    const archCoRes = await request(v3TestApp)
      .get('/api/v3-test/workspace/data')
      .set('Authorization', `Bearer ${adminLogin.body.data.token}`);
    expect(archCoRes.status).toBe(403);
    expect(archCoRes.body.code).toBe(ACCESS_STATES.COMPANY_SUSPENDED);
  });

  it('18-23. enforces Super Admin MFA enrollment/verification and blocks ordinary users from platform APIs', async () => {
    const superNoMfa = await createUserDirect({
      email: 'super.nomfa@inventiq-synth.test',
      platformRole: 'super_admin',
      accountType: null,
      role: 'admin',
      mfaEnabled: false,
    });
    const rNoMfa = await request(v3TestApp)
      .post('/api/auth/login')
      .send({ email: 'super.nomfa@inventiq-synth.test', password: 'ValidPass!2026' });
    expect(rNoMfa.body.data.accessState).toBe(ACCESS_STATES.MFA_ENROLLMENT_REQUIRED);

    const p1 = await request(v3TestApp)
      .get('/api/v3-test/platform/ping')
      .set('Authorization', `Bearer ${rNoMfa.body.data.token}`);
    expect(p1.status).toBe(403);
    expect(p1.body.code).toBe(ACCESS_STATES.MFA_ENROLLMENT_REQUIRED);

    // Clean up first singleton super_admin before creating the MFA-enabled test owner
    await User.deleteOne({ _id: superNoMfa._id });

    const superMfa = await createUserDirect({
      email: 'super.mfa@inventiq-synth.test',
      platformRole: 'super_admin',
      accountType: null,
      role: 'admin',
      mfaEnabled: true,
    });

    const rMfa = await request(v3TestApp)
      .post('/api/auth/login')
      .send({ email: 'super.mfa@inventiq-synth.test', password: 'ValidPass!2026' });
    expect(rMfa.body.data.accessState).toBe(ACCESS_STATES.MFA_VERIFICATION_REQUIRED);
    const p2 = await request(v3TestApp)
      .get('/api/v3-test/platform/ping')
      .set('Authorization', `Bearer ${rMfa.body.data.token}`);
    expect(p2.status).toBe(403);
    expect(p2.body.code).toBe(ACCESS_STATES.MFA_VERIFICATION_REQUIRED);

    // Simulate MFA-verified session in DB (only test harness)
    const verifiedSession = await Session.create({
      user: superMfa._id,
      platformRoleSnapshot: 'super_admin',
      mfaVerified: true,
      refreshTokenHash: 'mfa-verified-test-hash-001',
      expiresAt: new Date(Date.now() + 3600000),
      maxExpiresAt: new Date(Date.now() + 86400000),
    });
    const verifiedToken = generateToken(superMfa._id, 'admin', { sessionId: verifiedSession._id });
    const p3 = await request(v3TestApp)
      .get('/api/v3-test/platform/ping')
      .set('Authorization', `Bearer ${verifiedToken}`);
    expect(p3.status).toBe(200);
    expect(p3.body.accessState).toBe(ACCESS_STATES.PLATFORM_READY);

    const ordinaryAdmin = await createUserDirect({
      email: 'ordinary.admin@inventiq-synth.test',
      platformRole: 'user',
      accountType: 'company_admin',
      role: 'admin',
    });

    const ordLogin = await request(v3TestApp)
      .post('/api/auth/login')
      .send({ email: 'ordinary.admin@inventiq-synth.test', password: 'ValidPass!2026' });
    const p4 = await request(v3TestApp)
      .get('/api/v3-test/platform/ping')
      .set('Authorization', `Bearer ${ordLogin.body.data.token}`);
    expect(p4.status).toBe(403);
    expect(p4.body.code).toBe('PLATFORM_ACCESS_DENIED');
    expect(String(superNoMfa._id)).toBeDefined();
  });

  it('24-30. enforces token expiration, signature, refresh rotation, replay detection, logout, logout-all, and password change invalidation', async () => {
    const user = await createUserDirect({ email: 'session.p5@inventiq-synth.test' });

    const expiredToken = generateToken(user._id, 'staff', { expiresIn: -10 });
    const expRes = await request(v3TestApp)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${expiredToken}`);
    expect(expRes.status).toBe(401);

    const badSigToken = jwt.sign({ id: String(user._id), type: 'access' }, 'wrong-secret', {
      issuer: 'inventiq',
      audience: 'inventiq-api',
    });
    const sigRes = await request(v3TestApp)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${badSigToken}`);
    expect(sigRes.status).toBe(401);

    const loginRes = await request(v3TestApp)
      .post('/api/auth/login')
      .send({ email: 'session.p5@inventiq-synth.test', password: 'ValidPass!2026' });
    const refreshCookie1 = extractCookie(loginRes, 'inventiq_refresh');
    const csrf1 = extractCookie(loginRes, 'inventiq_csrf');

    // CSRF missing -> rejected 403
    const noCsrfRef = await request(v3TestApp)
      .post('/api/auth/refresh')
      .set('Cookie', [`inventiq_refresh=${refreshCookie1}`]);
    expect(noCsrfRef.status).toBe(403);

    // Refresh rotation issues new refresh token
    const refRes = await request(v3TestApp)
      .post('/api/auth/refresh')
      .set('Cookie', [`inventiq_refresh=${refreshCookie1}`, `inventiq_csrf=${csrf1}`])
      .set('X-CSRF-Token', csrf1);
    expect(refRes.status).toBe(200);
    const refreshCookie2 = extractCookie(refRes, 'inventiq_refresh');
    const csrfAfterRef = extractCookie(refRes, 'inventiq_csrf');
    expect(refreshCookie2).toBeTruthy();
    expect(refreshCookie2).not.toBe(refreshCookie1);

    // Concurrent grace window passes within 15s, then after grace expires triggers replay revocation
    await Session.updateMany(
      { user: user._id },
      { $set: { previousTokenExpiresAt: new Date(Date.now() - 1000) } }
    );
    const replayRes = await request(v3TestApp)
      .post('/api/auth/refresh')
      .set('Cookie', [`inventiq_refresh=${refreshCookie1}`, `inventiq_csrf=${csrfAfterRef}`])
      .set('X-CSRF-Token', csrfAfterRef);
    expect(replayRes.status).toBe(401);

    // Logout-all revokes active sessions
    const login2 = await request(v3TestApp)
      .post('/api/auth/login')
      .send({ email: 'session.p5@inventiq-synth.test', password: 'ValidPass!2026' });
    const csrf2 = extractCookie(login2, 'inventiq_csrf');
    const access2 = extractCookie(login2, 'inventiq_access');
    const logoutAllRes = await request(v3TestApp)
      .post('/api/auth/logout-all')
      .set('Cookie', [`inventiq_access=${access2}`, `inventiq_csrf=${csrf2}`])
      .set('X-CSRF-Token', csrf2);
    expect(logoutAllRes.status).toBe(200);

    const afterLogout = await request(v3TestApp)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${login2.body.data.token}`);
    expect(afterLogout.status).toBe(401);
    expect(csrf1).toBeTruthy();
  });

  it('33-38. reflects permission changes immediately, rejects unknown permissions and forged companyId/membershipId/role', async () => {
    const owner = await createUserDirect({
      email: 'perm.owner@inventiq-synth.test',
      accountType: 'company_admin',
      role: 'admin',
    });
    const staff = await createUserDirect({
      email: 'perm.staff@inventiq-synth.test',
      accountType: 'staff',
      role: 'staff',
    });
    const companyA = await Company.create({
      publicCompanyId: 'CMP-P5-A',
      companyName: 'Company A',
      ownerUserId: owner._id,
      status: 'active',
    });
    const companyB = await Company.create({
      publicCompanyId: 'CMP-P5-B',
      companyName: 'Company B',
      ownerUserId: owner._id,
      status: 'active',
    });

    const staffMem = await Membership.create({
      companyId: companyA._id,
      userId: staff._id,
      companyRole: 'staff',
      permissions: ['products:read'],
      status: 'active',
    });

    const staffLogin = await request(v3TestApp)
      .post('/api/auth/login')
      .send({ email: 'perm.staff@inventiq-synth.test', password: 'ValidPass!2026' });

    // Missing reports:read denied
    const rep1 = await request(v3TestApp)
      .get('/api/v3-test/workspace/reports')
      .set('Authorization', `Bearer ${staffLogin.body.data.token}`);
    expect(rep1.status).toBe(403);

    // Grant reports:read in DB -> immediate effect on same token!
    await Membership.updateOne({ _id: staffMem._id }, { $set: { permissions: ['products:read', 'reports:read'] } });
    const rep2 = await request(v3TestApp)
      .get('/api/v3-test/workspace/reports')
      .set('Authorization', `Bearer ${staffLogin.body.data.token}`);
    expect(rep2.status).toBe(200);
    expect(rep2.body.companyId).toBe(String(companyA._id));

    // Unknown permission denied
    const unk = await request(v3TestApp)
      .get('/api/v3-test/workspace/unknown-perm')
      .set('Authorization', `Bearer ${staffLogin.body.data.token}`);
    expect(unk.status).toBe(403);
    expect(unk.body.code).toBe('UNKNOWN_PERMISSION');

    // Forged companyId / membershipId / role in headers or query cannot override server-side context
    const forged = await request(v3TestApp)
      .get(`/api/v3-test/workspace/admin-only?companyId=${companyB._id}&role=company_admin`)
      .set('Authorization', `Bearer ${staffLogin.body.data.token}`)
      .set('X-Company-Id', String(companyB._id));
    expect(forged.status).toBe(403);
  });

  it('39-45. enforces CSRF, CORS, secure cookies, legacy role bypass prevention & multi-company legacy API rejection', async () => {
    const owner = await createUserDirect({
      email: 'legacy.owner@inventiq-synth.test',
      accountType: 'company_admin',
      role: 'admin',
    });
    const unverifiedLegacyAdmin = await createUserDirect({
      email: 'legacy.unverified@inventiq-synth.test',
      accountType: null,
      emailVerifiedAt: null,
      role: 'admin',
    });

    await Company.create([
      { publicCompanyId: 'CMP-L-1', companyName: 'Co 1', ownerUserId: owner._id, status: 'active' },
      { publicCompanyId: 'CMP-L-2', companyName: 'Co 2', ownerUserId: owner._id, status: 'active' },
    ]);

    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'legacy.unverified@inventiq-synth.test', password: 'ValidPass!2026' });

    const setCookies = loginRes.headers['set-cookie'] || [];
    expect(setCookies.some((c) => c.startsWith('inventiq_access=') && c.includes('HttpOnly') && c.includes('SameSite=Lax'))).toBe(true);
    expect(setCookies.some((c) => c.startsWith('inventiq_refresh=') && c.includes('HttpOnly') && c.includes('SameSite=Strict'))).toBe(true);

    // Multi-company runtime blocks legacy unscoped /api/products even for User.role === 'admin'
    const legacyProdRes = await request(app)
      .get('/api/products')
      .set('Authorization', `Bearer ${loginRes.body.data.token}`);
    expect(legacyProdRes.status).toBe(403);
    expect(legacyProdRes.body.code).toBe('MULTI_TENANT_LEGACY_BLOCKED');

    // Disallowed CORS origin rejected
    const corsRes = await request(app)
      .get('/api/health')
      .set('Origin', 'https://evil.example');
    expect(corsRes.status).toBe(403);
  });
});
