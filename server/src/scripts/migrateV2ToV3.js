#!/usr/bin/env node
const path = require('path');
const { MongoClient, ObjectId } = require('mongodb');
const {
  MIGRATION_VERSION,
  MANIFEST_COLLECTION,
  MigrationSafetyError,
  validateMigrationTargets,
  assertDestinationReadyForApply,
  assertMigrationComplete,
} = require('../migration/migrationSafety');
const { validateSourceDatabase } = require('../migration/sourceValidator');
const {
  computeFinancialSnapshot,
  reconcileSourceAndTarget,
  verifyTargetIntegrity,
} = require('../migration/financialReconciler');
const { backupDatabase, verifyBackupArchive, restoreDatabase } = require('../migration/backupRestore');
const { PERMISSION_VOCABULARY, DEFAULT_STAFF_PERMISSIONS } = require('../utils/permissions');
const PlatformAuditLog = require('../models/PlatformAuditLog');
const { escapeRegex } = require('../middleware/securityMiddleware');

const LEGACY_PUBLIC_COMPANY_ID = 'CMP-LEGACY-001';
const DEFAULT_LEGACY_BUSINESS_NAME = 'Shree Electronics & Mobile Accessories';
const BATCH_SIZE = 250;

function parseMaxSequentialNumber(values = [], prefixes = [], floor = 0) {
  let maxSeq = floor;
  const unsupportedFormats = [];
  const regexes = prefixes
    .filter(Boolean)
    .map((p) => new RegExp(`^${escapeRegex(String(p).trim().toUpperCase())}(\\d+)$`));

  for (const raw of values) {
    const str = String(raw || '').trim().toUpperCase();
    if (!str) continue;
    let matched = false;
    for (const rx of regexes) {
      const m = str.match(rx);
      if (m) {
        const n = Number(m[1]);
        if (Number.isSafeInteger(n) && n > maxSeq) {
          maxSeq = n;
        }
        matched = true;
        break;
      }
    }
    if (!matched) {
      unsupportedFormats.push(str);
    }
  }

  return { maxSeq, unsupportedFormats };
}

async function upsertBatchById(targetCol, docs) {
  if (!docs || docs.length === 0) return { upserted: 0, matched: 0 };
  let upserted = 0;
  let matched = 0;

  for (let i = 0; i < docs.length; i += BATCH_SIZE) {
    const chunk = docs.slice(i, i + BATCH_SIZE);
    const ops = chunk.map((doc) => ({
      updateOne: {
        filter: { _id: doc._id },
        update: { $setOnInsert: doc },
        upsert: true,
      },
    }));
    const res = await targetCol.bulkWrite(ops, { ordered: true });
    upserted += res.upsertedCount || 0;
    matched += res.matchedCount || 0;
  }
  return { upserted, matched };
}

async function ensureTargetIndexes(targetDb) {
  const indexOps = [
    ['users', { email: 1 }, { unique: true, name: 'email_1' }],
    ['users', { platformRole: 1, accountStatus: 1 }, { name: 'platformRole_1_accountStatus_1' }],
    [
      'users',
      { platformRole: 1 },
      { unique: true, partialFilterExpression: { platformRole: 'super_admin' }, name: 'platformRole_1_super_admin_singleton' },
    ],
    ['sessions', { expiresAt: 1 }, { expireAfterSeconds: 0, name: 'expiresAt_ttl' }],
    ['companies', { publicCompanyId: 1 }, { unique: true, name: 'publicCompanyId_1' }],
    ['companies', { status: 1, createdAt: -1 }, { name: 'status_1_createdAt_-1' }],
    ['memberships', { companyId: 1, userId: 1 }, { unique: true, name: 'companyId_1_userId_1' }],
    [
      'memberships',
      { userId: 1 },
      { unique: true, partialFilterExpression: { status: 'active' }, name: 'userId_1_active_unique' },
    ],
    [
      'memberships',
      { companyId: 1, employeeId: 1 },
      { unique: true, partialFilterExpression: { employeeId: { $gt: '' } }, name: 'companyId_1_employeeId_1' },
    ],
    ['companyinvites', { codeDigest: 1 }, { unique: true, name: 'codeDigest_1' }],
    [
      'companyinvites',
      { companyId: 1 },
      { unique: true, partialFilterExpression: { status: 'active' }, name: 'companyId_1_active_invite' },
    ],
    [
      'connectionrequests',
      { companyId: 1, requesterUserId: 1 },
      { unique: true, partialFilterExpression: { status: 'pending' }, name: 'companyId_1_requester_pending' },
    ],
    ['platformsettings', { singletonKey: 1 }, { unique: true, name: 'singletonKey_1' }],
    ['settings', { companyId: 1 }, { unique: true, name: 'companyId_1' }],
    ['counters', { companyId: 1, scope: 1 }, { unique: true, name: 'companyId_1_scope_1' }],
    ['categories', { companyId: 1, categoryName: 1 }, { unique: true, name: 'companyId_1_categoryName_1' }],
    [
      'suppliers',
      { companyId: 1, gstNumber: 1 },
      {
        unique: true,
        partialFilterExpression: { gstNumber: { $type: 'string', $gt: '' } },
        name: 'companyId_1_gstNumber_1',
      },
    ],
    ['products', { companyId: 1, sku: 1 }, { unique: true, name: 'companyId_1_sku_1' }],
    [
      'products',
      { companyId: 1, barcode: 1 },
      {
        unique: true,
        partialFilterExpression: { barcode: { $type: 'string', $gt: '' } },
        name: 'companyId_1_barcode_1',
      },
    ],
    ['products', { companyId: 1, status: 1, category: 1, stockQuantity: 1 }, { name: 'companyId_1_status_cat_stock' }],
    ['purchases', { companyId: 1, invoiceNumber: 1 }, { unique: true, name: 'companyId_1_invoiceNumber_1' }],
    ['purchases', { companyId: 1, status: 1, purchaseDate: -1 }, { name: 'companyId_1_status_purchaseDate_-1' }],
    ['sales', { companyId: 1, invoiceNumber: 1 }, { unique: true, name: 'companyId_1_invoiceNumber_1' }],
    ['sales', { companyId: 1, status: 1, saleDate: -1 }, { name: 'companyId_1_status_saleDate_-1' }],
    [
      'inventorylogs',
      { companyId: 1, operationId: 1, product: 1, type: 1 },
      { unique: true, name: 'companyId_1_op_prod_type' },
    ],
    ['inventorylogs', { companyId: 1, product: 1, createdAt: -1 }, { name: 'companyId_1_product_1_createdAt_-1' }],
    [
      'idempotencyrecords',
      { scopeKey: 1, user: 1, scope: 1, key: 1 },
      { unique: true, name: 'scopeKey_1_user_1_scope_1_key_1' },
    ],
    ['idempotencyrecords', { expiresAt: 1 }, { expireAfterSeconds: 0, name: 'expiresAt_ttl' }],
    ['notifications', { companyId: 1, isRead: 1, module: 1, createdAt: -1 }, { name: 'companyId_1_isRead_module' }],
    ['notifications', { scope: 1, recipientUserId: 1, createdAt: -1 }, { name: 'scope_1_recipientUserId_1_createdAt_-1' }],
    ['activitylogs', { companyId: 1, createdAt: -1 }, { name: 'companyId_1_createdAt_-1' }],
  ];

  const createdIndexes = [];
  for (const [colName, keys, opts] of indexOps) {
    const name = await targetDb.collection(colName).createIndex(keys, opts);
    createdIndexes.push(`${colName}.${name}`);
  }
  return createdIndexes;
}

function selectOwnerAdmin(users, ownerUserId = null) {
  const activeAdmins = users.filter((u) => u.role === 'admin' && u.isActive !== false);
  if (ownerUserId) {
    const match = activeAdmins.find((u) => String(u._id) === String(ownerUserId));
    if (!match) {
      throw new MigrationSafetyError(
        `Specified ownerUserId "${ownerUserId}" is not an active legacy admin.`,
        'INVALID_OWNER_SELECTION'
      );
    }
    return match;
  }
  if (activeAdmins.length > 1) {
    throw new MigrationSafetyError(
      'Multiple active legacy admin users exist; specify ownerUserId explicitly.',
      'AMBIGUOUS_COMPANY_OWNER'
    );
  }
  if (activeAdmins.length === 0) {
    throw new MigrationSafetyError('No active legacy admin user found.', 'NO_ACTIVE_ADMIN');
  }
  return activeAdmins[0];
}

async function runMigration(options = {}) {
  const validated = validateMigrationTargets(options);
  const { mode, sourceUri, sourceDbName, targetUri, targetDbName, resume } = validated;
  const { ownerUserId = null, _injectFailureAfterStep = null } = options;

  const sourceClient = new MongoClient(sourceUri);
  const targetClient = new MongoClient(targetUri);

  await Promise.all([sourceClient.connect(), targetClient.connect()]);

  try {
    const sourceDb = sourceClient.db(sourceDbName);
    const targetDb = targetClient.db(targetDbName);

    if (mode === 'verify') {
      const manifest = await assertMigrationComplete(targetDb);
      const reconciliation = await reconcileSourceAndTarget(sourceDb, targetDb);
      const integrity = await verifyTargetIntegrity(sourceDb, targetDb, manifest.legacyCompanyId);
      return {
        mode,
        migrationVersion: MIGRATION_VERSION,
        sourceDb: sourceDbName,
        targetDb: targetDbName,
        manifest,
        reconciliation,
        integrity,
        ok: reconciliation.matched && integrity.valid,
      };
    }

    const validation = await validateSourceDatabase(sourceDb);
    const sourceSnapshot = await computeFinancialSnapshot(sourceDb);

    if (!validation.valid) {
      return {
        mode,
        migrationVersion: MIGRATION_VERSION,
        sourceDb: sourceDbName,
        targetDb: targetDbName,
        ok: false,
        validation,
        sourceSnapshot,
      };
    }

    if (mode === 'plan' || mode === 'dry-run') {
      const users = await sourceDb.collection('users').find({}).toArray();
      const ownerAdmin = selectOwnerAdmin(users, ownerUserId);
      return {
        mode,
        migrationVersion: MIGRATION_VERSION,
        sourceDb: sourceDbName,
        targetDb: targetDbName,
        ok: true,
        writesPerformed: 0,
        plannedOwnerUserId: String(ownerAdmin._id),
        validation,
        sourceSnapshot,
      };
    }

    // mode === 'apply'
    const existingManifest = await assertDestinationReadyForApply(targetDb, { resume });
    const users = await sourceDb.collection('users').find({}).toArray();
    const settings = await sourceDb.collection('settings').find({}).toArray();
    const legacySetting = settings[0];
    const ownerAdmin = selectOwnerAdmin(users, ownerUserId);

    const existingCompany = await targetDb
      .collection('companies')
      .findOne({ publicCompanyId: LEGACY_PUBLIC_COMPANY_ID });
    const legacyCompanyId = existingCompany
      ? existingCompany._id
      : existingManifest?.legacyCompanyId || new ObjectId();

    const migrationId = existingManifest?.migrationId || `mig-${Date.now()}`;
    const manifestCol = targetDb.collection(MANIFEST_COLLECTION);

    await manifestCol.updateOne(
      { migrationId },
      {
        $set: {
          migrationVersion: MIGRATION_VERSION,
          status: 'in_progress',
          sourceDb: sourceDbName,
          targetDb: targetDbName,
          legacyCompanyId,
          publicCompanyId: LEGACY_PUBLIC_COMPANY_ID,
          ownerUserId: ownerAdmin._id,
          updatedAt: new Date(),
        },
        $setOnInsert: {
          migrationId,
          startedAt: new Date(),
          checkpoints: {},
        },
      },
      { upsert: true }
    );

    const markCheckpoint = async (stepName, stats) => {
      await manifestCol.updateOne(
        { migrationId },
        {
          $set: {
            [`checkpoints.${stepName}`]: { completedAt: new Date(), ...stats },
            updatedAt: new Date(),
          },
        }
      );
    };

    try {
      // 1. Company creation (exactly one legacy company, idempotent by publicCompanyId)
      const companyDoc = {
        _id: legacyCompanyId,
        publicCompanyId: LEGACY_PUBLIC_COMPANY_ID,
        companyName: legacySetting.businessName || DEFAULT_LEGACY_BUSINESS_NAME,
        legalBusinessName: legacySetting.businessName || DEFAULT_LEGACY_BUSINESS_NAME,
        businessEmail: legacySetting.email || '',
        businessPhone: legacySetting.phone || '',
        gstNumber: legacySetting.gstNumber || '',
        address: {
          street: legacySetting.address || '',
          city: legacySetting.city || '',
          state: legacySetting.state || '',
          country: legacySetting.country || 'India',
          postalCode: legacySetting.postalCode || '',
        },
        logo: {
          url: legacySetting.businessLogo || '',
          updatedAt: legacySetting.businessLogo ? new Date() : null,
        },
        ownerUserId: ownerAdmin._id,
        status: 'active',
        onboardingStatus: 'completed',
        createdAt: legacySetting.createdAt || new Date(),
        updatedAt: new Date(),
      };
      await targetDb
        .collection('companies')
        .updateOne({ publicCompanyId: LEGACY_PUBLIC_COMPANY_ID }, { $setOnInsert: companyDoc }, { upsert: true });
      await markCheckpoint('company', { count: 1 });

      // 2. Users (preserve _id, password hash, timestamps; platformRole: 'user', emailVerifiedAt: null)
      const userDocs = users.map((u) => ({
        _id: u._id,
        employeeId: u.employeeId || '',
        fullName: u.fullName,
        email: String(u.email).trim().toLowerCase(),
        password: u.password,
        phone: u.phone,
        role: u.role,
        profileImage: u.profileImage || '',
        isActive: u.isActive !== false,
        lastLogin: u.lastLogin || null,
        passwordChangedAt: u.passwordChangedAt || null,
        failedLoginAttempts: u.failedLoginAttempts || 0,
        lockUntil: u.lockUntil || null,
        createdBy: u.createdBy || null,
        platformRole: 'user',
        accountType: u.role === 'admin' ? 'company_admin' : 'staff',
        emailVerifiedAt: null,
        accountStatus: u.isActive !== false ? 'active' : 'suspended',
        mfaEnabled: false,
        mfaSecretEncrypted: null,
        mfaRecoveryCodeHashes: [],
        createdAt: u.createdAt || new Date(),
        updatedAt: u.updatedAt || new Date(),
      }));
      const userStats = await upsertBatchById(targetDb.collection('users'), userDocs);
      await markCheckpoint('users', userStats);

      // 3. Memberships (1 per user, idempotent by { companyId, userId })
      let membershipUpserted = 0;
      for (const u of users) {
        const isAdmin = u.role === 'admin';
        const isActive = u.isActive !== false;
        const membershipDoc = {
          companyId: legacyCompanyId,
          userId: u._id,
          companyRole: isAdmin ? 'company_admin' : 'staff',
          employeeId: String(u.employeeId || '').trim().toUpperCase(),
          permissions: isAdmin ? [...PERMISSION_VOCABULARY] : [...DEFAULT_STAFF_PERMISSIONS],
          status: isActive ? 'active' : 'suspended',
          joinedAt: u.createdAt || new Date(),
          approvedBy: ownerAdmin._id,
          suspendedAt: isActive ? null : new Date(),
          revokedAt: null,
          statusReason: isActive ? '' : 'Preserved inactive legacy status during v2->v3 migration',
          createdAt: u.createdAt || new Date(),
          updatedAt: new Date(),
        };
        const res = await targetDb
          .collection('memberships')
          .updateOne(
            { companyId: legacyCompanyId, userId: u._id },
            { $setOnInsert: membershipDoc },
            { upsert: true }
          );
        membershipUpserted += res.upsertedCount || 0;
      }
      await markCheckpoint('memberships', { upserted: membershipUpserted, total: users.length });

      if (_injectFailureAfterStep === 'memberships') {
        throw new Error('Simulated interruption after memberships checkpoint');
      }

      // 4. Company Settings + PlatformSetting
      const companySettingDoc = {
        ...legacySetting,
        companyId: legacyCompanyId,
      };
      await targetDb
        .collection('settings')
        .updateOne({ companyId: legacyCompanyId }, { $setOnInsert: companySettingDoc }, { upsert: true });

      await targetDb.collection('platformsettings').updateOne(
        { singletonKey: 'platform' },
        {
          $setOnInsert: {
            singletonKey: 'platform',
            platformName: 'InventIQ',
            allowCompanyRegistration: true,
            allowStaffRegistration: true,
            requireEmailVerification: true,
            requireSuperAdminMfa: true,
            defaultStaffPermissions: [...DEFAULT_STAFF_PERMISSIONS],
            connectionRequestExpiryHours: 72,
            maintenanceMode: false,
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        },
        { upsert: true }
      );
      await markCheckpoint('settings', { companySettings: 1, platformSettings: 1 });

      // 5. Operational Collections (preserve _id, timestamps, financial/payment/cancellation snapshots)
      const directTenantCollections = [
        'categories',
        'suppliers',
        'products',
        'purchases',
        'sales',
        'inventorylogs',
      ];
      const collectionStats = {};
      for (const colName of directTenantCollections) {
        const docs = await sourceDb.collection(colName).find({}).toArray();
        const migrated = docs.map((d) => {
          const base = { ...d, companyId: legacyCompanyId };
          if (colName === 'products' || colName === 'categories' || colName === 'suppliers') {
            if (base.isActive === undefined) {
              base.isActive = base.status !== 'archived';
            }
          }
          return base;
        });
        collectionStats[colName] = await upsertBatchById(targetDb.collection(colName), migrated);
        await markCheckpoint(colName, collectionStats[colName]);
      }

      // 6. Notifications & ActivityLogs
      const rawNotifs = await sourceDb.collection('notifications').find({}).toArray();
      const migratedNotifs = rawNotifs.map((n) => ({
        ...n,
        companyId: legacyCompanyId,
        scope: 'company',
        recipientUserId: n.recipientUserId || null,
        readByUserIds: Array.isArray(n.readByUserIds) ? n.readByUserIds : [],
      }));
      collectionStats.notifications = await upsertBatchById(
        targetDb.collection('notifications'),
        migratedNotifs
      );
      await markCheckpoint('notifications', collectionStats.notifications);

      const rawActivity = await sourceDb.collection('activitylogs').find({}).toArray();
      const migratedActivity = rawActivity.map((a) => ({
        ...a,
        companyId: legacyCompanyId,
        metadata: PlatformAuditLog.sanitizeAuditValue(a.metadata || {}),
      }));
      collectionStats.activitylogs = await upsertBatchById(
        targetDb.collection('activitylogs'),
        migratedActivity
      );
      await markCheckpoint('activitylogs', collectionStats.activitylogs);

      // 7. Unexpired IdempotencyRecords (sessions intentionally excluded)
      const now = new Date();
      const activeIdem = await sourceDb
        .collection('idempotencyrecords')
        .find({ expiresAt: { $gt: now } })
        .toArray();
      const migratedIdem = activeIdem.map((r) => ({
        ...r,
        companyId: legacyCompanyId,
        scopeKey: `company:${String(legacyCompanyId)}`,
      }));
      collectionStats.idempotencyrecords = await upsertBatchById(
        targetDb.collection('idempotencyrecords'),
        migratedIdem
      );
      await markCheckpoint('idempotencyrecords', collectionStats.idempotencyrecords);

      // 8. Initialize Counters safely ($max prevents lowering existing counters on rerun)
      const [allSales, allPurchases] = await Promise.all([
        sourceDb.collection('sales').find({}, { projection: { invoiceNumber: 1 } }).toArray(),
        sourceDb.collection('purchases').find({}, { projection: { invoiceNumber: 1 } }).toArray(),
      ]);

      const salePrefix = legacySetting.invoicePrefix || 'INV-2026-';
      const normalizedSalePrefix = `${salePrefix.replace(/-+$/, '')}-`;
      const saleFloor = Math.max(0, Number(legacySetting.startingInvoiceNumber || 1) - 1);
      const saleSeqInfo = parseMaxSequentialNumber(
        allSales.map((s) => s.invoiceNumber),
        [salePrefix, normalizedSalePrefix, `${normalizedSalePrefix}-`, 'INV-2026-'],
        saleFloor
      );

      const purchasePrefix = legacySetting.purchasePrefix || 'PUR-2026-';
      const normalizedPurchasePrefix = `${purchasePrefix.replace(/-+$/, '')}-`;
      const purchaseSeqInfo = parseMaxSequentialNumber(
        allPurchases.map((p) => p.invoiceNumber),
        [purchasePrefix, normalizedPurchasePrefix, `${normalizedPurchasePrefix}-`, 'PUR-2026-'],
        0
      );

      const empSeqInfo = parseMaxSequentialNumber(
        users.map((u) => u.employeeId),
        ['EMP-'],
        0
      );

      const counterDefs = [
        { scope: 'sale_invoice', seq: saleSeqInfo.maxSeq },
        { scope: 'purchase_order', seq: purchaseSeqInfo.maxSeq },
        { scope: 'employee', seq: empSeqInfo.maxSeq },
        { scope: 'employee_seq', seq: empSeqInfo.maxSeq },
      ];
      for (const c of counterDefs) {
        await targetDb.collection('counters').updateOne(
          { companyId: legacyCompanyId, scope: c.scope },
          {
            $max: { seq: c.seq },
            $setOnInsert: { companyId: legacyCompanyId, scope: c.scope, createdAt: new Date() },
            $set: { updatedAt: new Date() },
          },
          { upsert: true }
        );
      }
      const countersReport = {
        sale_invoice: saleSeqInfo,
        purchase_order: purchaseSeqInfo,
        employee_seq: empSeqInfo,
      };
      await markCheckpoint('counters', {
        sale_invoice: saleSeqInfo.maxSeq,
        purchase_order: purchaseSeqInfo.maxSeq,
        employee_seq: empSeqInfo.maxSeq,
      });

      // 9. Create company-scoped target indexes
      const createdIndexes = await ensureTargetIndexes(targetDb);
      await markCheckpoint('indexes', { count: createdIndexes.length });

      // 10. Reconcile & Verify
      const reconciliation = await reconcileSourceAndTarget(sourceDb, targetDb);
      const integrity = await verifyTargetIntegrity(sourceDb, targetDb, legacyCompanyId);

      if (!reconciliation.matched || !integrity.valid) {
        throw new MigrationSafetyError(
          `Post-migration verification failed: ${JSON.stringify({
            mismatches: reconciliation.mismatches,
            integrityErrors: integrity.errors,
          })}`,
          'RECONCILIATION_FAILED'
        );
      }

      await manifestCol.updateOne(
        { migrationId },
        {
          $set: {
            status: 'completed',
            completedAt: new Date(),
            reconciliationMatched: true,
            integrityValid: true,
            updatedAt: new Date(),
          },
        }
      );

      return {
        mode,
        migrationId,
        migrationVersion: MIGRATION_VERSION,
        sourceDb: sourceDbName,
        targetDb: targetDbName,
        legacyCompanyId: String(legacyCompanyId),
        publicCompanyId: LEGACY_PUBLIC_COMPANY_ID,
        ok: true,
        resumedFromCheckpoint: Boolean(existingManifest),
        collectionStats,
        countersReport,
        createdIndexesCount: createdIndexes.length,
        reconciliation,
        integrity,
      };
    } catch (err) {
      await manifestCol.updateOne(
        { migrationId },
        {
          $set: {
            status: 'failed',
            errorMessage: err.message,
            failedAt: new Date(),
            updatedAt: new Date(),
          },
        }
      );
      throw err;
    }
  } finally {
    await Promise.all([sourceClient.close(), targetClient.close()]);
  }
}

function parseCliArgs(argv = process.argv.slice(2)) {
  const args = {};
  for (const token of argv) {
    if (token.startsWith('--')) {
      const eqIdx = token.indexOf('=');
      if (eqIdx > 0) {
        args[token.slice(2, eqIdx)] = token.slice(eqIdx + 1);
      } else {
        args[token.slice(2)] = true;
      }
    }
  }
  return args;
}

if (require.main === module) {
  (async () => {
    const args = parseCliArgs();
    const mode = String(args.mode || 'plan').trim();

    if (mode === 'backup') {
      const res = await backupDatabase({
        uri: process.env.BACKUP_MONGODB_URI || process.env.SOURCE_MONGODB_URI,
        dbName: args['db-name'],
        outPath: args.out ? path.resolve(args.out) : undefined,
      });
      console.log(JSON.stringify(res, null, 2));
      process.exit(0);
    }

    if (mode === 'verify-backup') {
      const res = verifyBackupArchive({
        archivePath: args.archive,
        expectedSha256: args.sha256,
      });
      console.log(JSON.stringify({ verified: res.verified, sha256: res.sha256, collectionCounts: res.collectionCounts }, null, 2));
      process.exit(0);
    }

    if (mode === 'restore') {
      const res = await restoreDatabase({
        archivePath: args.archive,
        expectedSha256: args.sha256,
        targetUri: process.env.TARGET_MONGODB_URI,
        targetDbName: args['target-db'],
        confirmRestore: Boolean(args['confirm-restore']),
      });
      console.log(JSON.stringify(res, null, 2));
      process.exit(0);
    }

    const result = await runMigration({
      mode,
      sourceUri: process.env.SOURCE_MONGODB_URI,
      sourceDbName: args['source-db'],
      targetUri: process.env.TARGET_MONGODB_URI,
      targetDbName: args['target-db'],
      confirmApply: Boolean(args['confirm-apply']),
      resume: Boolean(args.resume),
      ownerUserId: args['owner-user-id'] || null,
    });
    console.log(JSON.stringify(result, null, 2));
    process.exit(result.ok ? 0 : 1);
  })().catch((err) => {
    console.error(JSON.stringify({ ok: false, code: err.code || 'MIGRATION_ERROR', error: err.message }, null, 2));
    process.exit(1);
  });
}

module.exports = {
  LEGACY_PUBLIC_COMPANY_ID,
  parseMaxSequentialNumber,
  ensureTargetIndexes,
  runMigration,
};
