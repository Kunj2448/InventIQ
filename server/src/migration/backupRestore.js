const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const { MongoClient, BSON } = require('mongodb');
const { extractDbNameFromUri, resolveAppEnv } = require('../config/db');
const { MigrationSafetyError, sanitizeUriForLog } = require('./migrationSafety');

const EJSON = BSON ? BSON.EJSON : require('bson').EJSON;

function getDefaultBackupDir() {
  const base =
    process.env.LOCALAPPDATA ||
    process.env.HOME ||
    path.join(process.cwd(), '.inventiq_local_backups');
  return path.join(base, 'InventIQ', 'backups');
}

function sha256Buffer(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

/**
 * Create a canonical BSON Extended JSON (.ejson.gz) backup with SHA-256 checksum and collection/index manifest.
 * Never prints backup contents or credentials.
 */
async function backupDatabase({ uri, dbName, outPath } = {}) {
  if (!uri || !String(uri).trim()) {
    throw new MigrationSafetyError('Backup URI is required.', 'BACKUP_URI_REQUIRED');
  }
  const resolvedDbName = (dbName || extractDbNameFromUri(uri) || '').trim();
  if (!resolvedDbName) {
    throw new MigrationSafetyError('Backup database name could not be resolved.', 'BACKUP_DB_REQUIRED');
  }

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const resolvedOutPath =
    outPath || path.join(getDefaultBackupDir(), `${resolvedDbName}_${stamp}.ejson.gz`);
  fs.mkdirSync(path.dirname(resolvedOutPath), { recursive: true });

  const client = new MongoClient(uri.trim());
  await client.connect();
  try {
    const db = client.db(resolvedDbName);
    const colInfos = await db.listCollections({}, { nameOnly: true }).toArray();
    const colNames = colInfos
      .map((c) => c.name)
      .filter((name) => !name.startsWith('system.'))
      .sort();

    const collections = {};
    const indexes = {};
    const collectionCounts = {};
    let totalIndexes = 0;

    for (const name of colNames) {
      const col = db.collection(name);
      const docs = await col.find({}).toArray();
      const idxList = await col.indexes();
      collections[name] = docs;
      indexes[name] = idxList;
      collectionCounts[name] = docs.length;
      totalIndexes += idxList.length;
    }

    const payload = {
      format: 'inventiq-ejson-v1',
      sourceDb: resolvedDbName,
      createdAt: new Date(),
      collectionCounts,
      indexes,
      collections,
    };

    const ejsonText = EJSON.stringify(payload, { relaxed: false });
    const gzBuffer = zlib.gzipSync(Buffer.from(ejsonText, 'utf8'));
    const sha256 = sha256Buffer(gzBuffer);

    fs.writeFileSync(resolvedOutPath, gzBuffer, { mode: 0o600 });
    const checksumPath = `${resolvedOutPath}.sha256`;
    fs.writeFileSync(checksumPath, `${sha256}  ${path.basename(resolvedOutPath)}\n`, {
      mode: 0o600,
    });

    const manifestPath = `${resolvedOutPath}.manifest.json`;
    const manifest = {
      format: payload.format,
      sourceDb: resolvedDbName,
      sourceUriRedacted: sanitizeUriForLog(uri),
      createdAt: payload.createdAt.toISOString(),
      sha256,
      collectionCounts,
      totalIndexes,
    };
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), { mode: 0o600 });

    return {
      archivePath: resolvedOutPath,
      checksumPath,
      manifestPath,
      sha256,
      sourceDb: resolvedDbName,
      collectionCounts,
      totalIndexes,
    };
  } finally {
    await client.close();
  }
}

function verifyBackupArchive({ archivePath, expectedSha256 } = {}) {
  if (!archivePath || !fs.existsSync(archivePath)) {
    throw new MigrationSafetyError(`Backup archive not found: ${archivePath}`, 'BACKUP_NOT_FOUND');
  }
  const gzBuffer = fs.readFileSync(archivePath);
  const actualSha256 = sha256Buffer(gzBuffer);

  let expected = expectedSha256;
  if (!expected && fs.existsSync(`${archivePath}.sha256`)) {
    expected = fs.readFileSync(`${archivePath}.sha256`, 'utf8').trim().split(/\s+/)[0];
  }
  if (expected && actualSha256 !== expected) {
    throw new MigrationSafetyError(
      `Backup checksum mismatch: expected ${expected}, got ${actualSha256}.`,
      'BACKUP_CHECKSUM_MISMATCH'
    );
  }

  const parsed = EJSON.parse(zlib.gunzipSync(gzBuffer).toString('utf8'), { relaxed: false });
  if (!parsed || typeof parsed !== 'object' || !parsed.collections) {
    throw new MigrationSafetyError('Invalid backup archive format: missing collections.', 'INVALID_BACKUP_FORMAT');
  }

  return {
    verified: true,
    sha256: actualSha256,
    sourceDb: parsed.sourceDb || null,
    collectionCounts: Object.fromEntries(
      Object.entries(parsed.collections).map(([k, v]) => [k, Array.isArray(v) ? v.length : 0])
    ),
    parsed,
  };
}

/**
 * Restore a verified EJSON backup archive into an isolated destination database.
 * Rejects production 'inventiq' and non-empty destinations.
 */
async function restoreDatabase({
  archivePath,
  expectedSha256,
  targetUri,
  targetDbName,
  confirmRestore = false,
} = {}) {
  if (!confirmRestore) {
    throw new MigrationSafetyError(
      'Restore requires explicit confirmation (confirmRestore: true / --confirm-restore).',
      'RESTORE_CONFIRMATION_REQUIRED'
    );
  }
  if (!targetUri || !String(targetUri).trim()) {
    throw new MigrationSafetyError('Restore target URI is required.', 'RESTORE_URI_REQUIRED');
  }
  const resolvedTargetDb = (targetDbName || extractDbNameFromUri(targetUri) || '').trim();
  if (!resolvedTargetDb) {
    throw new MigrationSafetyError('Restore target database name could not be resolved.', 'RESTORE_DB_REQUIRED');
  }
  if (resolvedTargetDb.toLowerCase() === 'inventiq') {
    throw new MigrationSafetyError(
      'Refusing to restore directly into production database "inventiq".',
      'PRODUCTION_RESTORE_BLOCKED'
    );
  }
  const appEnv = resolveAppEnv(process.env.NODE_ENV, process.env.APP_ENV);
  if (appEnv !== 'production' && /:\/\/inventiq_app[:@]/i.test(targetUri)) {
    throw new MigrationSafetyError(
      'Refusing to restore using production database user "inventiq_app" outside production.',
      'PRODUCTION_CREDENTIALS_BLOCKED'
    );
  }

  const { sha256, parsed } = verifyBackupArchive({ archivePath, expectedSha256 });

  const client = new MongoClient(targetUri.trim());
  await client.connect();
  try {
    const db = client.db(resolvedTargetDb);
    const existingCols = await db.listCollections({}, { nameOnly: true }).toArray();
    for (const c of existingCols) {
      if (c.name.startsWith('system.')) continue;
      const count = await db.collection(c.name).estimatedDocumentCount();
      if (count > 0) {
        throw new MigrationSafetyError(
          `Restore target "${resolvedTargetDb}" is not empty (collection "${c.name}" has ${count} docs).`,
          'NON_EMPTY_RESTORE_TARGET'
        );
      }
    }

    const restoredCounts = {};
    let restoredIndexes = 0;

    for (const [colName, docs] of Object.entries(parsed.collections)) {
      if (colName.startsWith('system.')) continue;
      const col = db.collection(colName);
      if (Array.isArray(docs) && docs.length > 0) {
        await col.insertMany(docs, { ordered: true });
      }
      restoredCounts[colName] = Array.isArray(docs) ? docs.length : 0;

      const idxList = parsed.indexes && parsed.indexes[colName];
      if (Array.isArray(idxList)) {
        for (const idx of idxList) {
          if (idx.name === '_id_') continue;
          const opts = { name: idx.name };
          if (idx.unique) opts.unique = true;
          if (idx.sparse) opts.sparse = true;
          if (idx.expireAfterSeconds !== undefined) opts.expireAfterSeconds = idx.expireAfterSeconds;
          if (idx.partialFilterExpression) opts.partialFilterExpression = idx.partialFilterExpression;
          await col.createIndex(idx.key, opts);
          restoredIndexes += 1;
        }
      }
    }

    return {
      restored: true,
      targetDb: resolvedTargetDb,
      sha256,
      restoredCounts,
      restoredIndexes,
    };
  } finally {
    await client.close();
  }
}

module.exports = {
  getDefaultBackupDir,
  backupDatabase,
  verifyBackupArchive,
  restoreDatabase,
};
