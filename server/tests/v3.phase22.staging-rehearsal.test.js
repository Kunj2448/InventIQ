import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createRequire } from 'module';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';

const require = createRequire(import.meta.url);
const { MongoClient, ObjectId } = require('mongodb');
const bcrypt = require('bcryptjs');
const { runMigration } = require('../src/scripts/migrateV2ToV3');
const { backupDatabase, verifyBackupArchive, restoreDatabase } = require('../src/migration/backupRestore');
const { computeFinancialSnapshot } = require('../src/migration/financialReconciler');

const BASE_URI = 'mongodb://127.0.0.1:27018';
const SRC_DB = 'inventiq_v3_p22_test_src';
const DST_DB = 'inventiq_v3_p22_test_dst';
const RST_DB = 'inventiq_v3_p22_test_rst';
const SRC_URI = `${BASE_URI}/${SRC_DB}?replicaSet=rs0`;
const DST_URI = `${BASE_URI}/${DST_DB}?replicaSet=rs0`;
const RST_URI = `${BASE_URI}/${RST_DB}?replicaSet=rs0`;

describe('InventIQ 3.0 Phase 22 — Staging Migration Rehearsal & Schema Compatibility', () => {
  let client;
  const backupDir = path.join(os.tmpdir(), `iq_p22_test_backup_${Date.now()}`);

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    client = new MongoClient(BASE_URI);
    await client.connect();

    const src = client.db(SRC_DB);
    await src.dropDatabase();
    await client.db(DST_DB).dropDatabase();
    await client.db(RST_DB).dropDatabase();

    const adminId = new ObjectId();
    const staffId = new ObjectId();
    const t0 = new Date('2026-08-15T10:00:00Z');
    const hash = await bcrypt.hash('TestLegacy!22Pass', 10);

    await src.collection('users').insertMany([
      { _id: adminId, employeeId: 'OWN-0001', fullName: 'Legacy Owner', email: 'owner.p22@inventiq.test', password: hash, phone: '9876501001', role: 'admin', isActive: true, createdAt: t0, updatedAt: t0 },
      { _id: staffId, employeeId: 'EMP-0001', fullName: 'Legacy Staff', email: 'staff.p22@inventiq.test', password: hash, phone: '9876501002', role: 'staff', isActive: true, createdAt: t0, updatedAt: t0 },
    ]);
    await src.collection('settings').insertOne({
      _id: new ObjectId(),
      businessName: 'Phase 22 Legacy Store',
      email: 'store@example.com',
      phone: '9876501000',
      address: 'Ahmedabad',
      invoicePrefix: 'INV-2026-',
      purchasePrefix: 'PUR-2026-',
      startingInvoiceNumber: 1,
      createdAt: t0,
      updatedAt: t0,
    });
    const catId = new ObjectId();
    const supId = new ObjectId();
    const prodActive = new ObjectId();
    const prodArchived = new ObjectId();
    await src.collection('categories').insertOne({ _id: catId, categoryName: 'Phones', createdAt: t0, updatedAt: t0 });
    await src.collection('suppliers').insertOne({ _id: supId, supplierName: 'Sup A', contactPerson: 'Ram', email: 'sup@example.com', phone: '9876501003', address: 'Surat', createdAt: t0, updatedAt: t0 });
    await src.collection('products').insertMany([
      { _id: prodActive, productName: 'Phone X', sku: 'PHN-X', category: catId, supplier: supId, unit: 'pcs', purchasePrice: 40500, sellingPrice: 54000, stockQuantity: 10, minimumStock: 2, status: 'active', createdAt: t0, updatedAt: t0 },
      { _id: prodArchived, productName: 'Old Phone', sku: 'PHN-OLD', category: catId, supplier: supId, unit: 'pcs', purchasePrice: 5000, sellingPrice: 8000, stockQuantity: 0, minimumStock: 1, status: 'archived', createdAt: t0, updatedAt: t0 },
    ]);
    await src.collection('purchases').insertOne({
      _id: new ObjectId(),
      invoiceNumber: 'PUR-2026-00001',
      supplier: supId,
      items: [{ product: prodActive, quantity: 10, purchasePrice: 40500, subtotal: 405000 }],
      totalAmount: 405000,
      amountPaid: 405000,
      paymentStatus: 'paid',
      status: 'received',
      purchaseDate: t0,
      purchasedBy: adminId,
      createdAt: t0,
      updatedAt: t0,
    });
    await src.collection('sales').insertOne({
      _id: new ObjectId(),
      invoiceNumber: 'INV-2026-00001',
      items: [{ product: prodActive, quantity: 2, sellingPrice: 54000, costPrice: 40500, costStatus: 'verified', subtotal: 108000, cogs: 81000, grossProfit: 27000 }],
      grossAmount: 108000,
      netSalesExclTax: 108000,
      totalAmount: 108000,
      totalCogs: 81000,
      totalGrossProfit: 27000,
      amountPaid: 108000,
      paymentStatus: 'paid',
      status: 'completed',
      saleDate: t0,
      soldBy: adminId,
      createdAt: t0,
      updatedAt: t0,
    });
    await src.collection('sessions').insertOne({ _id: new ObjectId(), userId: adminId, refreshTokenHash: 'old', expiresAt: new Date(Date.now() + 3600000) });
  });

  afterAll(async () => {
    fs.rmSync(backupDir, { recursive: true, force: true });
    if (client) {
      await client.db(SRC_DB).dropDatabase();
      await client.db(DST_DB).dropDatabase();
      await client.db(RST_DB).dropDatabase();
      await client.close();
    }
  });

  it('1. backs up source, verifies SHA-256, restores to isolated DB, and matches financial snapshot', async () => {
    const backup = await backupDatabase({
      uri: SRC_URI,
      dbName: SRC_DB,
      outputPath: path.join(backupDir, 'p22.ejson.gz'),
    });
    const verified = verifyBackupArchive({ archivePath: backup.archivePath });
    expect(verified.verified).toBe(true);

    const restored = await restoreDatabase({
      archivePath: backup.archivePath,
      targetUri: RST_URI,
      targetDbName: RST_DB,
      confirmRestore: true,
    });
    expect(restored.restoredCounts.products).toBe(2);

    const srcSnap = await computeFinancialSnapshot(client.db(SRC_DB));
    const rstSnap = await computeFinancialSnapshot(client.db(RST_DB));
    expect(rstSnap).toEqual(srcSnap);
  });

  it('2. dry-run performs zero writes to target database', async () => {
    const dry = await runMigration({ mode: 'dry-run', sourceUri: SRC_URI, targetUri: DST_URI });
    expect(dry.ok).toBe(true);
    expect(dry.writesPerformed).toBe(0);
    const cols = await client.db(DST_DB).listCollections().toArray();
    expect(cols.length).toBe(0);
  });

  it('3. apply backfills isActive on products/categories/suppliers, initializes employee counter, and creates singleton index', async () => {
    const res = await runMigration({ mode: 'apply', confirmApply: true, sourceUri: SRC_URI, targetUri: DST_URI });
    expect(res.ok).toBe(true);

    const dst = client.db(DST_DB);
    const activeProd = await dst.collection('products').findOne({ sku: 'PHN-X' });
    const archivedProd = await dst.collection('products').findOne({ sku: 'PHN-OLD' });
    const cat = await dst.collection('categories').findOne({ categoryName: 'Phones' });
    const sup = await dst.collection('suppliers').findOne({ supplierName: 'Sup A' });

    expect(activeProd.isActive).toBe(true);
    expect(archivedProd.isActive).toBe(false);
    expect(cat.isActive).toBe(true);
    expect(sup.isActive).toBe(true);

    const empCounter = await dst.collection('counters').findOne({ scope: 'employee' });
    expect(empCounter).toBeTruthy();
    expect(empCounter.seq).toBe(1);

    const userIndexes = await dst.collection('users').indexes();
    expect(userIndexes.some((i) => i.name === 'platformRole_1_super_admin_singleton')).toBe(true);
    expect(await dst.collection('sessions').countDocuments()).toBe(0);
  });

  it('4. verify mode confirms full financial and count reconciliation after idempotent rerun', async () => {
    const rerun = await runMigration({ mode: 'apply', confirmApply: true, resume: true, sourceUri: SRC_URI, targetUri: DST_URI });
    expect(rerun.ok).toBe(true);
    const verified = await runMigration({ mode: 'verify', sourceUri: SRC_URI, targetUri: DST_URI });
    expect(verified.ok).toBe(true);
    expect(verified.reconciliation.matched).toBe(true);
    expect(verified.integrity.valid).toBe(true);
  });
});
