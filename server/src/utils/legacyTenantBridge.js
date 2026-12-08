const mongoose = require('mongoose');
const Company = require('../models/Company');
const { MANIFEST_COLLECTION, MIGRATION_VERSION } = require('../migration/migrationSafety');

class LegacyTenantBridgeError extends Error {
  constructor(message, statusCode = 403, code = 'MULTI_TENANT_LEGACY_BLOCKED') {
    super(message);
    this.name = 'LegacyTenantBridgeError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

/**
 * Temporary Phase 3-4 compatibility bridge for unscoped v2.0 endpoints.
 * Must be removed in Phases 11-13 once all endpoints enforce Membership-derived req.companyId.
 *
 * Fail-closed guarantees:
 * - Rejects incomplete/failed migration states in _migration_manifests.
 * - Uses a single limit(2) query instead of count + findOne to eliminate TOCTOU multi-company races.
 * - Blocks whenever > 1 company exists.
 */
async function resolveLegacyCompanyId({ session = null, allowAutoTestCompany = false } = {}) {
  const db = mongoose.connection && mongoose.connection.db;
  if (db) {
    const manifest = await db
      .collection(MANIFEST_COLLECTION)
      .findOne({ migrationVersion: MIGRATION_VERSION }, { sort: { startedAt: -1 }, session });
    if (manifest && manifest.status !== 'completed') {
      throw new LegacyTenantBridgeError(
        'Legacy unscoped access is blocked while migration is incomplete or failed.',
        403,
        'INCOMPLETE_MIGRATION_BLOCKED'
      );
    }
  }

  const query = Company.find({}).select('_id').limit(2);
  if (session) query.session(session);
  const companies = await query.lean();

  if (companies.length > 1) {
    throw new LegacyTenantBridgeError(
      'Legacy unscoped single-company access is blocked when multiple companies exist.',
      403,
      'MULTI_TENANT_LEGACY_BLOCKED'
    );
  }

  if (companies.length === 1) {
    return companies[0]._id;
  }

  if (allowAutoTestCompany && (process.env.NODE_ENV === 'test' || process.env.APP_ENV === 'test')) {
    const ownerUserId = new mongoose.Types.ObjectId();
    const [created] = await Company.create(
      [
        {
          publicCompanyId: 'CMP-LEGACY-TEST',
          companyName: 'Legacy Test Company',
          ownerUserId,
          status: 'active',
          onboardingStatus: 'completed',
        },
      ],
      session ? { session } : undefined
    );
    return created._id;
  }

  throw new LegacyTenantBridgeError(
    'No active company context available for legacy operation.',
    409,
    'COMPANY_CONTEXT_REQUIRED'
  );
}

module.exports = {
  LegacyTenantBridgeError,
  resolveLegacyCompanyId,
};
