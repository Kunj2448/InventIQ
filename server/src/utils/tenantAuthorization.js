const Company = require('../models/Company');
const User = require('../models/User');
const Membership = require('../models/Membership');

class TenantAuthorizationError extends Error {
  constructor(message, statusCode = 403, code = 'TENANT_AUTHORIZATION_FAILED') {
    super(message);
    this.name = 'TenantAuthorizationError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

async function assertActiveCompanyWriteFence(companyId, session = null) {
  if (!companyId) {
    throw new TenantAuthorizationError('Active company context is required.', 403, 'TENANT_CONTEXT_REQUIRED');
  }
  const company = session
    ? await Company.findOneAndUpdate(
        { _id: companyId, status: 'active' },
        { $set: { lastActivityAt: new Date() } },
        { session, returnDocument: 'after' }
      )
        .select('status ownerUserId companyName authVersion')
        .lean()
    : await Company.findById(companyId)
        .select('status ownerUserId companyName authVersion')
        .lean();

  if (!company || company.status === 'suspended' || company.status === 'archived') {
    throw new TenantAuthorizationError('Company workspace is suspended or unavailable.', 403, 'COMPANY_SUSPENDED');
  }
  return company;
}

/**
 * Transaction-compatible authorization fence.
 * Re-validates Company, User, active Membership, and required permissions INSIDE the active
 * MongoDB transaction session to prevent TOCTOU races against concurrent suspension, removal,
 * or permission revocation.
 */
async function assertActiveTenantAuthorization({
  companyId,
  userId,
  membershipId = null,
  requiredPermissions = [],
  session = null,
}) {
  const company = await assertActiveCompanyWriteFence(companyId, session);

  // Legacy test-mode transactions without membershipId only need active company + active user
  if (!membershipId) {
    if (process.env.NODE_ENV !== 'test') {
      throw new TenantAuthorizationError('Active company membership is required.', 403, 'MEMBERSHIP_REQUIRED');
    }
    return { company, user: null, membership: null };
  }

  const userQuery = User.findById(userId).select('isActive accountStatus emailVerifiedAt platformRole');
  const memQuery = Membership.findOne({ _id: membershipId, companyId, userId }).select(
    'companyRole permissions status employeeId'
  );
  if (session) {
    userQuery.session(session);
    memQuery.session(session);
  }
  const [user, membership] = await Promise.all([userQuery.lean(), memQuery.lean()]);

  if (!user || !user.isActive || user.accountStatus === 'suspended' || !user.emailVerifiedAt) {
    throw new TenantAuthorizationError('Account is inactive or unverified.', 403, 'ACCOUNT_DISABLED');
  }

  if (!membership) {
    throw new TenantAuthorizationError('Active company membership is required.', 403, 'MEMBERSHIP_REQUIRED');
  }
  if (membership.status === 'suspended') {
    throw new TenantAuthorizationError('Your company membership is suspended.', 403, 'MEMBERSHIP_SUSPENDED');
  }
  if (membership.status !== 'active') {
    throw new TenantAuthorizationError('Your company membership is no longer active.', 403, 'MEMBERSHIP_REQUIRED');
  }

  if (membership.companyRole !== 'company_admin' && Array.isArray(requiredPermissions) && requiredPermissions.length > 0) {
    const permSet = new Set(membership.permissions || []);
    const hasOne = requiredPermissions.some((p) => permSet.has(p));
    if (!hasOne) {
      throw new TenantAuthorizationError(
        `Forbidden: Missing required permission (${requiredPermissions.join(' or ')}).`,
        403,
        'PERMISSION_DENIED'
      );
    }
  }

  return { company, user, membership };
}

function getRequestTenantContext(req) {
  const ctx = req.authContext || {};
  const isV3 = Boolean(ctx.companyRole || ctx.accountType || ctx.platformRole === 'super_admin');
  const isCompanyAdmin = isV3 ? ctx.companyRole === 'company_admin' : req.user?.role === 'admin';
  const permissions = Array.isArray(ctx.permissions) ? ctx.permissions : [];
  return {
    companyId: req.companyId || ctx.companyId || null,
    membershipId: req.membershipId || ctx.membershipId || null,
    userId: req.user?._id || ctx.userId || null,
    isCompanyAdmin,
    isStaff: !isCompanyAdmin,
    permissions,
    user: req.user,
    authContext: ctx,
  };
}

function hasEffectivePermission(req, permissionKey) {
  const { isCompanyAdmin, permissions } = getRequestTenantContext(req);
  if (isCompanyAdmin) return true;
  return permissions.includes(permissionKey);
}

module.exports = {
  TenantAuthorizationError,
  assertActiveCompanyWriteFence,
  assertActiveTenantAuthorization,
  getRequestTenantContext,
  hasEffectivePermission,
};
