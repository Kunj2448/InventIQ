const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Session = require('../models/Session');
const Company = require('../models/Company');
const PlatformSetting = require('../models/PlatformSetting');
const { sendError } = require('../utils/apiResponse');
const { ACCESS_COOKIE, parseCookies } = require('../utils/cookies');
const { JWT_ISSUER, JWT_AUDIENCE } = require('../utils/generateToken');
const { ACCESS_STATES } = require('../utils/accessStates');
const { PERMISSION_SET } = require('../utils/permissions');
const { resolveAuthContext } = require('../services/authService');
const { resolveLegacyCompanyId } = require('../utils/legacyTenantBridge');
const { logSecurityEvent } = require('../utils/securityLogger');

function sendAuthError(res, message, statusCode, code) {
  return res.status(statusCode).json({
    success: false,
    code,
    message,
    data: null,
  });
}

/**
 * 1. Authenticate caller from HttpOnly access cookie or Bearer token.
 * Validates HS256 algorithm, issuer, audience, token type, revocable Session, and passwordChangedAt.
 * Attaches trusted server-side req.authContext (never trusts client-supplied role/companyId/membershipId).
 */
const requireAuthentication = async (req, res, next) => {
  const cookies = req.cookies || parseCookies(req);
  req.cookies = cookies;

  let token = cookies[ACCESS_COOKIE] || null;
  if (!token && req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (!token) {
    return sendAuthError(res, 'Access denied. Authentication token missing.', 401, 'AUTH_TOKEN_MISSING');
  }

  try {
    const secret = process.env.JWT_SECRET;
    if (!secret || !secret.trim()) {
      return sendError(res, 'Server authentication configuration error.', 500);
    }

    const decoded = jwt.verify(token, secret.trim(), {
      algorithms: ['HS256'],
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    });

    if (decoded.type && decoded.type !== 'access') {
      return sendAuthError(res, 'Invalid token type.', 401, 'INVALID_TOKEN_TYPE');
    }

    let session = null;
    if (!decoded.sid) {
      const isV3Strict =
        process.env.NODE_ENV !== 'test' ||
        process.env.INVENTIQ_RUNTIME_ARCHITECTURE === 'v3' ||
        process.env.INVENTIQ_STRICT_V3_AUTH === 'true';
      if (isV3Strict) {
        return sendAuthError(res, 'Session identifier is required.', 401, 'SESSION_REQUIRED');
      }
    }
    if (decoded.sid) {
      const now = new Date();
      session = await Session.findById(decoded.sid)
        .select('user revokedAt expiresAt maxExpiresAt mfaVerified authenticationLevel challengeExpiresAt activeCompanyId activeMembershipId platformRoleSnapshot')
        .lean();
      if (
        !session ||
        String(session.user) !== String(decoded.id) ||
        session.revokedAt ||
        session.expiresAt <= now ||
        (session.maxExpiresAt && session.maxExpiresAt <= now) ||
        (session.authenticationLevel === 'restricted_mfa' && session.challengeExpiresAt && session.challengeExpiresAt <= now)
      ) {
        return sendAuthError(
          res,
          'Session revoked or expired. Please log in again.',
          401,
          'SESSION_REVOKED_OR_EXPIRED'
        );
      }
      req.sessionId = String(session._id);
    }

    const user = await User.findById(decoded.id);
    if (!user) {
      return sendAuthError(res, 'User belonging to this token no longer exists.', 401, 'USER_NOT_FOUND');
    }

    if (user.passwordChangedAt && decoded.iat) {
      const changedAtMs = user.passwordChangedAt.getTime();
      if (decoded.iat * 1000 < changedAtMs - 1000) {
        return sendAuthError(
          res,
          'Session invalidated due to password change. Please log in again.',
          401,
          'PASSWORD_CHANGED'
        );
      }
    }

    const authContext = await resolveAuthContext(user, session);

    req.user = user;
    req.session = session;
    req.authContext = authContext;
    req.companyId = authContext.companyId || null;
    req.membershipId = authContext.membershipId || null;

    next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return sendAuthError(res, 'Session expired. Please log in again.', 401, 'TOKEN_EXPIRED');
    }
    if (error.name === 'JsonWebTokenError') {
      return sendAuthError(res, 'Invalid authentication token.', 401, 'INVALID_TOKEN');
    }
    return sendAuthError(res, 'Authentication failed.', 401, 'AUTHENTICATION_FAILED');
  }
};

/**
 * 2. Require global User account to be active (not disabled or suspended).
 */
const requireActiveAccount = (req, res, next) => {
  if (!req.user || !req.authContext) {
    return sendAuthError(res, 'Authentication required.', 401, 'AUTH_REQUIRED');
  }
  if (
    !req.user.isActive ||
    req.user.accountStatus === 'suspended' ||
    req.authContext.accessState === ACCESS_STATES.ACCOUNT_DISABLED
  ) {
    return sendAuthError(
      res,
      'Account is deactivated or suspended. Please contact an administrator.',
      403,
      ACCESS_STATES.ACCOUNT_DISABLED
    );
  }
  next();
};

/**
 * 3. Require verified email (emailVerifiedAt must be non-null).
 */
const requireVerifiedEmail = (req, res, next) => {
  if (!req.authContext) {
    return sendAuthError(res, 'Authentication required.', 401, 'AUTH_REQUIRED');
  }
  if (!req.authContext.emailVerified) {
    return sendAuthError(
      res,
      'Email verification is required before accessing this resource.',
      403,
      ACCESS_STATES.EMAIL_VERIFICATION_REQUIRED
    );
  }
  next();
};

/**
 * 4. Require completed MFA (enforced for Super Admin).
 */
const requireCompletedMFA = (req, res, next) => {
  if (!req.authContext) {
    return sendAuthError(res, 'Authentication required.', 401, 'AUTH_REQUIRED');
  }
  if (req.authContext.platformRole === 'super_admin') {
    if (req.authContext.accessState === ACCESS_STATES.MFA_ENROLLMENT_REQUIRED) {
      logSecurityEvent({
        actor: req.user,
        action: 'MFA_ENROLLMENT_REQUIRED_DENIAL',
        moduleName: 'auth',
        description: `Super Admin ${req.user.email} denied platform access before MFA enrollment`,
        metadata: { path: req.originalUrl },
      });
      return sendAuthError(
        res,
        'MFA enrollment is required for platform administration.',
        403,
        ACCESS_STATES.MFA_ENROLLMENT_REQUIRED
      );
    }
    if (!req.authContext.mfaVerified || req.authContext.accessState !== ACCESS_STATES.PLATFORM_READY) {
      logSecurityEvent({
        actor: req.user,
        action: 'MFA_VERIFICATION_REQUIRED_DENIAL',
        moduleName: 'auth',
        description: `Super Admin ${req.user.email} denied platform access before MFA verification`,
        metadata: { path: req.originalUrl },
      });
      return sendAuthError(
        res,
        'MFA verification is required for platform administration.',
        403,
        ACCESS_STATES.MFA_VERIFICATION_REQUIRED
      );
    }
  }
  next();
};

/**
 * 5. Require platform Super Admin with completed MFA.
 */
const requireSuperAdmin = (req, res, next) => {
  if (!req.authContext) {
    return sendAuthError(res, 'Authentication required.', 401, 'AUTH_REQUIRED');
  }
  if (req.authContext.platformRole !== 'super_admin') {
    logSecurityEvent({
      actor: req.user,
      action: 'PLATFORM_ACCESS_DENIED',
      moduleName: 'auth',
      description: `Non-super-admin user ${req.user.email} attempted platform access to ${req.originalUrl}`,
      metadata: { path: req.originalUrl, platformRole: req.authContext.platformRole },
    });
    return sendAuthError(
      res,
      'Forbidden: Platform administration privileges required.',
      403,
      'PLATFORM_ACCESS_DENIED'
    );
  }
  return requireCompletedMFA(req, res, next);
};

/**
 * 6. Require active Membership (blocks unconnected, pending, suspended, and revoked memberships).
 */
const requireActiveMembership = (req, res, next) => {
  if (!req.authContext) {
    return sendAuthError(res, 'Authentication required.', 401, 'AUTH_REQUIRED');
  }
  if (req.authContext.companyStatus === 'suspended' || req.authContext.companyStatus === 'archived') {
    return sendAuthError(
      res,
      'Company workspace is suspended or archived.',
      403,
      ACCESS_STATES.COMPANY_SUSPENDED
    );
  }
  if (!req.authContext.membershipId || req.authContext.membershipStatus !== 'active') {
    logSecurityEvent({
      actor: req.user,
      action:
        req.authContext.accountType === 'staff'
          ? 'UNAUTHORIZED_COMPANY_ACCESS_ATTEMPT'
          : 'MEMBERSHIP_ACCESS_DENIED',
      moduleName: 'auth',
      description: `User ${req.user.email} denied workspace access (${req.authContext.accessState})`,
      metadata: { accessState: req.authContext.accessState, method: req.method, path: req.originalUrl },
    });
    return sendAuthError(
      res,
      'Active company membership is required.',
      403,
      req.authContext.accessState
    );
  }
  next();
};

/**
 * 7. Require active Company workspace.
 */
const requireActiveCompany = async (req, res, next) => {
  if (!req.authContext) {
    return sendAuthError(res, 'Authentication required.', 401, 'AUTH_REQUIRED');
  }
  if (!req.authContext.companyId || req.authContext.companyStatus !== 'active') {
    logSecurityEvent({
      actor: req.user,
      action: 'COMPANY_SUSPENDED_DENIAL',
      moduleName: 'auth',
      description: `Workspace access blocked for ${req.user.email} (${req.authContext.companyStatus || 'none'})`,
      metadata: { companyStatus: req.authContext.companyStatus, path: req.originalUrl },
    });
    return sendAuthError(
      res,
      'Company workspace is inactive or suspended.',
      403,
      req.authContext.companyStatus ? ACCESS_STATES.COMPANY_SUSPENDED : 'COMPANY_CONTEXT_REQUIRED'
    );
  }
  try {
    const settings = await PlatformSetting.findOne({ singletonKey: 'platform' })
      .select('maintenanceMode maintenanceMessage')
      .lean();
    if (settings?.maintenanceMode) {
      return sendAuthError(
        res,
        settings.maintenanceMessage || 'Platform is undergoing scheduled maintenance. Business operations are temporarily paused.',
        503,
        'MAINTENANCE_MODE'
      );
    }
  } catch {
    // Do not crash operational requests if settings lookup encounters a transient error
  }
  next();
};

/**
 * 8. Require Company Admin role within the active company.
 */
const requireCompanyAdmin = (req, res, next) => {
  if (!req.authContext) {
    return sendAuthError(res, 'Authentication required.', 401, 'AUTH_REQUIRED');
  }
  if (req.authContext.companyRole !== 'company_admin') {
    return sendAuthError(
      res,
      'Forbidden: Company Administrator privileges required.',
      403,
      'COMPANY_ADMIN_REQUIRED'
    );
  }
  next();
};

/**
 * 9. Require explicit permission from centralized permission vocabulary. Unknown permissions fail closed.
 */
const requirePermission = (permissionKey) => {
  return (req, res, next) => {
    if (!req.authContext) {
      return sendAuthError(res, 'Authentication required.', 401, 'AUTH_REQUIRED');
    }
    if (!permissionKey || !PERMISSION_SET.has(permissionKey)) {
      return sendAuthError(res, 'Unknown or disallowed permission.', 403, 'UNKNOWN_PERMISSION');
    }
    if (
      !req.authContext.companyId ||
      req.authContext.membershipStatus !== 'active' ||
      req.authContext.companyStatus !== 'active'
    ) {
      return sendAuthError(res, 'Active workspace context required.', 403, req.authContext.accessState);
    }
    if (!req.authContext.permissions.includes(permissionKey)) {
      logSecurityEvent({
        actor: req.user,
        companyId: req.authContext.companyId,
        action: 'PERMISSION_DENIED',
        moduleName: 'auth',
        description: `Permission '${permissionKey}' denied for ${req.user.email}`,
        metadata: { permissionKey, path: req.originalUrl },
      });
      return sendAuthError(
        res,
        `Forbidden: Missing required permission '${permissionKey}'.`,
        403,
        'PERMISSION_DENIED'
      );
    }
    next();
  };
};

/**
 * 10. Composite Tenant Context Guard: Auth -> Active Account -> Verified Email -> Active Membership -> Active Company.
 */
const requireTenantContext = [
  requireAuthentication,
  requireActiveAccount,
  requireVerifiedEmail,
  requireActiveMembership,
  requireActiveCompany,
];

/**
 * 11. Require one of the allowed account access states.
 */
const requireAccessState = (...allowedStates) => {
  return (req, res, next) => {
    if (!req.authContext) {
      return sendAuthError(res, 'Authentication required.', 401, 'AUTH_REQUIRED');
    }
    if (!allowedStates.includes(req.authContext.accessState)) {
      return sendAuthError(
        res,
        `Access denied for account state '${req.authContext.accessState}'.`,
        403,
        req.authContext.accessState
      );
    }
    next();
  };
};

async function enforceWorkspaceOrLegacyGuard(req, res, next) {
  const ctx = req.authContext;
  if (!ctx) {
    return sendAuthError(res, 'Authentication required.', 401, 'AUTH_REQUIRED');
  }

  if (ctx.platformRole === 'super_admin') {
    return sendAuthError(
      res,
      'Super Admin accounts cannot access company business routes.',
      403,
      'TENANT_CONTEXT_REQUIRED'
    );
  }

  const isTestEnv =
    process.env.NODE_ENV === 'test' &&
    process.env.APP_ENV !== 'staging' &&
    process.env.APP_ENV !== 'production';
  const isExplicitV3Runtime =
    process.env.INVENTIQ_RUNTIME_ARCHITECTURE === 'v3' ||
    process.env.INVENTIQ_STRICT_V3_AUTH === 'true';
  const isV3ManagedUser =
    Boolean(ctx.accountType) ||
    Boolean(ctx.emailVerified) ||
    Boolean(ctx.membershipId) ||
    Boolean(ctx.membershipStatus);

  // Unmigrated single-company business endpoints fail closed in all non-test runtimes,
  // explicit V3 runtimes, and for any V3-managed user regardless of company count (0, 1, or >1).
  if (!isTestEnv || isExplicitV3Runtime || isV3ManagedUser) {
    logSecurityEvent({
      actor: req.user,
      companyId: ctx.companyId || null,
      action:
        ctx.accountType === 'staff' && (!ctx.membershipId || ctx.membershipStatus !== 'active')
          ? 'UNAUTHORIZED_COMPANY_ACCESS_ATTEMPT'
          : 'LEGACY_ENDPOINT_BLOCKED',
      moduleName: 'auth',
      description: `Blocked access to unmigrated legacy business endpoint ${req.method} ${req.originalUrl}`,
      metadata: { accessState: ctx.accessState, method: req.method, path: req.originalUrl },
    });
    return sendAuthError(
      res,
      'Legacy unscoped APIs are disabled in InventIQ 3.0.',
      403,
      'MULTI_TENANT_LEGACY_BLOCKED'
    );
  }

  // Additional belt-and-suspenders guard in test mode if multiple companies exist.
  const companies = await Company.find({}).select('_id').limit(2).lean();
  if (companies.length > 1) {
    return sendAuthError(
      res,
      'Legacy unscoped APIs are disabled in multi-company runtime.',
      403,
      'MULTI_TENANT_LEGACY_BLOCKED'
    );
  }

  return next();
}

/**
 * Legacy v2.0 compatibility guard for existing business routes/tests.
 * - Enforces full v3.0 verification/membership/company checks when the user has v3.0 context or in non-test environments.
 * - Rejects legacy User.role bypass in multi-company or production/staging/development runtimes.
 */
const protect = async (req, res, next) => {
  await requireAuthentication(req, res, async () => {
    requireActiveAccount(req, res, () => {
      enforceWorkspaceOrLegacyGuard(req, res, next).catch(next);
    });
  });
};

const authorize = (...roles) => {
  return async (req, res, next) => {
    if (!req.user || !req.authContext) {
      return sendAuthError(
        res,
        'User context not found. Ensure protect middleware is applied first.',
        401,
        'AUTH_REQUIRED'
      );
    }

    const ctx = req.authContext;
    if (ctx.membershipId && ctx.membershipStatus === 'active' && ctx.companyId) {
      const mappedRole = ctx.companyRole === 'company_admin' ? 'admin' : 'staff';
      if (!roles.includes(mappedRole) && !roles.includes(ctx.companyRole)) {
        return sendAuthError(
          res,
          `Forbidden: Company role '${ctx.companyRole}' is not authorized.`,
          403,
          'ROLE_NOT_AUTHORIZED'
        );
      }
      return next();
    }

    const isV3Managed =
      process.env.NODE_ENV !== 'test' ||
      process.env.INVENTIQ_RUNTIME_ARCHITECTURE === 'v3' ||
      ctx.platformRole === 'super_admin' ||
      Boolean(ctx.accountType);

    if (isV3Managed) {
      return sendAuthError(
        res,
        'Active company membership is required for this role.',
        403,
        ctx.accessState || 'MEMBERSHIP_REQUIRED'
      );
    }

    if (!roles.includes(req.user.role)) {
      await logSecurityEvent({
        actor: req.user,
        action: 'AUTHORIZATION_FAILED',
        moduleName: 'auth',
        description: `Role '${req.user.role}' denied access to ${req.method} ${req.originalUrl}`,
        metadata: { requiredRoles: roles, method: req.method, path: req.originalUrl },
      });
      return sendAuthError(
        res,
        `Forbidden: User role '${req.user.role}' is not authorized to access this resource.`,
        403,
        'ROLE_NOT_AUTHORIZED'
      );
    }

    return next();
  };
};

/**
 * 12. Phase 13 Operational Business Access Guard.
 * Supports single permission key or array of acceptable permission keys (OR semantics).
 * - Always blocks Super Admin from company operational business routes.
 * - In V3 / non-test / any V3-managed user: requires active account, verified email,
 *   active membership, active company, and explicit permission(s).
 * - In isolated NODE_ENV=test legacy v2.0 suites (non-V3 users, <=1 company): attaches
 *   resolved test companyId and validates legacy admin/staff access.
 */
const requireOperationalAccess = (permissionKeyOrKeys = null) => {
  const allowedKeys = !permissionKeyOrKeys
    ? []
    : Array.isArray(permissionKeyOrKeys)
      ? permissionKeyOrKeys
      : [permissionKeyOrKeys];

  for (const key of allowedKeys) {
    if (!key || !PERMISSION_SET.has(key)) {
      throw new Error(`Invalid operational route permission configuration: "${key}"`);
    }
  }

  return async (req, res, next) => {
    try {
      await requireAuthentication(req, res, async () => {
        requireActiveAccount(req, res, async () => {
          const ctx = req.authContext;
          if (!ctx) {
            return sendAuthError(res, 'Authentication required.', 401, 'AUTH_REQUIRED');
          }

          if (ctx.platformRole === 'super_admin') {
            return sendAuthError(
              res,
              'Super Admin accounts cannot access company operational business routes.',
              403,
              'TENANT_CONTEXT_REQUIRED'
            );
          }

          const isTestEnv =
            process.env.NODE_ENV === 'test' &&
            process.env.APP_ENV !== 'staging' &&
            process.env.APP_ENV !== 'production';
          const isExplicitV3Runtime =
            process.env.INVENTIQ_RUNTIME_ARCHITECTURE === 'v3' ||
            process.env.INVENTIQ_STRICT_V3_AUTH === 'true';
          const isV3ManagedUser =
            Boolean(ctx.accountType) ||
            Boolean(ctx.emailVerified) ||
            Boolean(ctx.membershipId) ||
            Boolean(ctx.membershipStatus);

          if (!isTestEnv || isExplicitV3Runtime || isV3ManagedUser) {
            if (!ctx.emailVerified) {
              return sendAuthError(
                res,
                'Email verification required.',
                403,
                ACCESS_STATES.EMAIL_VERIFICATION_REQUIRED
              );
            }
            if (ctx.companyStatus === 'suspended' || ctx.companyStatus === 'archived') {
              return sendAuthError(res, 'Company workspace is suspended.', 403, ACCESS_STATES.COMPANY_SUSPENDED);
            }
            if (ctx.membershipStatus === 'suspended') {
              return sendAuthError(res, 'Your company membership is suspended.', 403, ACCESS_STATES.MEMBERSHIP_SUSPENDED);
            }
            if (!ctx.membershipId || ctx.membershipStatus !== 'active' || !ctx.companyId) {
              return sendAuthError(
                res,
                'Active company membership is required.',
                403,
                ctx.accessState || 'MEMBERSHIP_REQUIRED'
              );
            }

            const hasPerm =
              allowedKeys.length === 0 ||
              ctx.companyRole === 'company_admin' ||
              allowedKeys.some((k) => Array.isArray(ctx.permissions) && ctx.permissions.includes(k));
            if (!hasPerm) {
              logSecurityEvent({
                actor: req.user,
                companyId: ctx.companyId,
                action: 'PERMISSION_DENIED',
                moduleName: 'auth',
                description: `Permission (${allowedKeys.join(' | ')}) denied for ${req.user.email}`,
                metadata: { allowedKeys, path: req.originalUrl },
              });
              return sendAuthError(
                res,
                `Forbidden: Missing required permission (${allowedKeys.join(' or ')}).`,
                403,
                'PERMISSION_DENIED'
              );
            }

            try {
              const settings = await PlatformSetting.findOne({ singletonKey: 'platform' })
                .select('maintenanceMode maintenanceMessage')
                .lean();
              if (settings?.maintenanceMode) {
                return sendAuthError(
                  res,
                  settings.maintenanceMessage ||
                    'Platform is undergoing scheduled maintenance. Business operations are temporarily paused.',
                  503,
                  'MAINTENANCE_MODE'
                );
              }
            } catch {
              // Do not crash operational requests if settings lookup encounters a transient error
            }

            req.companyId = ctx.companyId;
            req.membershipId = ctx.membershipId;
            return next();
          }

          // Isolated legacy v2.0 regression test compatibility (NODE_ENV=test only, <= 1 company)
          const companies = await Company.find({}).select('_id').limit(2).lean();
          if (companies.length > 1) {
            return sendAuthError(
              res,
              'Legacy unscoped access is disabled in multi-company state.',
              403,
              'MULTI_TENANT_LEGACY_BLOCKED'
            );
          }

          const legacyStaffAllowed = new Set([
            'products:read',
            'products:export',
            'categories:read',
            'pos:operate',
            'sales:read_own',
          ]);
          const isLegacyAdmin = req.user?.role === 'admin';
          if (allowedKeys.length > 0 && !isLegacyAdmin && !allowedKeys.some((k) => legacyStaffAllowed.has(k))) {
            return sendAuthError(
              res,
              `Forbidden: User role '${req.user?.role}' is not authorized.`,
              403,
              'ROLE_NOT_AUTHORIZED'
            );
          }

          const legacyCompanyId = await resolveLegacyCompanyId({ allowAutoTestCompany: true });
          req.companyId = String(legacyCompanyId);
          return next();
        });
      });
    } catch (err) {
      return next(err);
    }
  };
};

module.exports = {
  protect,
  authorize,
  requireAuthentication,
  requireActiveAccount,
  requireVerifiedEmail,
  requireCompletedMFA,
  requireSuperAdmin,
  requireActiveMembership,
  requireActiveCompany,
  requireCompanyAdmin,
  requirePermission,
  requireTenantContext,
  requireAccessState,
  requireOperationalAccess,
};
