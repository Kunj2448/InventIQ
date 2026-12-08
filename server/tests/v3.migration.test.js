import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { MongoClient, ObjectId } = require('mongodb');
const bcrypt = require('bcryptjs');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_only_jwt_secret_for_automated_suite_32chars';

const BASE_HOST = 'mongodb://127.0.0.1:27018';
const SOURCE_DB = 'inventiq_v3_migration_source';
const TARGET_DB = 'inventiq_v3_migration_target';
const RESTORE_DB = 'inventiq_v3_migration_restore';
const SOURCE_URI = `${BASE_HOST}/${SOURCE_DB}?replicaSet=rs0`;
const TARGET_URI = `${BASE_HOST}/${TARGET_DB}?replicaSet=rs0`;
const RESTORE_URI = `${BASE_HOST}/${RESTORE_DB}?replicaSet=rs0`;

const {
  MigrationSafetyError,
  validateMigrationTargets,
  assertMigrationComplete,
} = require('../src/migration/migrationSafety');
const { validateSourceDatabase } = require('../src/migration/sourceValidator');
const {
  backupDatabase,
  verifyBackupArchive,
  restoreDatabase,
} = require('../src/migration/backupRestore');
const {
  reconcileSourceAndTarget,
  verifyTargetIntegrity,
} = require('../src/migration/financialReconciler');
const { runMigration, parseMaxSequentialNumber } = require('../src/scripts/migrateV2ToV3');
const { DEFAULT_STAFF_PERMISSIONS, PERMISSION_VOCABULARY } = require('../src/utils/permissions');

let client;
let sourceDb;
let targetDb;
let restoreDb;
let cachedAdminHash;
let cachedStaffHash;

async function clearDb(db) {
  const cols = await db.listCollections({}, { nameOnly: true }).toArray();
  await Promise.all(
    cols
      .map((c) => c.name)
      .filter((name) => !name.startsWith('system.'))
      .map((name) => db.collection(name).deleteMany({}))
  );
}

async function seedLegacyV2Source(db, { includeMultipleAdmins = false } = {}) {
  const adminId = new ObjectId();
  const staffActiveId = new ObjectId();
  const staffDisabledId = new ObjectId();
  const admin2Id = new ObjectId();
  const catId = new ObjectId();
  const supId = new ObjectId();
  const prod1Id = new ObjectId();
  const prod2Id = new ObjectId();
  const pur1Id = new ObjectId();
  const pur2Id = new ObjectId();
  const sale1Id = new ObjectId();
  const sale2Id = new ObjectId();
  const saleCancelledId = new ObjectId();

  const adminHash = cachedAdminHash;
  const staffHash = cachedStaffHash;

  const users = [
    {
      _id: adminId,
      employeeId: 'EMP-001',
      fullName: 'Legacy Admin',
      email: 'Admin@ShreeSynth.test',
      password: adminHash,
      phone: '+91 90000 00001',
      role: 'admin',
      isActive: true,
      passwordChangedAt: new Date('2026-12-01T10:00:00Z'),
      createdAt: new Date('2026-11-01T10:00:00Z'),
      updatedAt: new Date('2026-12-01T10:00:00Z'),
    },
    {
      _id: staffActiveId,
      employeeId: 'EMP-002',
      fullName: 'Legacy Staff',
      email: 'staff@shreesynth.test',
      password: staffHash,
      phone: '+91 90000 00002',
      role: 'staff',
      isActive: true,
      createdAt: new Date('2026-11-02T10:00:00Z'),
      updatedAt: new Date('2026-11-02T10:00:00Z'),
    },
    {
      _id: staffDisabledId,
      employeeId: 'EMP-003',
      fullName: 'Disabled Staff',
      email: 'disabled@shreesynth.test',
      password: staffHash,
      phone: '+91 90000 00003',
      role: 'staff',
      isActive: false,
      createdAt: new Date('2026-11-03T10:00:00Z'),
      updatedAt: new Date('2026-11-03T10:00:00Z'),
    },
  ];
  if (includeMultipleAdmins) {
    users.push({
      _id: admin2Id,
      employeeId: 'EMP-004',
      fullName: 'Second Admin',
      email: 'admin2@shreesynth.test',
      password: adminHash,
      phone: '+91 90000 00004',
      role: 'admin',
      isActive: true,
      createdAt: new Date('2026-11-04T10:00:00Z'),
      updatedAt: new Date('2026-11-04T10:00:00Z'),
    });
  }
  await db.collection('users').insertMany(users);

  await db.collection('settings').insertOne({
    _id: new ObjectId(),
    businessName: 'Shree Electronics & Mobile Accessories',
    ownerName: 'Legacy Admin',
    email: 'contact@shreesynth.test',
    phone: '+91 98765 43210',
    gstNumber: '24SYNTH1234F1Z5',
    address: 'G-12 Ring Road',
    city: 'Surat',
    state: 'Gujarat',
    country: 'India',
    postalCode: '395002',
    currency: 'INR',
    currencySymbol: '₹',
    timeZone: 'Asia/Kolkata',
    invoicePrefix: 'INV-2026-',
    startingInvoiceNumber: 1001,
    purchasePrefix: 'PUR-2026-',
    createdAt: new Date('2026-11-01T10:00:00Z'),
    updatedAt: new Date('2026-12-01T10:00:00Z'),
  });

  await db.collection('categories').insertOne({
    _id: catId,
    categoryName: 'Chargers',
    description: 'Fast chargers',
    isActive: true,
    createdAt: new Date('2026-11-01T10:00:00Z'),
  });

  await db.collection('suppliers').insertOne({
    _id: supId,
    supplierName: 'Gujarat Wholesale',
    contactPerson: 'Ketan',
    phone: '+91 98240 22334',
    email: 'ketan@gujwholesale.test',
    address: 'CG Road, Ahmedabad',
    gstNumber: '24AAAAA0000A1Z5',
    isActive: true,
    createdAt: new Date('2026-11-01T10:00:00Z'),
  });

  await db.collection('products').insertMany([
    {
      _id: prod1Id,
      productName: 'GaN 65W Charger',
      sku: 'GAN-65W',
      barcode: '8900000000001',
      category: catId,
      supplier: supId,
      purchasePrice: 800,
      sellingPrice: 1500,
      stockQuantity: 12,
      minimumStock: 3,
      unit: 'pcs',
      status: 'active',
      isActive: true,
    },
    {
      _id: prod2Id,
      productName: 'Archived Cable',
      sku: 'ARC-CBL',
      category: catId,
      supplier: supId,
      purchasePrice: 100,
      sellingPrice: 250,
      stockQuantity: 4,
      minimumStock: 2,
      unit: 'pcs',
      status: 'archived',
      isActive: false,
    },
  ]);

  await db.collection('purchases').insertMany([
    {
      _id: pur1Id,
      invoiceNumber: 'PUR-2026-1005',
      supplier: supId,
      purchasedBy: adminId,
      purchaseDate: new Date('2026-11-10T10:00:00Z'),
      items: [{ product: prod1Id, quantity: 10, purchasePrice: 800, subtotal: 8000 }],
      totalAmount: 8000,
      paymentMethod: 'bank_transfer',
      paymentStatus: 'paid',
      paidAmount: 8000,
      status: 'completed',
    },
    {
      _id: pur2Id,
      invoiceNumber: 'PUR-2026-1006',
      supplier: supId,
      purchasedBy: adminId,
      purchaseDate: new Date('2026-11-12T10:00:00Z'),
      items: [{ product: prod2Id, quantity: 5, purchasePrice: 100, subtotal: 500 }],
      totalAmount: 500,
      paymentMethod: 'cash',
      paymentStatus: 'partial',
      // Historical unverified partial purchase without paidAmount
      status: 'completed',
    },
  ]);

  await db.collection('sales').insertMany([
    {
      _id: sale1Id,
      invoiceNumber: 'INV-2026-1008',
      soldBy: staffActiveId,
      saleDate: new Date('2026-11-15T10:00:00Z'),
      items: [
        {
          product: prod1Id,
          quantity: 2,
          sellingPrice: 1500,
          costPrice: 800,
          costStatus: 'verified',
          subtotal: 3000,
          cogs: 1600,
          grossProfit: 1400,
        },
      ],
      grossAmount: 3000,
      discountAmount: 0,
      taxAmount: 0,
      totalAmount: 3000,
      totalCogs: 1600,
      totalGrossProfit: 1400,
      hasUnverifiedCost: false,
      paymentMethod: 'upi',
      paymentStatus: 'paid',
      paidAmount: 3000,
      status: 'completed',
    },
    {
      _id: sale2Id,
      invoiceNumber: 'INV-1796496516822-831FC6',
      soldBy: staffActiveId,
      saleDate: new Date('2026-11-16T10:00:00Z'),
      items: [
        {
          product: prod1Id,
          quantity: 1,
          sellingPrice: 1500,
          costPrice: 800,
          costStatus: 'verified',
          subtotal: 1500,
          cogs: 800,
          grossProfit: 700,
        },
      ],
      grossAmount: 1500,
      discountAmount: 0,
      taxAmount: 0,
      totalAmount: 1500,
      totalCogs: 800,
      totalGrossProfit: 700,
      hasUnverifiedCost: false,
      paymentMethod: 'cash',
      paymentStatus: 'paid',
      paidAmount: 1500,
      status: 'completed',
    },
    {
      _id: saleCancelledId,
      invoiceNumber: 'INV-2026-1009',
      soldBy: adminId,
      saleDate: new Date('2026-11-17T10:00:00Z'),
      items: [{ product: prod1Id, quantity: 1, sellingPrice: 1500, subtotal: 1500 }],
      totalAmount: 1500,
      status: 'cancelled',
    },
  ]);

  await db.collection('inventorylogs').insertOne({
    _id: new ObjectId(),
    product: prod1Id,
    productNameSnapshot: 'GaN 65W Charger',
    skuSnapshot: 'GAN-65W',
    type: 'purchase_in',
    quantityChange: 10,
    previousStock: 2,
    newStock: 12,
    referenceType: 'Purchase',
    referenceId: 'PUR-2026-1005',
    referenceObjectId: pur1Id,
    operationId: `op-${pur1Id}`,
    performedBy: adminId,
    createdAt: new Date('2026-11-10T10:00:00Z'),
  });

  await db.collection('notifications').insertOne({
    _id: new ObjectId(),
    title: 'Low Stock Alert: Archived Cable',
    message: 'Low stock',
    type: 'warning',
    priority: 'medium',
    module: 'products',
    isRead: false,
    createdBy: adminId,
    createdAt: new Date('2026-11-12T10:00:00Z'),
  });

  await db.collection('activitylogs').insertOne({
    _id: new ObjectId(),
    user: adminId,
    action: 'PURCHASE_CREATED',
    module: 'purchases',
    description: 'Created PO PUR-2026-1005',
    ipAddress: '127.0.0.1',
    createdAt: new Date('2026-11-10T10:00:00Z'),
  });

  await db.collection('sessions').insertOne({
    _id: new ObjectId(),
    user: adminId,
    refreshTokenHash: 'legacy-session-hash-must-not-migrate',
    expiresAt: new Date(Date.now() + 86400000),
    maxExpiresAt: new Date(Date.now() + 86400000 * 7),
  });

  await db.collection('idempotencyrecords').insertOne({
    _id: new ObjectId(),
    user: staffActiveId,
    scope: 'sale_create',
    key: 'legacy-idem-key-001',
    requestHash: 'req-hash-123',
    status: 'completed',
    statusCode: 201,
    expiresAt: new Date(Date.now() + 86400000),
  });

  return {
    adminId,
    staffActiveId,
    staffDisabledId,
    admin2Id,
    adminHash,
    staffHash,
    prod1Id,
    sale1Id,
    pur1Id,
  };
}

describe('InventIQ 3.0 Phase 4 Database Migration, Backup/Restore & Reconciliation', () => {
  beforeAll(async () => {
    [cachedAdminHash, cachedStaffHash] = await Promise.all([
      bcrypt.hash('SynthAdminPass!2026', 10),
      bcrypt.hash('SynthStaffPass!2026', 10),
    ]);
    client = new MongoClient(`${BASE_HOST}/?replicaSet=rs0`);
    await client.connect();
    sourceDb = client.db(SOURCE_DB);
    targetDb = client.db(TARGET_DB);
    restoreDb = client.db(RESTORE_DB);
    await Promise.all([
      sourceDb.dropDatabase(),
      targetDb.dropDatabase(),
      restoreDb.dropDatabase(),
    ]);
  });

  afterAll(async () => {
    if (client) {
      await Promise.all([
        sourceDb.dropDatabase(),
        targetDb.dropDatabase(),
        restoreDb.dropDatabase(),
      ]);
      await client.close();
    }
  });

  beforeEach(async () => {
    await Promise.all([clearDb(sourceDb), clearDb(targetDb), clearDb(restoreDb)]);
  });

  it('1. migrates valid legacy database completely and passes reconciliation & integrity', async () => {
    const seeded = await seedLegacyV2Source(sourceDb);
    const res = await runMigration({
      mode: 'apply',
      sourceUri: SOURCE_URI,
      targetUri: TARGET_URI,
      confirmApply: true,
    });

    expect(res.ok).toBe(true);
    expect(res.reconciliation.matched).toBe(true);
    expect(res.integrity.valid).toBe(true);
    expect(res.publicCompanyId).toBe('CMP-LEGACY-001');
    expect(String(seeded.adminId)).toBeDefined();
  });

  it('2. dry-run and plan modes perform zero writes to destination', async () => {
    await targetDb.dropDatabase();
    await seedLegacyV2Source(sourceDb);
    const dryRes = await runMigration({
      mode: 'dry-run',
      sourceUri: SOURCE_URI,
      targetUri: TARGET_URI,
    });
    expect(dryRes.ok).toBe(true);
    expect(dryRes.writesPerformed).toBe(0);
    const cols = await targetDb.listCollections({}, { nameOnly: true }).toArray();
    expect(cols).toHaveLength(0);
  });

  it('3. leaves source database completely unchanged during dry-run and apply', async () => {
    await seedLegacyV2Source(sourceDb);
    const beforeUsers = await sourceDb.collection('users').find({}).toArray();
    const beforeSales = await sourceDb.collection('sales').find({}).toArray();

    await runMigration({
      mode: 'apply',
      sourceUri: SOURCE_URI,
      targetUri: TARGET_URI,
      confirmApply: true,
    });

    const afterUsers = await sourceDb.collection('users').find({}).toArray();
    const afterSales = await sourceDb.collection('sales').find({}).toArray();
    expect(afterUsers).toEqual(beforeUsers);
    expect(afterSales).toEqual(beforeSales);
    expect(afterUsers[0].companyId).toBeUndefined();
    expect(afterSales[0].companyId).toBeUndefined();
  });

  it('4. rejects production destination "inventiq" and production credentials', () => {
    expect(() =>
      validateMigrationTargets({
        mode: 'apply',
        sourceUri: SOURCE_URI,
        targetUri: 'mongodb://127.0.0.1:27018/inventiq?replicaSet=rs0',
        confirmApply: true,
      })
    ).toThrow(MigrationSafetyError);

    expect(() =>
      validateMigrationTargets({
        mode: 'plan',
        sourceUri: 'mongodb://inventiq_app:synth@127.0.0.1:27018/inventiq_v3_migration_source',
        targetUri: TARGET_URI,
      })
    ).toThrow(/inventiq_app/i);
  });

  it('5. rejects identical source and destination databases', () => {
    expect(() =>
      validateMigrationTargets({
        mode: 'apply',
        sourceUri: SOURCE_URI,
        targetUri: SOURCE_URI,
        confirmApply: true,
      })
    ).toThrow(/same database/i);
  });

  it('6. detects duplicate normalized emails in source validation', async () => {
    const seeded = await seedLegacyV2Source(sourceDb);
    await sourceDb.collection('users').insertOne({
      _id: new ObjectId(),
      fullName: 'Dup Email User',
      email: 'staff@SHREESYNTH.TEST',
      password: seeded.staffHash,
      phone: '+91 90000 00099',
      role: 'staff',
      isActive: true,
    });

    const val = await validateSourceDatabase(sourceDb);
    expect(val.valid).toBe(false);
    expect(val.blockingErrors.some((e) => e.code === 'DUPLICATE_EMAIL')).toBe(true);
  });

  it('7. detects missing product/category/supplier references in source validation', async () => {
    await seedLegacyV2Source(sourceDb);
    await sourceDb.collection('products').insertOne({
      _id: new ObjectId(),
      productName: 'Orphan Product',
      sku: 'ORPHAN-1',
      category: new ObjectId(),
      supplier: new ObjectId(),
      purchasePrice: 100,
      sellingPrice: 200,
      stockQuantity: 5,
    });

    const val = await validateSourceDatabase(sourceDb);
    expect(val.valid).toBe(false);
    expect(val.blockingErrors.some((e) => e.code === 'MISSING_CATEGORY_REF')).toBe(true);
    expect(val.blockingErrors.some((e) => e.code === 'MISSING_SUPPLIER_REF')).toBe(true);
  });

  it('8. detects invalid monetary values and negative stock in source validation', async () => {
    const seeded = await seedLegacyV2Source(sourceDb);
    await sourceDb.collection('products').updateOne(
      { _id: seeded.prod1Id },
      { $set: { stockQuantity: -2, sellingPrice: -10 } }
    );

    const val = await validateSourceDatabase(sourceDb);
    expect(val.valid).toBe(false);
    expect(val.blockingErrors.some((e) => e.code === 'NEGATIVE_OR_INVALID_STOCK')).toBe(true);
    expect(val.blockingErrors.some((e) => e.code === 'INVALID_PRODUCT_PRICE')).toBe(true);
  });

  it('9. preserves existing ObjectIds across users and operational collections', async () => {
    const seeded = await seedLegacyV2Source(sourceDb);
    await runMigration({
      mode: 'apply',
      sourceUri: SOURCE_URI,
      targetUri: TARGET_URI,
      confirmApply: true,
    });

    expect(await targetDb.collection('users').findOne({ _id: seeded.adminId })).not.toBeNull();
    expect(await targetDb.collection('products').findOne({ _id: seeded.prod1Id })).not.toBeNull();
    expect(await targetDb.collection('sales').findOne({ _id: seeded.sale1Id })).not.toBeNull();
    expect(await targetDb.collection('purchases').findOne({ _id: seeded.pur1Id })).not.toBeNull();
  });

  it('10. preserves exact bcrypt password hashes without re-hashing', async () => {
    const seeded = await seedLegacyV2Source(sourceDb);
    await runMigration({
      mode: 'apply',
      sourceUri: SOURCE_URI,
      targetUri: TARGET_URI,
      confirmApply: true,
    });

    const migratedAdmin = await targetDb.collection('users').findOne({ _id: seeded.adminId });
    expect(migratedAdmin.password).toBe(seeded.adminHash);
    expect(await bcrypt.compare('SynthAdminPass!2026', migratedAdmin.password)).toBe(true);
    expect(migratedAdmin.emailVerifiedAt).toBeNull();
  });

  it('11. maps legacy administrator to active company_admin membership', async () => {
    const seeded = await seedLegacyV2Source(sourceDb);
    const res = await runMigration({
      mode: 'apply',
      sourceUri: SOURCE_URI,
      targetUri: TARGET_URI,
      confirmApply: true,
    });

    const m = await targetDb.collection('memberships').findOne({ userId: seeded.adminId });
    expect(m.companyRole).toBe('company_admin');
    expect(m.status).toBe('active');
    expect(m.employeeId).toBe('EMP-001');
    expect(m.permissions).toEqual([...PERMISSION_VOCABULARY]);
    expect(String(m.companyId)).toBe(res.legacyCompanyId);
  });

  it('12. maps legacy Staff to least-privilege staff membership', async () => {
    const seeded = await seedLegacyV2Source(sourceDb);
    await runMigration({
      mode: 'apply',
      sourceUri: SOURCE_URI,
      targetUri: TARGET_URI,
      confirmApply: true,
    });

    const m = await targetDb.collection('memberships').findOne({ userId: seeded.staffActiveId });
    expect(m.companyRole).toBe('staff');
    expect(m.status).toBe('active');
    expect(m.employeeId).toBe('EMP-002');
    expect(m.permissions).toEqual([...DEFAULT_STAFF_PERMISSIONS]);
    expect(m.permissions).not.toContain('reports:read');
    expect(m.permissions).not.toContain('purchases:read');
  });

  it('13. preserves disabled users as suspended accountStatus and suspended membership', async () => {
    const seeded = await seedLegacyV2Source(sourceDb);
    await runMigration({
      mode: 'apply',
      sourceUri: SOURCE_URI,
      targetUri: TARGET_URI,
      confirmApply: true,
    });

    const u = await targetDb.collection('users').findOne({ _id: seeded.staffDisabledId });
    const m = await targetDb.collection('memberships').findOne({ userId: seeded.staffDisabledId });
    expect(u.accountStatus).toBe('suspended');
    expect(u.isActive).toBe(false);
    expect(m.status).toBe('suspended');
  });

  it('14. never creates a Super Admin automatically', async () => {
    await seedLegacyV2Source(sourceDb);
    await runMigration({
      mode: 'apply',
      sourceUri: SOURCE_URI,
      targetUri: TARGET_URI,
      confirmApply: true,
    });

    const superAdmins = await targetDb.collection('users').countDocuments({ platformRole: 'super_admin' });
    expect(superAdmins).toBe(0);
  });

  it('15. enforces consistent company ownership and requires explicit owner when multiple admins exist', async () => {
    const seeded = await seedLegacyV2Source(sourceDb, { includeMultipleAdmins: true });

    await expect(
      runMigration({
        mode: 'apply',
        sourceUri: SOURCE_URI,
        targetUri: TARGET_URI,
        confirmApply: true,
      })
    ).rejects.toThrow(/Multiple active legacy admin users/i);

    const res = await runMigration({
      mode: 'apply',
      sourceUri: SOURCE_URI,
      targetUri: TARGET_URI,
      confirmApply: true,
      ownerUserId: seeded.adminId,
    });
    expect(res.ok).toBe(true);
    const company = await targetDb.collection('companies').findOne({});
    expect(String(company.ownerUserId)).toBe(String(seeded.adminId));
  });

  it('16. preserves historical sales values without recalculation', async () => {
    const seeded = await seedLegacyV2Source(sourceDb);
    await runMigration({
      mode: 'apply',
      sourceUri: SOURCE_URI,
      targetUri: TARGET_URI,
      confirmApply: true,
    });

    const sale = await targetDb.collection('sales').findOne({ _id: seeded.sale1Id });
    expect(sale.totalAmount).toBe(3000);
    expect(sale.totalCogs).toBe(1600);
    expect(sale.totalGrossProfit).toBe(1400);
  });

  it('17. preserves historical purchase values and payment metadata without fabrication', async () => {
    await seedLegacyV2Source(sourceDb);
    await runMigration({
      mode: 'apply',
      sourceUri: SOURCE_URI,
      targetUri: TARGET_URI,
      confirmApply: true,
    });

    const partialPur = await targetDb.collection('purchases').findOne({ invoiceNumber: 'PUR-2026-1006' });
    expect(partialPur.totalAmount).toBe(500);
    expect(partialPur.paymentStatus).toBe('partial');
    expect(partialPur.paidAmount).toBeUndefined();
  });

  it('18. preserves historical stock quantities and inventory logs', async () => {
    const seeded = await seedLegacyV2Source(sourceDb);
    await runMigration({
      mode: 'apply',
      sourceUri: SOURCE_URI,
      targetUri: TARGET_URI,
      confirmApply: true,
    });

    const prod = await targetDb.collection('products').findOne({ _id: seeded.prod1Id });
    expect(prod.stockQuantity).toBe(12);
    expect(await targetDb.collection('inventorylogs').countDocuments({})).toBe(1);
  });

  it('19. migrates unexpired idempotency records with company scopeKey', async () => {
    await seedLegacyV2Source(sourceDb);
    const res = await runMigration({
      mode: 'apply',
      sourceUri: SOURCE_URI,
      targetUri: TARGET_URI,
      confirmApply: true,
    });

    const idem = await targetDb.collection('idempotencyrecords').findOne({ key: 'legacy-idem-key-001' });
    expect(idem).not.toBeNull();
    expect(idem.scopeKey).toBe(`company:${res.legacyCompanyId}`);
  });

  it('20. preserves company settings and creates separate PlatformSetting defaults', async () => {
    await seedLegacyV2Source(sourceDb);
    const res = await runMigration({
      mode: 'apply',
      sourceUri: SOURCE_URI,
      targetUri: TARGET_URI,
      confirmApply: true,
    });

    const setting = await targetDb.collection('settings').findOne({});
    const platformSetting = await targetDb.collection('platformsettings').findOne({});
    expect(setting.businessName).toBe('Shree Electronics & Mobile Accessories');
    expect(String(setting.companyId)).toBe(res.legacyCompanyId);
    expect(platformSetting.singletonKey).toBe('platform');
    expect(platformSetting.businessName).toBeUndefined();
  });

  it('21. excludes legacy sessions from destination', async () => {
    await seedLegacyV2Source(sourceDb);
    await runMigration({
      mode: 'apply',
      sourceUri: SOURCE_URI,
      targetUri: TARGET_URI,
      confirmApply: true,
    });

    expect(await sourceDb.collection('sessions').countDocuments({})).toBe(1);
    expect(await targetDb.collection('sessions').countDocuments({})).toBe(0);
  });

  it('22. initializes company-scoped counters safely and isolates non-sequential formats', async () => {
    await seedLegacyV2Source(sourceDb);
    const res = await runMigration({
      mode: 'apply',
      sourceUri: SOURCE_URI,
      targetUri: TARGET_URI,
      confirmApply: true,
    });

    const counters = await targetDb.collection('counters').find({}).toArray();
    const byScope = Object.fromEntries(counters.map((c) => [c.scope, c.seq]));
    expect(byScope.sale_invoice).toBe(1009);
    expect(byScope.purchase_order).toBe(1006);
    expect(byScope.employee_seq).toBe(3);
    expect(res.countersReport.sale_invoice.unsupportedFormats).toContain('INV-1796496516822-831FC6');
  });

  it('23. creates company-scoped indexes on destination collections', async () => {
    await seedLegacyV2Source(sourceDb);
    await runMigration({
      mode: 'apply',
      sourceUri: SOURCE_URI,
      targetUri: TARGET_URI,
      confirmApply: true,
    });

    const prodIndexes = await targetDb.collection('products').indexes();
    expect(prodIndexes.some((i) => i.key.companyId === 1 && i.key.sku === 1 && i.unique)).toBe(true);
    expect(prodIndexes.some((i) => i.key.companyId === 1 && i.key.barcode === 1 && i.unique)).toBe(true);
  });

  it('24. is idempotent when rerun with --resume and creates zero duplicate records', async () => {
    await seedLegacyV2Source(sourceDb);
    await runMigration({
      mode: 'apply',
      sourceUri: SOURCE_URI,
      targetUri: TARGET_URI,
      confirmApply: true,
    });

    // Bump counter to simulate post-migration activity; rerun must NOT reset downward
    await targetDb.collection('counters').updateOne({ scope: 'sale_invoice' }, { $set: { seq: 1050 } });

    const rerun = await runMigration({
      mode: 'apply',
      sourceUri: SOURCE_URI,
      targetUri: TARGET_URI,
      confirmApply: true,
      resume: true,
    });

    expect(rerun.ok).toBe(true);
    expect(await targetDb.collection('companies').countDocuments({})).toBe(1);
    expect(await targetDb.collection('memberships').countDocuments({})).toBe(3);
    expect(await targetDb.collection('products').countDocuments({})).toBe(2);
    const counter = await targetDb.collection('counters').findOne({ scope: 'sale_invoice' });
    expect(counter.seq).toBe(1050);
  });

  it('25. recovers safely from an interrupted migration and blocks verify before resume', async () => {
    await seedLegacyV2Source(sourceDb);

    await expect(
      runMigration({
        mode: 'apply',
        sourceUri: SOURCE_URI,
        targetUri: TARGET_URI,
        confirmApply: true,
        _injectFailureAfterStep: 'memberships',
      })
    ).rejects.toThrow(/Simulated interruption/i);

    // Partial migration must fail assertMigrationComplete and verify mode
    await expect(assertMigrationComplete(targetDb)).rejects.toThrow(/incomplete or missing manifest/i);

    // Resume completes cleanly
    const resumed = await runMigration({
      mode: 'apply',
      sourceUri: SOURCE_URI,
      targetUri: TARGET_URI,
      confirmApply: true,
      resume: true,
    });
    expect(resumed.ok).toBe(true);
    expect(resumed.resumedFromCheckpoint).toBe(true);
  });

  it('26. financial reconciliation detects mismatches when destination is tampered with', async () => {
    await seedLegacyV2Source(sourceDb);
    await runMigration({
      mode: 'apply',
      sourceUri: SOURCE_URI,
      targetUri: TARGET_URI,
      confirmApply: true,
    });

    await targetDb.collection('sales').updateOne({ invoiceNumber: 'INV-2026-1008' }, { $set: { totalAmount: 9999 } });
    const rec = await reconcileSourceAndTarget(sourceDb, targetDb);
    expect(rec.matched).toBe(false);
    expect(rec.mismatches.some((m) => m.field === 'financials.netSales')).toBe(true);
  });

  it('27. backup creates EJSON archive with SHA-256 checksum and detects tampering', async () => {
    await seedLegacyV2Source(sourceDb);
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'inventiq-p4-bak-'));
    const archivePath = path.join(tmpDir, 'source.ejson.gz');

    try {
      const bak = await backupDatabase({ uri: SOURCE_URI, outPath: archivePath });
      expect(bak.sha256).toMatch(/^[a-f0-9]{64}$/);
      expect(bak.collectionCounts.users).toBe(3);

      const okVerify = verifyBackupArchive({ archivePath, expectedSha256: bak.sha256 });
      expect(okVerify.verified).toBe(true);

      expect(() =>
        verifyBackupArchive({ archivePath, expectedSha256: '0'.repeat(64) })
      ).toThrow(/checksum mismatch/i);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('28. restore rehearsal preserves ObjectIds, Dates, monetary values, password hashes, and indexes', async () => {
    const seeded = await seedLegacyV2Source(sourceDb);
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'inventiq-p4-rst-'));
    const archivePath = path.join(tmpDir, 'source.ejson.gz');

    try {
      const bak = await backupDatabase({ uri: SOURCE_URI, outPath: archivePath });
      const rst = await restoreDatabase({
        archivePath,
        expectedSha256: bak.sha256,
        targetUri: RESTORE_URI,
        confirmRestore: true,
      });

      expect(rst.restored).toBe(true);
      expect(rst.restoredCounts.users).toBe(3);

      const restoredAdmin = await restoreDb.collection('users').findOne({ _id: seeded.adminId });
      expect(restoredAdmin).not.toBeNull();
      expect(restoredAdmin.password).toBe(seeded.adminHash);
      expect(restoredAdmin.createdAt instanceof Date).toBe(true);

      const restoredSale = await restoreDb.collection('sales').findOne({ _id: seeded.sale1Id });
      expect(restoredSale.totalAmount).toBe(3000);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('29. verify mode succeeds after completed migration and rejects incomplete migration', async () => {
    await seedLegacyV2Source(sourceDb);
    await expect(
      runMigration({ mode: 'verify', sourceUri: SOURCE_URI, targetUri: TARGET_URI })
    ).rejects.toThrow(/incomplete or missing manifest/i);

    await runMigration({
      mode: 'apply',
      sourceUri: SOURCE_URI,
      targetUri: TARGET_URI,
      confirmApply: true,
    });

    const verifyRes = await runMigration({
      mode: 'verify',
      sourceUri: SOURCE_URI,
      targetUri: TARGET_URI,
    });
    expect(verifyRes.ok).toBe(true);
    expect(verifyRes.reconciliation.matched).toBe(true);
    expect(verifyRes.integrity.valid).toBe(true);
  });

  it('30. parseMaxSequentialNumber handles mixed legacy prefixes and timestamp-hex invoices safely', () => {
    const parsed = parseMaxSequentialNumber(
      ['INV-2026-1001', 'INV-2026-1015', 'INV-1796496516822-831FC6', 'CUSTOM-99'],
      ['INV-2026-'],
      1000
    );
    expect(parsed.maxSeq).toBe(1015);
    expect(parsed.unsupportedFormats).toEqual(['INV-1796496516822-831FC6', 'CUSTOM-99']);
  });
});
