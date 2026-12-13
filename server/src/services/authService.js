const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const Session = require('../models/Session');
const Membership = require('../models/Membership');
const Company = require('../models/Company');
const ConnectionRequest = require('../models/ConnectionRequest');
const { createPersonalNotification } = require('./notificationService');
const { hashRecoveryCode, generateRecoveryCodes } = require('../utils/recoveryCodes');
const { validateCompanyAdminPassword } = require('../utils/passwordPolicy');
const generateToken = require('../utils/generateToken');
const { ACCESS_STATES, resolveAccessState } = require('../utils/accessStates');
const { PERMISSION_VOCABULARY, PERMISSION_SET } = require('../utils/permissions');
const { getSecurityPolicies } = require('../utils/securityPolicy');
const { logSecurityEvent } = require('../utils/securityLogger');
const { hashToken, generateOpaqueToken } = require('../utils/cookies');

const LOCKOUT_DURATION_MS = 15 * 60 * 1000;
const CONCURRENT_REFRESH_GRACE_MS = 15 * 1000;
const DUMMY_BCRYPT_HASH = '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy';

function sanitizeUserForAuth(user) {
  return {
    id: String(user._id),
    _id: user._id,
    name: user.fullName,
    fullName: user.fullName,
    email: user.email,
    phone: user.phone,
    role: user.role,
    platformRole: user.platformRole || 'user',
    accountType: user.accountType || null,
    accountStatus: user.accountStatus || (user.isActive ? 'active' : 'suspended'),
    emailVerified: Boolean(user.emailVerifiedAt),
    emailVerifiedAt: user.emailVerifiedAt || null,
    mfaEnabled: Boolean(user.mfaEnabled),
    profileImage: user.profileImage || '',
    isActive: Boolean(user.isActive),
    lastLogin: user.lastLogin || null,
  };
}

/**
 * Resolve complete server-side authorization context from database state.
 * Never trusts frontend-supplied role, companyId, membershipId, or permissions.
 */
async function resolveAuthContext(user, session = null) {
  let membership = null;
  let company = null;
  let hasPendingConnection = false;

  if (user.platformRole !== 'super_admin') {
    // Prefer active membership; otherwise inspect most recent suspended membership for accurate state
    membership = await Membership.findOne({ userId: user._id, status: 'active' }).lean();
    if (!membership) {
      membership = await Membership.findOne({
        userId: user._id,
        status: { $in: ['suspended', 'revoked'] },
      })
        .sort({ updatedAt: -1 })
        .lean();
    }

    if (membership) {
      company = await Company.findById(membership.companyId)
        .select('publicCompanyId companyName status suspendedAt suspendedReason')
        .lean();
    }

    if (!membership || membership.status === 'revoked') {
      const pending = await ConnectionRequest.findOne({
        requesterUserId: user._id,
        status: 'pending',
        expiresAt: { $gt: new Date() },
      })
        .select('_id')
        .lean();
      hasPendingConnection = Boolean(pending);
    }
  }

  const accessState = resolveAccessState({
    user,
    session,
    membership,
    company,
    hasPendingConnection,
  });

  let permissions = [];
  if (
    accessState === ACCESS_STATES.COMPANY_ADMIN_READY &&
    membership?.companyRole === 'company_admin'
  ) {
    permissions = [...PERMISSION_VOCABULARY];
  } else if (accessState === ACCESS_STATES.STAFF_READY && membership) {
    permissions = (membership.permissions || []).filter((p) => PERMISSION_SET.has(p));
  }

  const hasValidWorkspace =
    membership &&
    membership.status === 'active' &&
    company &&
    company.status === 'active' &&
    (accessState === ACCESS_STATES.COMPANY_ADMIN_READY || accessState === ACCESS_STATES.STAFF_READY);

  return {
    userId: String(user._id),
    sessionId: session?._id ? String(session._id) : null,
    platformRole: user.platformRole || 'user',
    accountType: user.accountType || null,
    accountStatus: user.accountStatus || (user.isActive ? 'active' : 'suspended'),
    emailVerified: Boolean(user.emailVerifiedAt),
    mfaVerified: Boolean(session?.mfaVerified),
    companyId: hasValidWorkspace ? String(company._id) : null,
    membershipId: hasValidWorkspace ? String(membership._id) : null,
    companyRole: hasValidWorkspace ? membership.companyRole : null,
    membershipStatus: membership ? membership.status : null,
    companyStatus: company ? company.status : null,
    permissions,
    accessState,
    workspace: hasValidWorkspace
      ? {
          companyId: String(company._id),
          publicCompanyId: company.publicCompanyId,
          companyName: company.companyName,
          companyStatus: company.status,
          membershipId: String(membership._id),
          companyRole: membership.companyRole,
          employeeId: membership.employeeId || '',
          designation: membership.designation || '',
          department: membership.department || '',
          joinedAt: membership.joinedAt || null,
        }
      : null,
    membershipContext: membership
      ? {
          membershipId: String(membership._id),
          publicCompanyId: company?.publicCompanyId || '',
          companyName: company?.companyName || '',
          companyStatus: company?.status || null,
          companySuspendedAt: company?.suspendedAt || null,
          companySuspendedReason: company?.status === 'suspended' ? company?.suspendedReason || '' : '',
          status: membership.status,
          employeeId: membership.employeeId || '',
          designation: membership.designation || '',
          department: membership.department || '',
          joinedAt: membership.joinedAt || null,
          suspendedAt: membership.suspendedAt || null,
          suspensionReason: membership.suspensionReason || membership.statusReason || '',
          removedAt: membership.removedAt || membership.revokedAt || null,
          removalReason: membership.removalReason || membership.statusReason || '',
          removalType: membership.removalType || '',
        }
      : null,
  };
}

function buildAuthResponse(user, authContext, extra = {}) {
  const sanitizedUser = sanitizeUserForAuth(user);
  return {
    user: sanitizedUser,
    accessState: authContext.accessState,
    workspace: authContext.workspace,
    membershipContext: authContext.membershipContext || null,
    permissions: authContext.permissions,
    ...extra,
  };
}

async function authenticateCredentials({ email, password, ip = '', userAgent = '' }) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const policies = await getSecurityPolicies();

  const user = await User.findOne({ email: normalizedEmail }).select(
    '+password +failedLoginAttempts +lockUntil'
  );

  const isMatch = await bcrypt.compare(
    String(password || ''),
    user ? user.password : DUMMY_BCRYPT_HASH
  );

  if (!user || !isMatch) {
    if (user) {
      const nextAttempts = (user.failedLoginAttempts || 0) + 1;
      user.failedLoginAttempts = nextAttempts;

      let lockedNow = false;
      if (nextAttempts >= policies.maxLoginAttempts) {
        user.lockUntil = new Date(Date.now() + LOCKOUT_DURATION_MS);
        user.failedLoginAttempts = 0;
        lockedNow = true;
      }

      await user.save({ validateBeforeSave: false });

      await logSecurityEvent({
        actor: user,
        action: lockedNow ? 'ACCOUNT_LOCKED' : 'LOGIN_FAILED',
        moduleName: 'auth',
        description: lockedNow
          ? `Account ${user.email} locked after repeated failed login attempts`
          : `Failed login attempt for ${user.email}`,
        metadata: { email: user.email, ip },
      });
    }
    return {
      ok: false,
      statusCode: 401,
      code: 'INVALID_CREDENTIALS',
      message: 'Invalid email or password.',
    };
  }

  if (!user.isActive || user.accountStatus === 'suspended') {
    await logSecurityEvent({
      actor: user,
      action: 'LOGIN_FAILED',
      moduleName: 'auth',
      description: `Login blocked for deactivated/suspended account ${user.email}`,
      metadata: { email: user.email, reason: 'disabled', ip },
    });
    return {
      ok: false,
      statusCode: 403,
      code: ACCESS_STATES.ACCOUNT_DISABLED,
      message: 'Account deactivated. Please contact your system administrator.',
    };
  }

  if (user.lockUntil && user.lockUntil > new Date()) {
    await logSecurityEvent({
      actor: user,
      action: 'LOGIN_FAILED',
      moduleName: 'auth',
      description: `Login blocked for locked account ${user.email}`,
      metadata: { email: user.email, reason: 'locked', ip },
    });
    return {
      ok: false,
      statusCode: 423,
      code: 'ACCOUNT_LOCKED',
      message: 'Account temporarily locked due to multiple failed login attempts. Please try again later.',
    };
  }

  user.failedLoginAttempts = 0;
  user.lockUntil = null;
  user.lastLogin = new Date();
  await user.save({ validateBeforeSave: false });

  // Resolve initial context (mfaVerified defaults to false until Phase 6 TOTP verification)
  const initialContext = await resolveAuthContext(user, { mfaVerified: false });

  const sessionTimeoutMinutes = Math.max(5, Number(policies.sessionTimeoutMinutes) || 60);
  const sessionTtlMs = sessionTimeoutMinutes * 60 * 1000;
  const maxSessionMs = Math.max(sessionTtlMs * 12, 24 * 60 * 60 * 1000);
  const nowMs = Date.now();
  const maxExpiresAt = new Date(nowMs + maxSessionMs);
  const expiresAt = new Date(Math.min(nowMs + sessionTtlMs, maxExpiresAt.getTime()));
  const rawRefreshToken = generateOpaqueToken(48);
  const csrfToken = generateOpaqueToken(32);
  const tokenFamilyId = crypto.randomUUID ? crypto.randomUUID() : generateOpaqueToken(16);

  const session = await Session.create({
    user: user._id,
    activeCompanyId: initialContext.companyId || null,
    activeMembershipId: initialContext.membershipId || null,
    platformRoleSnapshot: user.platformRole || 'user',
    mfaVerified: false,
    authenticationLevel: user.platformRole === 'super_admin' ? 'restricted_mfa' : 'standard',
    challengeExpiresAt:
      user.platformRole === 'super_admin'
        ? new Date(nowMs + Math.max(60, Number(process.env.MFA_CHALLENGE_TTL) || 600) * 1000)
        : null,
    tokenFamilyId,
    refreshTokenHash: hashToken(rawRefreshToken),
    expiresAt,
    maxExpiresAt,
    userAgent: String(userAgent || '').slice(0, 256),
    ip: String(ip || '').slice(0, 64),
  });

  const accessToken = generateToken(user._id, user.role, {
    expiresIn: '15m',
    sessionId: session._id,
  });

  await logSecurityEvent({
    actor: user,
    companyId: initialContext.companyId || null,
    action: 'LOGIN_SUCCESS',
    moduleName: 'auth',
    description: `User ${user.email} signed in (${initialContext.accessState})`,
    metadata: {
      sessionId: String(session._id),
      accessState: initialContext.accessState,
      ip,
    },
  });

  return {
    ok: true,
    user,
    session,
    authContext: { ...initialContext, sessionId: String(session._id) },
    accessToken,
    rawRefreshToken,
    csrfToken,
    sessionTtlMs,
  };
}

async function rotateRefreshSession({ rawRefreshToken }) {
  const tokenHash = hashToken(rawRefreshToken);
  const now = new Date();
  const policies = await getSecurityPolicies();
  const sessionTimeoutMinutes = Math.max(5, Number(policies.sessionTimeoutMinutes) || 60);
  const sessionTtlMs = sessionTimeoutMinutes * 60 * 1000;

  const nextRefreshToken = generateOpaqueToken(48);
  const nextRefreshHash = hashToken(nextRefreshToken);
  const nextCsrfToken = generateOpaqueToken(32);

  // 1. Atomic rotation
  const rotatedSession = await Session.findOneAndUpdate(
    {
      refreshTokenHash: tokenHash,
      revokedAt: null,
      expiresAt: { $gt: now },
      maxExpiresAt: { $gt: now },
    },
    {
      $set: {
        refreshTokenHash: nextRefreshHash,
        previousRefreshTokenHash: tokenHash,
        previousTokenExpiresAt: new Date(now.getTime() + CONCURRENT_REFRESH_GRACE_MS),
        lastUsedAt: now,
      },
    },
    { returnDocument: 'before' }
  );

  if (rotatedSession) {
    const user = await User.findById(rotatedSession.user);
    if (!user || !user.isActive || user.accountStatus === 'suspended') {
      await Session.updateOne(
        { _id: rotatedSession._id },
        { $set: { revokedAt: now, revokedReason: !user ? 'user_deleted' : 'user_deactivated' } }
      );
      return {
        ok: false,
        statusCode: !user ? 401 : 403,
        code: !user ? 'USER_NOT_FOUND' : ACCESS_STATES.ACCOUNT_DISABLED,
        message: 'Account unavailable or deactivated.',
      };
    }

    if (
      user.passwordChangedAt &&
      rotatedSession.createdAt &&
      rotatedSession.createdAt.getTime() < user.passwordChangedAt.getTime() - 1000
    ) {
      await Session.updateOne(
        { _id: rotatedSession._id },
        { $set: { revokedAt: now, revokedReason: 'password_changed' } }
      );
      return {
        ok: false,
        statusCode: 401,
        code: 'PASSWORD_CHANGED',
        message: 'Session invalidated due to password change. Please log in again.',
      };
    }

    const authContext = await resolveAuthContext(user, rotatedSession);
    const boundedExpiresAt = new Date(
      Math.min(now.getTime() + sessionTtlMs, rotatedSession.maxExpiresAt.getTime())
    );
    await Session.updateOne(
      { _id: rotatedSession._id },
      {
        $set: {
          expiresAt: boundedExpiresAt,
          activeCompanyId: authContext.companyId || null,
          activeMembershipId: authContext.membershipId || null,
        },
      }
    );

    const accessToken = generateToken(user._id, user.role, {
      expiresIn: '15m',
      sessionId: rotatedSession._id,
    });

    return {
      ok: true,
      user,
      session: rotatedSession,
      authContext,
      accessToken,
      rawRefreshToken: nextRefreshToken,
      csrfToken: nextCsrfToken,
      sessionTtlMs,
    };
  }

  // 2. Concurrent-tab grace window check
  const graceSession = await Session.findOne({
    previousRefreshTokenHash: tokenHash,
    previousTokenExpiresAt: { $gt: now },
    revokedAt: null,
    expiresAt: { $gt: now },
    maxExpiresAt: { $gt: now },
  }).lean();

  if (graceSession) {
    const user = await User.findById(graceSession.user);
    if (!user || !user.isActive || user.accountStatus === 'suspended') {
      return {
        ok: false,
        statusCode: 403,
        code: ACCESS_STATES.ACCOUNT_DISABLED,
        message: 'Account unavailable or deactivated.',
      };
    }
    const authContext = await resolveAuthContext(user, graceSession);
    const accessToken = generateToken(user._id, user.role, {
      expiresIn: '15m',
      sessionId: graceSession._id,
    });
    return {
      ok: true,
      isGrace: true,
      user,
      session: graceSession,
      authContext,
      accessToken,
      rawRefreshToken: null,
      csrfToken: nextCsrfToken,
      sessionTtlMs,
    };
  }

  // 3. Replay detection
  const reusedSession = await Session.findOne({
    $or: [{ refreshTokenHash: tokenHash }, { previousRefreshTokenHash: tokenHash }],
  });

  if (reusedSession) {
    await Session.updateMany(
      { user: reusedSession.user, revokedAt: null },
      { $set: { revokedAt: now, revokedReason: 'refresh_reuse_detected' } }
    );

    await logSecurityEvent({
      actor: { _id: reusedSession.user, role: 'system', fullName: 'SessionMonitor' },
      action: 'SESSION_REPLAY_DETECTED',
      moduleName: 'auth',
      description: 'Revoked all user sessions due to refresh token replay attempt',
      targetId: reusedSession.user,
      metadata: { sessionId: String(reusedSession._id) },
    });
  }

  return {
    ok: false,
    statusCode: 401,
    code: 'SESSION_REVOKED_OR_EXPIRED',
    message: 'Session expired or revoked. Please log in again.',
  };
}

async function revokeSessionById(sessionId, reason = 'user_logout') {
  if (!sessionId) return;
  await Session.updateOne(
    { _id: sessionId, revokedAt: null },
    { $set: { revokedAt: new Date(), revokedReason: reason } }
  );
}

async function revokeAllUserSessions(userId, reason = 'logout_all') {
  if (!userId) return;
  await Session.updateMany(
    { user: userId, revokedAt: null },
    { $set: { revokedAt: new Date(), revokedReason: reason } }
  );
}

const MAX_RECOVERY_FAILED_ATTEMPTS = 5;

async function recoverPasswordWithCode({ email, recoveryCode, newPassword }) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const codeHash = hashRecoveryCode(recoveryCode);
  const genericFailure = {
    ok: false,
    statusCode: 400,
    code: 'RECOVERY_CODE_INVALID',
    message: 'Invalid email address or recovery code.',
  };

  if (!normalizedEmail || !codeHash) {
    return genericFailure;
  }

  const pwCheck = validateCompanyAdminPassword(newPassword);
  if (!pwCheck.valid) {
    return {
      ok: false,
      statusCode: 400,
      code: 'WEAK_PASSWORD',
      message: pwCheck.message,
    };
  }

  const now = new Date();
  const candidate = await User.findOne({ email: normalizedEmail })
    .select('+passwordRecoveryCodeHashes +passwordRecoveryFailedAttempts +passwordRecoveryLockUntil')
    .lean();

  if (!candidate || !candidate.isActive || candidate.accountStatus === 'suspended') {
    return genericFailure;
  }

  if (candidate.passwordRecoveryLockUntil && new Date(candidate.passwordRecoveryLockUntil) > now) {
    return {
      ok: false,
      statusCode: 429,
      code: 'RECOVERY_TEMPORARILY_LOCKED',
      message: 'Too many invalid recovery attempts. Please try again later.',
    };
  }

  // Atomically consume the matching single-use recovery code hash only if not currently locked
  const consumedUser = await User.findOneAndUpdate(
    {
      _id: candidate._id,
      isActive: true,
      accountStatus: 'active',
      passwordRecoveryCodeHashes: codeHash,
      $or: [{ passwordRecoveryLockUntil: null }, { passwordRecoveryLockUntil: { $lte: now } }],
    },
    {
      $pull: { passwordRecoveryCodeHashes: codeHash },
      $set: {
        passwordRecoveryFailedAttempts: 0,
        passwordRecoveryLockUntil: null,
      },
    },
    { returnDocument: 'after' }
  ).select('+password +passwordRecoveryCodeHashes');

  if (!consumedUser) {
    const updatedCandidate = await User.findOneAndUpdate(
      { _id: candidate._id },
      { $inc: { passwordRecoveryFailedAttempts: 1 } },
      { returnDocument: 'after' }
    ).select('passwordRecoveryFailedAttempts');

    if (updatedCandidate && updatedCandidate.passwordRecoveryFailedAttempts >= MAX_RECOVERY_FAILED_ATTEMPTS) {
      await User.updateOne(
        { _id: candidate._id, passwordRecoveryFailedAttempts: { $gte: MAX_RECOVERY_FAILED_ATTEMPTS } },
        {
          $set: {
            passwordRecoveryFailedAttempts: 0,
            passwordRecoveryLockUntil: new Date(now.getTime() + LOCKOUT_DURATION_MS),
          },
        }
      );
    }
    await logSecurityEvent({
      actor: candidate,
      action: 'PASSWORD_RECOVERY_FAILED',
      moduleName: 'auth',
      description: `Invalid password recovery code attempt for ${candidate.email}`,
      targetId: candidate._id,
    });
    return genericFailure;
  }

  consumedUser.password = newPassword;
  consumedUser.passwordChangedAt = now;
  consumedUser.failedLoginAttempts = 0;
  consumedUser.lockUntil = null;
  await consumedUser.save();

  await revokeAllUserSessions(consumedUser._id, 'password_recovered');

  await logSecurityEvent({
    actor: consumedUser,
    action: 'PASSWORD_RECOVERED_WITH_CODE',
    moduleName: 'auth',
    description: `Password recovered using single-use recovery code and all sessions revoked for ${consumedUser.email}`,
    targetId: consumedUser._id,
    metadata: { remainingCodes: (consumedUser.passwordRecoveryCodeHashes || []).length },
  });

  await createPersonalNotification({
    recipientUserId: consumedUser._id,
    scope: 'account',
    title: 'Password Recovered',
    message: 'Your password was updated using a recovery code and all previous sessions were signed out.',
    type: 'info',
    priority: 'high',
    module: 'auth',
    targetPath: '/staff/settings',
    createdBy: consumedUser._id,
  });

  return {
    ok: true,
    remainingCodes: (consumedUser.passwordRecoveryCodeHashes || []).length,
    message: 'Your password has been updated. Please sign in with your new password.',
  };
}

async function getRecoveryCodesStatus(userId) {
  const user = await User.findById(userId)
    .select('+passwordRecoveryCodeHashes passwordRecoveryCodesGeneratedAt passwordRecoveryCodesAcknowledgedAt')
    .lean();
  if (!user) return null;
  return {
    remainingCount: Array.isArray(user.passwordRecoveryCodeHashes) ? user.passwordRecoveryCodeHashes.length : 0,
    generatedAt: user.passwordRecoveryCodesGeneratedAt || null,
    acknowledgedAt: user.passwordRecoveryCodesAcknowledgedAt || null,
  };
}

async function acknowledgeRecoveryCodes(userId) {
  const now = new Date();
  await User.updateOne({ _id: userId }, { $set: { passwordRecoveryCodesAcknowledgedAt: now } });
  return { acknowledgedAt: now };
}

async function regenerateRecoveryCodes({ userId, currentPassword }) {
  const user = await User.findById(userId).select('+password');
  if (!user || !user.isActive || user.accountStatus === 'suspended') {
    return { ok: false, statusCode: 403, code: ACCESS_STATES.ACCOUNT_DISABLED, message: 'Account unavailable.' };
  }
  const matches = await user.comparePassword(String(currentPassword || ''));
  if (!matches) {
    return { ok: false, statusCode: 401, code: 'INVALID_CREDENTIALS', message: 'Current password is incorrect.' };
  }
  const { plaintextCodes, codeHashes } = generateRecoveryCodes();
  const now = new Date();
  await User.updateOne(
    { _id: user._id },
    {
      $set: {
        passwordRecoveryCodeHashes: codeHashes,
        passwordRecoveryCodesGeneratedAt: now,
        passwordRecoveryCodesAcknowledgedAt: null,
        passwordRecoveryFailedAttempts: 0,
        passwordRecoveryLockUntil: null,
      },
    }
  );
  await logSecurityEvent({
    actor: user,
    action: 'RECOVERY_CODES_REGENERATED',
    moduleName: 'auth',
    description: `Password recovery codes regenerated for ${user.email}`,
    targetId: user._id,
  });
  return {
    ok: true,
    recoveryCodes: plaintextCodes,
    generatedAt: now,
  };
}

module.exports = {
  sanitizeUserForAuth,
  resolveAuthContext,
  buildAuthResponse,
  authenticateCredentials,
  rotateRefreshSession,
  revokeSessionById,
  revokeAllUserSessions,
  recoverPasswordWithCode,
  getRecoveryCodesStatus,
  acknowledgeRecoveryCodes,
  regenerateRecoveryCodes,
};
