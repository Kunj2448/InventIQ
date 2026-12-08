const mongoose = require('mongoose');
const Company = require('../models/Company');

class LegacyTenantBridgeError extends Error {
  constructor(message, statusCode = 403, code = 'MULTI_TENANT_LEGACY_BLOCKED') {
    super(message);
    this.name = 'LegacyTenantBridgeError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

async function resolveLegacyCompanyId({ session = null, allowAutoTestCompany = false } = {}) {
  const countQuery = Company.countDocuments({});
  if (session) countQuery.session(session);
  const count = await countQuery;

  if (count > 1) {
    throw new LegacyTenantBridgeError(
      'Legacy unscoped single-company access is blocked when multiple companies exist.',
      403,
      'MULTI_TENANT_LEGACY_BLOCKED'
    );
  }

  if (count === 1) {
    const findQuery = Company.findOne({}).select('_id');
    if (session) findQuery.session(session);
    const company = await findQuery.lean();
    return company._id;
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
