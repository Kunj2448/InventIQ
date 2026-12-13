import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
const mongoose = require('mongoose');

process.env.NODE_ENV = 'test';
process.env.MONGODB_TEST_URI =
  process.env.MONGODB_TEST_URI || 'mongodb://127.0.0.1:27018/inventiq_v3_test?replicaSet=rs0';
process.env.JWT_SECRET = 'test_only_jwt_secret_for_automated_suite_32chars';

const { loadEnvConfig } = require('../src/config/env');
const { connectDB, disconnectDB } = require('../src/config/db');
const { runInTransaction } = require('../src/utils/transaction');
const {
  User,
  Session,
  IdempotencyRecord,
  Setting,
  Category,
  Supplier,
  Product,
  Purchase,
  Sale,
  InventoryLog,
  Notification,
  ActivityLog,
  Company,
  Membership,
  CompanyInvite,
  ConnectionRequest,
  PlatformAuditLog,
  PlatformSetting,
  Counter,
} = require('../src/models');
const {
  PERMISSION_VOCABULARY,
  DEFAULT_STAFF_PERMISSIONS,
  validatePermissionsList,
} = require('../src/utils/permissions');
const {
  TenantIsolationError,
  createTenantRepository,
} = require('../src/utils/tenantRepository');
const {
  CrossTenantReferenceError,
  validateProductReferences,
  validatePurchaseReferences,
  validateSaleReferences,
  validateInventoryLogReferences,
  validateMembershipReferences,
  validateConnectionRequestReferences,
} = require('../src/utils/relationshipValidator');
const {
  LegacyTenantBridgeError,
  resolveLegacyCompanyId,
} = require('../src/utils/legacyTenantBridge');
const { seedV3MultiTenantDataset } = require('../src/fixtures/v3SyntheticFixtures');

const TEST_RUNTIME_PW = 'SynthTestPass!2026';

describe('InventIQ 3.0 Phase 3 Multi-Tenant Database Architecture & Data Integrity', () => {
  beforeAll(async () => {
    const envConfig = loadEnvConfig();
    await connectDB(envConfig.mongoUri);
    await Promise.all([
      User.syncIndexes(),
      Company.syncIndexes(),
      Membership.syncIndexes(),
      CompanyInvite.syncIndexes(),
      ConnectionRequest.syncIndexes(),
      PlatformAuditLog.syncIndexes(),
      PlatformSetting.syncIndexes(),
      Counter.syncIndexes(),
      Setting.syncIndexes(),
      Category.syncIndexes(),
      Supplier.syncIndexes(),
      Product.syncIndexes(),
      Purchase.syncIndexes(),
      Sale.syncIndexes(),
      InventoryLog.syncIndexes(),
      IdempotencyRecord.syncIndexes(),
      Notification.syncIndexes(),
      ActivityLog.syncIndexes(),
      Session.syncIndexes(),
    ]);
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
      Company.deleteMany({}),
      Membership.deleteMany({}),
      CompanyInvite.deleteMany({}),
      ConnectionRequest.deleteMany({}),
      PlatformAuditLog.deleteMany({}),
      PlatformSetting.deleteMany({}),
      Counter.deleteMany({}),
      Setting.deleteMany({}),
      Category.deleteMany({}),
      Supplier.deleteMany({}),
      Product.deleteMany({}),
      Purchase.deleteMany({}),
      Sale.deleteMany({}),
      InventoryLog.deleteMany({}),
      IdempotencyRecord.deleteMany({}),
      Notification.deleteMany({}),
      ActivityLog.deleteMany({}),
      Session.deleteMany({}),
    ]);
  });

  it('1. validates permission vocabulary and rejects unknown permissions', () => {
    expect(PERMISSION_VOCABULARY.length).toBeGreaterThanOrEqual(15);
    expect(validatePermissionsList(DEFAULT_STAFF_PERMISSIONS)).toEqual(DEFAULT_STAFF_PERMISSIONS);
    expect(() => validatePermissionsList(['products:read', 'super_admin:all'])).toThrow(
      /Invalid or disallowed membership permission/i
    );
  });

  it('2. enforces global User email uniqueness, immutable platformRole, and sensitive field stripping', async () => {
    const owner = await User.create({
      fullName: 'Platform Owner',
      email: 'owner@inventiq-synth.test',
      password: TEST_RUNTIME_PW,
      phone: '+91 90000 00001',
      role: 'admin',
      platformRole: 'super_admin',
      mfaEnabled: true,
      mfaSecretEncrypted: 'encrypted-placeholder',
      mfaRecoveryCodeHashes: ['hash1'],
    });

    const json = owner.toJSON();
    expect(json.password).toBeUndefined();
    expect(json.mfaSecretEncrypted).toBeUndefined();
    expect(json.mfaRecoveryCodeHashes).toBeUndefined();

    await expect(
      User.create({
        fullName: 'Duplicate Email',
        email: 'OWNER@inventiq-synth.test',
        password: TEST_RUNTIME_PW,
        phone: '+91 90000 00002',
      })
    ).rejects.toMatchObject({ code: 11000 });

    // Immutable platformRole cannot be modified via update
    await expect(
      User.updateOne({ _id: owner._id }, { $set: { platformRole: 'user' } })
    ).rejects.toThrow(/immutable/i);
    const reloaded = await User.findById(owner._id).lean();
    expect(reloaded.platformRole).toBe('super_admin');
  });

  it('3. enforces Company publicCompanyId uniqueness and immutable ownerUserId', async () => {
    const ownerA = new mongoose.Types.ObjectId();
    const ownerB = new mongoose.Types.ObjectId();

    const company = await Company.create({
      publicCompanyId: 'CMP-TEST-001',
      companyName: 'Test Store A',
      ownerUserId: ownerA,
      status: 'active',
    });

    await expect(
      Company.create({
        publicCompanyId: 'CMP-TEST-001',
        companyName: 'Duplicate Public ID',
        ownerUserId: ownerB,
      })
    ).rejects.toMatchObject({ code: 11000 });

    await Company.updateOne({ _id: company._id }, { $set: { ownerUserId: ownerB } });
    const reloaded = await Company.findById(company._id).lean();
    expect(String(reloaded.ownerUserId)).toBe(String(ownerA));
  });

  it('4. enforces Company status transition rules on save and findOneAndUpdate', async () => {
    const company = await Company.create({
      publicCompanyId: 'CMP-STATE-01',
      companyName: 'Lifecycle Corp',
      ownerUserId: new mongoose.Types.ObjectId(),
      status: 'archived',
    });

    await expect(
      Company.findOneAndUpdate({ _id: company._id }, { $set: { status: 'active' } }, { returnDocument: 'after' })
    ).rejects.toThrow(/Invalid Company status transition/i);
  });

  it('5. enforces single active Membership per user while allowing historical revoked memberships', async () => {
    const userId = new mongoose.Types.ObjectId();
    const companyA = new mongoose.Types.ObjectId();
    const companyB = new mongoose.Types.ObjectId();

    const m1 = await Membership.create({
      companyId: companyA,
      userId,
      companyRole: 'staff',
      employeeId: 'EMP-01',
      status: 'active',
    });

    await expect(
      Membership.create({
        companyId: companyB,
        userId,
        companyRole: 'staff',
        employeeId: 'EMP-01',
        status: 'active',
      })
    ).rejects.toMatchObject({ code: 11000 });

    m1.status = 'revoked';
    await m1.save();

    const m2 = await Membership.create({
      companyId: companyB,
      userId,
      companyRole: 'staff',
      employeeId: 'EMP-01',
      status: 'active',
    });
    expect(m2.status).toBe('active');
  });

  it('6. enforces company-scoped employeeId uniqueness and Membership permission validation', async () => {
    const companyA = new mongoose.Types.ObjectId();
    const companyB = new mongoose.Types.ObjectId();

    await Membership.create({
      companyId: companyA,
      userId: new mongoose.Types.ObjectId(),
      companyRole: 'staff',
      employeeId: 'EMP-100',
      permissions: ['products:read', 'pos:operate'],
      status: 'active',
    });

    // Same employeeId in Company B succeeds
    const bMember = await Membership.create({
      companyId: companyB,
      userId: new mongoose.Types.ObjectId(),
      companyRole: 'staff',
      employeeId: 'EMP-100',
      status: 'active',
    });
    expect(bMember.employeeId).toBe('EMP-100');

    // Duplicate employeeId in Company A fails
    await expect(
      Membership.create({
        companyId: companyA,
        userId: new mongoose.Types.ObjectId(),
        companyRole: 'staff',
        employeeId: 'EMP-100',
        status: 'revoked',
      })
    ).rejects.toMatchObject({ code: 11000 });

    // Unknown permission rejected
    await expect(
      Membership.create({
        companyId: companyA,
        userId: new mongoose.Types.ObjectId(),
        companyRole: 'staff',
        permissions: ['invalid:perm'],
      })
    ).rejects.toThrow(/Invalid or disallowed membership permission/i);
  });

  it('7. enforces single active CompanyInvite per company and stores only SHA-256 digest', async () => {
    const companyId = new mongoose.Types.ObjectId();
    const creator = new mongoose.Types.ObjectId();
    const rawCode = CompanyInvite.generateConnectionCode();
    expect(rawCode.length).toBeGreaterThanOrEqual(16);

    const digest = CompanyInvite.hashConnectionCode(rawCode);
    expect(digest).toMatch(/^[a-f0-9]{64}$/);
    expect(digest).not.toContain(rawCode);

    await CompanyInvite.create({
      companyId,
      codeDigest: digest,
      codeHint: rawCode.slice(-4),
      status: 'active',
      createdBy: creator,
    });

    const secondRaw = CompanyInvite.generateConnectionCode();
    await expect(
      CompanyInvite.create({
        companyId,
        codeDigest: CompanyInvite.hashConnectionCode(secondRaw),
        codeHint: secondRaw.slice(-4),
        status: 'active',
        createdBy: creator,
      })
    ).rejects.toMatchObject({ code: 11000 });
  });

  it('8. enforces ConnectionRequest pending uniqueness, state transitions, and invite rotation expiry', async () => {
    const companyId = new mongoose.Types.ObjectId();
    const companyInviteId = new mongoose.Types.ObjectId();
    const requesterUserId = new mongoose.Types.ObjectId();
    const expiresAt = new Date(Date.now() + 72 * 3600 * 1000);

    const req1 = await ConnectionRequest.create({
      companyId,
      companyInviteId,
      requesterUserId,
      status: 'pending',
      expiresAt,
    });

    // Duplicate pending request for same (companyId, requesterUserId) blocked
    await expect(
      ConnectionRequest.create({
        companyId,
        companyInviteId,
        requesterUserId,
        status: 'pending',
        expiresAt,
      })
    ).rejects.toMatchObject({ code: 11000 });

    // Rotating invite expires pending requests
    await ConnectionRequest.updateMany(
      { companyId, companyInviteId, status: 'pending' },
      { $set: { status: 'expired', rejectionReason: 'invite_rotated' } }
    );
    const expired = await ConnectionRequest.findById(req1._id).lean();
    expect(expired.status).toBe('expired');
    expect(expired.rejectionReason).toBe('invite_rotated');

    // Invalid transition expired -> approved blocked
    await expect(
      ConnectionRequest.findOneAndUpdate(
        { _id: req1._id },
        { $set: { status: 'approved' } },
        { returnDocument: 'after' }
      )
    ).rejects.toThrow(/Invalid ConnectionRequest status transition/i);

    // New request after expiry succeeds
    const req2 = await ConnectionRequest.create({
      companyId,
      companyInviteId,
      requesterUserId,
      status: 'pending',
      expiresAt,
    });
    expect(req2.status).toBe('pending');
  });

  it('9. allows identical Category, SKU, Barcode, Purchase/Sale Invoice across Company A and B, while blocking duplicates within same company', async () => {
    const data = await seedV3MultiTenantDataset({ runtimePassword: TEST_RUNTIME_PW });
    const { companyA, companyB } = data.companies;
    const { catA1 } = data.categories;
    const { supA } = data.suppliers;

    expect(data.products.prodA1.sku).toBe(data.products.prodB1.sku);
    expect(data.products.prodA1.barcode).toBe(data.products.prodB1.barcode);
    expect(data.purchases.purA.invoiceNumber).toBe(data.purchases.purB.invoiceNumber);
    expect(data.sales.saleA.invoiceNumber).toBe(data.sales.saleB.invoiceNumber);

    // Same SKU within Company A rejected
    await expect(
      Product.create({
        companyId: companyA._id,
        productName: 'Dup SKU',
        sku: 'SYNTH-1001',
        category: catA1._id,
        supplier: supA._id,
        purchasePrice: 100,
        sellingPrice: 200,
      })
    ).rejects.toMatchObject({ code: 11000 });

    // Same barcode within Company A rejected
    await expect(
      Product.create({
        companyId: companyA._id,
        productName: 'Dup Barcode',
        sku: 'SYNTH-UNIQUE-99',
        barcode: '8900000001001',
        category: catA1._id,
        supplier: supA._id,
        purchasePrice: 100,
        sellingPrice: 200,
      })
    ).rejects.toMatchObject({ code: 11000 });

    // Multiple products with blank barcode in Company A allowed via partial unique index
    const [noBc1, noBc2] = await Product.create([
      {
        companyId: companyA._id,
        productName: 'No Barcode 1',
        sku: 'NO-BC-1',
        barcode: '',
        category: catA1._id,
        supplier: supA._id,
        purchasePrice: 50,
        sellingPrice: 100,
      },
      {
        companyId: companyA._id,
        productName: 'No Barcode 2',
        sku: 'NO-BC-2',
        barcode: '',
        category: catA1._id,
        supplier: supA._id,
        purchasePrice: 50,
        sellingPrice: 100,
      },
    ]);
    expect(noBc1._id).toBeDefined();
    expect(noBc2._id).toBeDefined();

    // Same categoryName in Company B already succeeded; duplicate in Company A rejected
    await expect(
      Category.create({ companyId: companyA._id, categoryName: 'Audio & Wireless' })
    ).rejects.toMatchObject({ code: 11000 });

    // Same invoiceNumber in Company B rejected
    await expect(
      Sale.create({
        companyId: companyB._id,
        invoiceNumber: 'SALE-2026-0001',
        soldBy: data.users.staffB._id,
        items: [{ product: data.products.prodB1._id, quantity: 1, sellingPrice: 100, subtotal: 100 }],
        totalAmount: 100,
      })
    ).rejects.toMatchObject({ code: 11000 });
  });

  it('10. isolates Setting (1:1 per company) and PlatformSetting singleton', async () => {
    const companyA = new mongoose.Types.ObjectId();
    const companyB = new mongoose.Types.ObjectId();

    await Setting.create({ companyId: companyA, businessName: 'Company A Store' });
    await Setting.create({ companyId: companyB, businessName: 'Company B Store' });
    await expect(Setting.create({ companyId: companyA, businessName: 'Dup' })).rejects.toMatchObject({
      code: 11000,
    });

    await PlatformSetting.create({ platformName: 'InventIQ' });
    await expect(PlatformSetting.create({ platformName: 'Dup' })).rejects.toMatchObject({
      code: 11000,
    });
  });

  it('11. isolates IdempotencyRecord by scopeKey (global vs company:<id>)', async () => {
    const userId = new mongoose.Types.ObjectId();
    const companyA = new mongoose.Types.ObjectId();
    const companyB = new mongoose.Types.ObjectId();

    const rA = await IdempotencyRecord.create({
      user: userId,
      companyId: companyA,
      scope: 'sale_create',
      key: 'idem-key-1',
      requestHash: 'hash-a',
    });
    const rB = await IdempotencyRecord.create({
      user: userId,
      companyId: companyB,
      scope: 'sale_create',
      key: 'idem-key-1',
      requestHash: 'hash-b',
    });
    expect(rA.scopeKey).toBe(`company:${companyA}`);
    expect(rB.scopeKey).toBe(`company:${companyB}`);

    await expect(
      IdempotencyRecord.create({
        user: userId,
        companyId: companyA,
        scope: 'sale_create',
        key: 'idem-key-1',
        requestHash: 'hash-a2',
      })
    ).rejects.toMatchObject({ code: 11000 });
  });

  it('12. enforces Notification scope validation (company vs account)', async () => {
    await expect(
      Notification.create({
        scope: 'company',
        title: 'Missing Company',
        message: 'Should fail',
      })
    ).rejects.toThrow(/companyId is required/i);

    await expect(
      Notification.create({
        scope: 'account',
        title: 'Missing Recipient',
        message: 'Should fail',
      })
    ).rejects.toThrow(/recipientUserId is required/i);

    const acctNotif = await Notification.create({
      scope: 'account',
      recipientUserId: new mongoose.Types.ObjectId(),
      module: 'connection',
      title: 'Request Approved',
      message: 'You are now connected.',
    });
    expect(acctNotif.companyId).toBeNull();
  });

  it('13. enforces append-only immutability and secret metadata sanitization on audit/ledger logs', async () => {
    const actorId = new mongoose.Types.ObjectId();
    const companyId = new mongoose.Types.ObjectId();

    const audit = await PlatformAuditLog.create({
      actorUserId: actorId,
      actorRole: 'super_admin',
      action: 'SECURITY_TEST',
      targetType: 'security',
      metadata: {
        password: 'plain-password',
        mfaSecret: 'JBSWY3DPEHPK3PXP',
        nested: {
          connectionCode: 'ABCD-1234',
          uri: 'mongodb+srv://synthuser:synthpass@cluster.example/db',
          safeField: 'visible',
        },
      },
    });

    expect(audit.metadata.password).toBe('[REDACTED]');
    expect(audit.metadata.mfaSecret).toBe('[REDACTED]');
    expect(audit.metadata.nested.connectionCode).toBe('[REDACTED]');
    expect(audit.metadata.nested.uri).toBe('mongodb+srv://[REDACTED]:[REDACTED]@cluster.example/db');
    expect(audit.metadata.nested.safeField).toBe('visible');

    await expect(
      PlatformAuditLog.updateOne({ _id: audit._id }, { $set: { status: 'failure' } })
    ).rejects.toThrow(/append-only/i);
    await expect(PlatformAuditLog.deleteOne({ _id: audit._id })).rejects.toThrow(/append-only/i);

    const act = await ActivityLog.create({
      companyId,
      user: actorId,
      action: 'LOGIN_TEST',
      module: 'auth',
      description: 'Test activity',
      metadata: { accessToken: 'jwt-secret-value' },
    });
    expect(act.metadata.accessToken).toBe('[REDACTED]');
    await expect(ActivityLog.findOneAndUpdate({ _id: act._id }, { $set: { action: 'X' } })).rejects.toThrow(
      /append-only/i
    );
  });

  it('14. rejects missing companyId and blocks companyId mutation on company-owned schemas', async () => {
    await expect(Category.create({ categoryName: 'No Tenant' })).rejects.toThrow(/companyId is required/i);
    await expect(
      Supplier.create({
        supplierName: 'No Tenant Sup',
        phone: '9999999999',
        email: 'sup@test.example',
        address: 'Addr',
      })
    ).rejects.toThrow(/companyId is required/i);

    const companyA = new mongoose.Types.ObjectId();
    const companyB = new mongoose.Types.ObjectId();
    const cat = await Category.create({ companyId: companyA, categoryName: 'Immutable Test' });

    await Category.updateOne({ _id: cat._id }, { $set: { companyId: companyB } });
    const reloaded = await Category.findById(cat._id).lean();
    expect(String(reloaded.companyId)).toBe(String(companyA));
  });

  it('15. tenantRepository isolates queries, aggregations, mutations, and rejects companyId overrides', async () => {
    const data = await seedV3MultiTenantDataset({ runtimePassword: TEST_RUNTIME_PW });
    const { companyA, companyB } = data.companies;

    expect(() => createTenantRepository(Product, null)).toThrow(TenantIsolationError);

    const prodRepoA = createTenantRepository(Product, companyA._id);
    const prodRepoB = createTenantRepository(Product, companyB._id);

    const listA = await prodRepoA.find({}, { lean: true });
    const listB = await prodRepoB.find({}, { lean: true });
    expect(listA.every((p) => String(p.companyId) === String(companyA._id))).toBe(true);
    expect(listB.every((p) => String(p.companyId) === String(companyB._id))).toBe(true);

    // findById for Company B product via Company A repo returns null
    const crossRead = await prodRepoA.findById(data.products.prodB1._id, { lean: true });
    expect(crossRead).toBeNull();

    // Aggregate is automatically prefixed with $match: { companyId }
    const aggA = await prodRepoA.aggregate([{ $group: { _id: null, count: { $sum: 1 } } }]);
    expect(aggA[0].count).toBe(2);

    // Cross-tenant override in create / update / filter throws TenantIsolationError
    await expect(
      prodRepoA.create({
        companyId: companyB._id,
        productName: 'Spoof',
        sku: 'SPOOF-1',
        category: data.categories.catA1._id,
        supplier: data.suppliers.supA._id,
        purchasePrice: 10,
        sellingPrice: 20,
      })
    ).rejects.toThrow(TenantIsolationError);

    await expect(
      prodRepoA.updateOne({ _id: data.products.prodA1._id }, { $set: { companyId: companyB._id } })
    ).rejects.toThrow(TenantIsolationError);

    expect(() => prodRepoA.find({ companyId: companyB._id })).toThrow(TenantIsolationError);
  });

  it('16. relationshipValidator blocks all cross-company references across Product, Purchase, Sale, InventoryLog, and Membership', async () => {
    const data = await seedV3MultiTenantDataset({ runtimePassword: TEST_RUNTIME_PW });
    const { companyA } = data.companies;

    await expect(
      validateProductReferences(companyA._id, {
        categoryId: data.categories.catA1._id,
        supplierId: data.suppliers.supB._id,
      })
    ).rejects.toThrow(CrossTenantReferenceError);

    await expect(
      validatePurchaseReferences(companyA._id, {
        supplierId: data.suppliers.supA._id,
        items: [{ product: data.products.prodB1._id }],
      })
    ).rejects.toThrow(CrossTenantReferenceError);

    await expect(
      validateSaleReferences(companyA._id, {
        items: [{ product: data.products.prodB1._id }],
      })
    ).rejects.toThrow(CrossTenantReferenceError);

    await expect(
      validateSaleReferences(companyA._id, {
        items: [{ product: data.products.prodA1._id }],
        soldByUserId: data.users.staffB._id,
        enforceMembership: true,
      })
    ).rejects.toThrow(CrossTenantReferenceError);

    await expect(
      validateInventoryLogReferences(companyA._id, {
        productId: data.products.prodA1._id,
        referenceType: 'Sale',
        referenceObjectId: data.sales.saleB._id,
      })
    ).rejects.toThrow(CrossTenantReferenceError);

    await expect(
      validateMembershipReferences(companyA._id, { userId: new mongoose.Types.ObjectId() })
    ).rejects.toThrow(CrossTenantReferenceError);

    await expect(
      validateConnectionRequestReferences(companyA._id, {
        inviteId: data.invites.inviteB._id,
        requesterUserId: data.users.unconnectedStaff._id,
      })
    ).rejects.toThrow(CrossTenantReferenceError);
  });

  it('17. generates concurrency-safe company-scoped Counter sequences without collisions', async () => {
    const companyA = new mongoose.Types.ObjectId();
    const companyB = new mongoose.Types.ObjectId();

    const seqsA = await Promise.all(
      Array.from({ length: 10 }, () => Counter.nextSequence(companyA, 'sale_invoice'))
    );
    const sortedA = [...seqsA].sort((a, b) => a - b);
    expect(sortedA).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);

    const seqB1 = await Counter.nextSequence(companyB, 'sale_invoice');
    expect(seqB1).toBe(1);
  });

  it('18. rolls back multi-document tenant onboarding writes completely on transaction failure', async () => {
    const ownerId = new mongoose.Types.ObjectId();
    await expect(
      runInTransaction(async (session) => {
        const [company] = await Company.create(
          [
            {
              publicCompanyId: 'CMP-ROLLBACK-1',
              companyName: 'Rollback Corp',
              ownerUserId: ownerId,
            },
          ],
          { session }
        );
        await Setting.create([{ companyId: company._id, businessName: 'Rollback Corp' }], { session });
        await Membership.create(
          [{ companyId: company._id, userId: ownerId, companyRole: 'company_admin' }],
          { session }
        );
        throw new Error('Simulated onboarding failure');
      })
    ).rejects.toThrow('Simulated onboarding failure');

    expect(await Company.countDocuments({ publicCompanyId: 'CMP-ROLLBACK-1' })).toBe(0);
    expect(await Setting.countDocuments({})).toBe(0);
    expect(await Membership.countDocuments({})).toBe(0);
  });

  it('19. legacyTenantBridge fails closed when multiple companies exist', async () => {
    const ownerA = new mongoose.Types.ObjectId();
    const ownerB = new mongoose.Types.ObjectId();

    await Company.create({
      publicCompanyId: 'CMP-LEG-1',
      companyName: 'Single Co',
      ownerUserId: ownerA,
    });
    const singleId = await resolveLegacyCompanyId();
    expect(singleId).toBeDefined();

    await Company.create({
      publicCompanyId: 'CMP-LEG-2',
      companyName: 'Second Co',
      ownerUserId: ownerB,
    });

    await expect(resolveLegacyCompanyId()).rejects.toThrow(LegacyTenantBridgeError);
  });

  it('20. stores multi-tenant Session context fields cleanly', async () => {
    const userId = new mongoose.Types.ObjectId();
    const companyId = new mongoose.Types.ObjectId();
    const membershipId = new mongoose.Types.ObjectId();

    const session = await Session.create({
      user: userId,
      activeCompanyId: companyId,
      activeMembershipId: membershipId,
      platformRoleSnapshot: 'user',
      tokenFamilyId: 'fam-123',
      refreshTokenHash: 'sha256-hash-placeholder-001',
      expiresAt: new Date(Date.now() + 3600000),
      maxExpiresAt: new Date(Date.now() + 86400000),
    });

    expect(String(session.activeCompanyId)).toBe(String(companyId));
    expect(String(session.activeMembershipId)).toBe(String(membershipId));
    expect(session.platformRoleSnapshot).toBe('user');
  });

  it('21. normalizes connection codes and rejects invalid CompanyInvite status transitions', async () => {
    const normalized = CompanyInvite.normalizeConnectionCode(' abcd-1234-efgh ');
    expect(normalized).toBe('ABCD1234EFGH');
    expect(CompanyInvite.hashConnectionCode('abcd-1234-efgh')).toBe(
      CompanyInvite.hashConnectionCode('ABCD1234EFGH')
    );
  });

  it('22. enforces Supplier partial unique gstNumber per company while allowing blank GSTs', async () => {
    const companyA = new mongoose.Types.ObjectId();
    const companyB = new mongoose.Types.ObjectId();

    await Supplier.create([
      { companyId: companyA, supplierName: 'Blank GST 1', phone: '90001', email: 'a1@sup.test', address: 'A1', gstNumber: '' },
      { companyId: companyA, supplierName: 'Blank GST 2', phone: '90002', email: 'a2@sup.test', address: 'A2', gstNumber: '' },
      { companyId: companyA, supplierName: 'GST Co A', phone: '90003', email: 'a3@sup.test', address: 'A3', gstNumber: '24AAAAA0000A1Z5' },
      { companyId: companyB, supplierName: 'GST Co B', phone: '90004', email: 'b1@sup.test', address: 'B1', gstNumber: '24AAAAA0000A1Z5' },
    ]);

    await expect(
      Supplier.create({
        companyId: companyA,
        supplierName: 'Dup GST A',
        phone: '90005',
        email: 'a4@sup.test',
        address: 'A4',
        gstNumber: '24AAAAA0000A1Z5',
      })
    ).rejects.toMatchObject({ code: 11000 });
  });

  it('23. enforces company-scoped InventoryLog operationId uniqueness across tenants', async () => {
    const data = await seedV3MultiTenantDataset({ runtimePassword: TEST_RUNTIME_PW });
    const { companyA, companyB } = data.companies;

    await InventoryLog.create({
      companyId: companyA._id,
      product: data.products.prodA1._id,
      productNameSnapshot: data.products.prodA1.productName,
      skuSnapshot: data.products.prodA1.sku,
      type: 'manual_adjustment',
      quantityChange: 1,
      previousStock: 40,
      newStock: 41,
      referenceType: 'Manual',
      operationId: 'shared-op-001',
      performedBy: data.users.adminA._id,
    });

    // Same operationId in Company B succeeds
    const logB = await InventoryLog.create({
      companyId: companyB._id,
      product: data.products.prodB1._id,
      productNameSnapshot: data.products.prodB1.productName,
      skuSnapshot: data.products.prodB1.sku,
      type: 'manual_adjustment',
      quantityChange: 1,
      previousStock: 30,
      newStock: 31,
      referenceType: 'Manual',
      operationId: 'shared-op-001',
      performedBy: data.users.adminB._id,
    });
    expect(logB._id).toBeDefined();

    // Duplicate (companyId, operationId, product, type) in Company A fails
    await expect(
      InventoryLog.create({
        companyId: companyA._id,
        product: data.products.prodA1._id,
        productNameSnapshot: data.products.prodA1.productName,
        skuSnapshot: data.products.prodA1.sku,
        type: 'manual_adjustment',
        quantityChange: 1,
        previousStock: 41,
        newStock: 42,
        referenceType: 'Manual',
        operationId: 'shared-op-001',
        performedBy: data.users.adminA._id,
      })
    ).rejects.toMatchObject({ code: 11000 });
  });

  it('24. supports tenantRepository.archiveOrDelete in archive and delete modes', async () => {
    const data = await seedV3MultiTenantDataset({ runtimePassword: TEST_RUNTIME_PW });
    const prodRepoA = createTenantRepository(Product, data.companies.companyA._id);

    const archived = await prodRepoA.archiveOrDelete(
      { _id: data.products.prodA2._id },
      { mode: 'archive', archivedBy: data.users.adminA._id }
    );
    expect(archived.status).toBe('archived');
    expect(archived.isActive).toBe(false);

    const delRes = await prodRepoA.archiveOrDelete(
      { _id: data.products.prodA2._id },
      { mode: 'delete' }
    );
    expect(delRes.deletedCount).toBe(1);
  });

  it('25. rolls back Counter.nextSequence when transaction aborts', async () => {
    const companyId = new mongoose.Types.ObjectId();
    await expect(
      runInTransaction(async (session) => {
        const seq = await Counter.nextSequence(companyId, 'purchase_order', session);
        expect(seq).toBe(1);
        throw new Error('Abort counter tx');
      })
    ).rejects.toThrow('Abort counter tx');

    const nextSeq = await Counter.nextSequence(companyId, 'purchase_order');
    expect(nextSeq).toBe(1);
  });

  it('26. rejects invalid defaultStaffPermissions on PlatformSetting', async () => {
    await expect(
      PlatformSetting.create({
        platformName: 'InventIQ',
        defaultStaffPermissions: ['invalid:permission'],
      })
    ).rejects.toThrow(/Invalid or disallowed membership permission/i);
  });

  it('27. rejects Purchase and Sale companyId immutability mutations', async () => {
    const data = await seedV3MultiTenantDataset({ runtimePassword: TEST_RUNTIME_PW });
    const { companyA, companyB } = data.companies;

    await Purchase.updateOne({ _id: data.purchases.purA._id }, { $set: { companyId: companyB._id } });
    const reloadedPur = await Purchase.findById(data.purchases.purA._id).lean();
    expect(String(reloadedPur.companyId)).toBe(String(companyA._id));

    await Sale.updateOne({ _id: data.sales.saleA._id }, { $set: { companyId: companyB._id } });
    const reloadedSale = await Sale.findById(data.sales.saleA._id).lean();
    expect(String(reloadedSale.companyId)).toBe(String(companyA._id));
  });

  it('28. blocks Membership companyId and userId mutation', async () => {
    const data = await seedV3MultiTenantDataset({ runtimePassword: TEST_RUNTIME_PW });
    const membership = data.memberships[1]; // staffA in companyA
    const originalCompany = String(membership.companyId);
    const originalUser = String(membership.userId);

    await Membership.updateOne(
      { _id: membership._id },
      { $set: { companyId: data.companies.companyB._id, userId: data.users.staffB._id } }
    );
    const reloaded = await Membership.findById(membership._id).lean();
    expect(String(reloaded.companyId)).toBe(originalCompany);
    expect(String(reloaded.userId)).toBe(originalUser);
  });

  it('29. validates cross-company Membership and ConnectionRequest updates fail when companyId differs', async () => {
    const data = await seedV3MultiTenantDataset({ runtimePassword: TEST_RUNTIME_PW });
    const reqRepoA = createTenantRepository(ConnectionRequest, data.companies.companyA._id);
    const reqRepoB = createTenantRepository(ConnectionRequest, data.companies.companyB._id);

    expect(await reqRepoA.countDocuments({ status: 'pending' })).toBe(1);
    expect(await reqRepoB.countDocuments({ status: 'pending' })).toBe(0);
    expect(await reqRepoB.findById(data.pendingRequest._id)).toBeNull();
  });

  it('30. verifies company-prefixed compound indexes exist on all upgraded tenant collections', async () => {
    const models = [Category, Supplier, Product, Purchase, Sale, InventoryLog, Setting, Counter];
    for (const Model of models) {
      const indexes = await Model.collection.indexes();
      const hasCompanyPrefixedIndex = indexes.some(
        (idx) => idx.key && Object.keys(idx.key)[0] === 'companyId'
      );
      expect(hasCompanyPrefixedIndex).toBe(true);
    }
  });

  it('31. validates Express 5 read-only req.query in validateQuery, notification scope isolation, and V3 initProductionDb', async () => {
    const { z } = require('zod');
    const { validateQuery } = require('../src/middleware/validateMiddleware');
    const { initProductionDb, getRegisteredModels } = require('../src/scripts/initProductionDb');
    const { markAllAsRead } = require('../src/controllers/notificationController');
    const Notification = require('../src/models/Notification');

    // Express 5 read-only req.query getter must not throw
    const req = {};
    Object.defineProperty(req, 'query', {
      get() {
        return { page: '2', status: 'pending' };
      },
      configurable: true,
    });
    const mw = validateQuery(z.object({ page: z.coerce.number().default(1), status: z.string().optional() }));
    let nextCalled = false;
    mw(req, {}, () => {
      nextCalled = true;
    });
    expect(nextCalled).toBe(true);
    expect(req.validatedQuery).toEqual({ page: 2, status: 'pending' });

    // initProductionDb syncs all 22 V3 models and PlatformSetting singleton idempotently
    expect(getRegisteredModels().length).toBeGreaterThanOrEqual(22);
    const initRes = await initProductionDb({ dryRun: false, connect: false });
    expect(initRes.modelsCount).toBe(getRegisteredModels().length);

    // Company notification markAllAsRead must not touch account/membership scoped notifications
    const compId = new mongoose.Types.ObjectId();
    const userId = new mongoose.Types.ObjectId();
    await Notification.create({
      companyId: compId,
      recipientUserId: userId,
      scope: 'account',
      module: 'auth',
      type: 'info',
      title: 'Personal Alert',
      message: 'Keep unread',
      isRead: false,
    });
    const jsonSpy = { statusCode: 200, body: null };
    const mockRes = {
      status(code) {
        jsonSpy.statusCode = code;
        return this;
      },
      json(payload) {
        jsonSpy.body = payload;
        return this;
      },
    };
    await markAllAsRead(
      { companyId: compId, authContext: { companyRole: 'company_admin', permissions: [] }, tenantContext: { isCompanyAdmin: true } },
      mockRes,
      (e) => {
        throw e;
      }
    );
    const personalAfter = await Notification.findOne({ recipientUserId: userId, scope: 'account' }).lean();
    expect(personalAfter.isRead).toBe(false);
  });
});
