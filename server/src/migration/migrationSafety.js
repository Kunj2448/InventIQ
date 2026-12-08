const { extractDbNameFromUri, resolveAppEnv } = require('../config/db');

const MIGRATION_VERSION = '3.0.0-phase4';
const MANIFEST_COLLECTION = '_migration_manifests';
const VALID_MODES = new Set(['plan', 'dry-run', 'apply', 'verify']);

class MigrationSafetyError extends Error {
  constructor(message, code = 'MIGRATION_SAFETY_ERROR') {
    super(message);
    this.name = 'MigrationSafetyError';
    this.code = code;
  }
}

function sanitizeUriForLog(uri = '') {
  return String(uri).replace(/mongodb(\+srv)?:\/\/([^@]+@)?/i, (m, srv, auth) =>
    auth ? `mongodb${srv || ''}://[REDACTED]@` : m
  );
}

function extractHostAndPort(uri = '') {
  const withoutProto = String(uri).replace(/^mongodb(\+srv)?:\/\//i, '');
  const atIdx = withoutProto.lastIndexOf('@');
  const hostAndPath = atIdx >= 0 ? withoutProto.slice(atIdx + 1) : withoutProto;
  const slashIdx = hostAndPath.indexOf('/');
  const hostPart = (slashIdx >= 0 ? hostAndPath.slice(0, slashIdx) : hostAndPath).split('?')[0];
  return hostPart.toLowerCase().trim();
}

function validateMigrationTargets({
  mode = 'plan',
  sourceUri,
  sourceDbName,
  targetUri,
  targetDbName,
  confirmApply = false,
  resume = false,
  allowProductionDestination = false,
} = {}) {
  if (!VALID_MODES.has(mode)) {
    throw new MigrationSafetyError(
      `Invalid migration mode "${mode}". Expected one of: plan, dry-run, apply, verify.`,
      'INVALID_MODE'
    );
  }

  if (!sourceUri || !String(sourceUri).trim()) {
    throw new MigrationSafetyError('Source MongoDB URI is required.', 'MISSING_SOURCE_URI');
  }
  if (!targetUri || !String(targetUri).trim()) {
    throw new MigrationSafetyError('Target MongoDB URI is required.', 'MISSING_TARGET_URI');
  }

  const appEnv = resolveAppEnv(process.env.NODE_ENV, process.env.APP_ENV);
  const resolvedSourceDb = (sourceDbName || extractDbNameFromUri(sourceUri) || '').trim();
  const resolvedTargetDb = (targetDbName || extractDbNameFromUri(targetUri) || '').trim();

  if (!resolvedSourceDb) {
    throw new MigrationSafetyError('Source database name could not be resolved.', 'MISSING_SOURCE_DB');
  }
  if (!resolvedTargetDb) {
    throw new MigrationSafetyError('Target database name could not be resolved.', 'MISSING_TARGET_DB');
  }

  if (!allowProductionDestination && resolvedTargetDb.toLowerCase() === 'inventiq') {
    throw new MigrationSafetyError(
      'Refusing to use production database "inventiq" as a migration destination.',
      'PRODUCTION_DESTINATION_BLOCKED'
    );
  }

  if (appEnv !== 'production') {
    if (
      /:\/\/inventiq_app[:@]/i.test(sourceUri) ||
      /:\/\/inventiq_app[:@]/i.test(targetUri)
    ) {
      throw new MigrationSafetyError(
        'Refusing to use production database user "inventiq_app" outside production.',
        'PRODUCTION_CREDENTIALS_BLOCKED'
      );
    }
  }

  const sourceHost = extractHostAndPort(sourceUri);
  const targetHost = extractHostAndPort(targetUri);
  if (sourceHost === targetHost && resolvedSourceDb.toLowerCase() === resolvedTargetDb.toLowerCase()) {
    throw new MigrationSafetyError(
      `Source and destination resolve to the same database ("${resolvedSourceDb}" on "${sourceHost}").`,
      'IDENTICAL_SOURCE_AND_TARGET'
    );
  }

  if (mode === 'apply' && !confirmApply) {
    throw new MigrationSafetyError(
      'Migration "apply" mode requires explicit confirmation (--confirm-apply / confirmApply: true).',
      'APPLY_CONFIRMATION_REQUIRED'
    );
  }

  return {
    mode,
    appEnv,
    sourceUri: sourceUri.trim(),
    sourceDbName: resolvedSourceDb,
    sourceUriRedacted: sanitizeUriForLog(sourceUri.trim()),
    targetUri: targetUri.trim(),
    targetDbName: resolvedTargetDb,
    targetUriRedacted: sanitizeUriForLog(targetUri.trim()),
    resume: Boolean(resume),
  };
}

async function assertDestinationReadyForApply(targetDb, { resume = false } = {}) {
  const manifestCol = targetDb.collection(MANIFEST_COLLECTION);
  const existingManifest = await manifestCol.findOne(
    { migrationVersion: MIGRATION_VERSION },
    { sort: { startedAt: -1 } }
  );

  if (existingManifest && existingManifest.status === 'in_progress' && !resume) {
    throw new MigrationSafetyError(
      'Destination contains an incomplete/interrupted migration manifest. Pass --resume to recover safely.',
      'PARTIAL_MIGRATION_DETECTED'
    );
  }

  if (!existingManifest && !resume) {
    const collections = await targetDb.listCollections({}, { nameOnly: true }).toArray();
    const nonSystem = collections
      .map((c) => c.name)
      .filter((name) => !name.startsWith('system.') && name !== MANIFEST_COLLECTION);
    if (nonSystem.length > 0) {
      for (const name of nonSystem) {
        const count = await targetDb.collection(name).estimatedDocumentCount();
        if (count > 0) {
          throw new MigrationSafetyError(
            `Destination database "${targetDb.databaseName}" already contains data in "${name}". Refusing to overwrite without an existing migration manifest or --resume.`,
            'NON_EMPTY_DESTINATION'
          );
        }
      }
    }
  }

  return existingManifest;
}

async function assertMigrationComplete(targetDb) {
  const manifest = await targetDb
    .collection(MANIFEST_COLLECTION)
    .findOne({ migrationVersion: MIGRATION_VERSION }, { sort: { startedAt: -1 } });
  if (!manifest || manifest.status !== 'completed') {
    throw new MigrationSafetyError(
      'Target database has not completed InventIQ 3.0 migration (incomplete or missing manifest).',
      'INCOMPLETE_MIGRATION'
    );
  }
  return manifest;
}

module.exports = {
  MIGRATION_VERSION,
  MANIFEST_COLLECTION,
  MigrationSafetyError,
  sanitizeUriForLog,
  validateMigrationTargets,
  assertDestinationReadyForApply,
  assertMigrationComplete,
};
