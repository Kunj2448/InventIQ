const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const Session = require('../models/Session');
const PlatformAuditLog = require('../models/PlatformAuditLog');
const generateToken = require('../utils/generateToken');
const { sendSuccess } = require('../utils/apiResponse');
const {
  generateOpaqueToken,
  hashToken,
  setAuthCookies,
  clearAuthCookies,
} = require('../utils/cookies');
const { encryptMfaSecret, decryptMfaSecret } = require('../utils/mfaCrypto');
const {
  generateTotpSetup,
  verifyTotpCode,
  generateRecoveryCodes,
  hashRecoveryCode,
} = require('../utils/totpService');
const { resolveAuthContext, buildAuthResponse, revokeAllUserSessions } = require('../services/authService');
const { getSecurityPolicies } = require('../utils/securityPolicy');

const MFA_LOCKOUT_MS = 15 * 60 * 1000;
const MAX_MFA_ATTEMPTS = 5;

async function recordFailedMfaAttempt(userId) {
  const updated = await User.findOneAndUpdate(
    { _id: userId },
    { $inc: { mfaFailedAttempts: 1 } },
    { returnDocument: 'after' }
  ).select('mfaFailedAttempts');

  if (updated && updated.mfaFailedAttempts >= MAX_MFA_ATTEMPTS) {
    await User.updateOne(
      { _id: userId, mfaFailedAttempts: { $gte: MAX_MFA_ATTEMPTS } },
      { $set: { mfaFailedAttempts: 0, mfaLockUntil: new Date(Date.now() + MFA_LOCKOUT_MS) } }
    );
  }
}

function setNoStoreHeaders(res) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
}

function sendMfaError(res, message, statusCode, code) {
  setNoStoreHeaders(res);
  return res.status(statusCode).json({
    success: false,
    code,
    message,
    data: null,
  });
}

async function upgradeSessionAndIssueTokens(res, req, user, authenticationLevel = 'mfa_verified') {
  const isProduction = process.env.NODE_ENV === 'production';
  const policies = await getSecurityPolicies();
  const sessionTimeoutMinutes = Math.max(5, Number(policies.sessionTimeoutMinutes) || 60);
  const sessionTtlMs = sessionTimeoutMinutes * 60 * 1000;
  const now = new Date();

  const nextRefreshToken = generateOpaqueToken(48);
  const nextCsrfToken = generateOpaqueToken(32);

  let sessionDoc = null;
  if (req.sessionId) {
    sessionDoc = await Session.findOneAndUpdate(
      { _id: req.sessionId, user: user._id, revokedAt: null },
      {
        $set: {
          mfaVerified: true,
          mfaVerifiedAt: now,
          authenticationLevel,
          challengeExpiresAt: null,
          refreshTokenHash: hashToken(nextRefreshToken),
          previousRefreshTokenHash: null,
          previousTokenExpiresAt: null,
          lastUsedAt: now,
        },
      },
      { returnDocument: 'after' }
    ).lean();
  }

  if (!sessionDoc) {
    const maxExpiresAt = new Date(now.getTime() + Math.max(sessionTtlMs * 12, 24 * 60 * 60 * 1000));
    sessionDoc = await Session.create({
      user: user._id,
      platformRoleSnapshot: 'super_admin',
      mfaVerified: true,
      mfaVerifiedAt: now,
      authenticationLevel,
      refreshTokenHash: hashToken(nextRefreshToken),
      expiresAt: new Date(now.getTime() + sessionTtlMs),
      maxExpiresAt,
      userAgent: String(req.headers['user-agent'] || '').slice(0, 256),
      ip: String(req.ip || '').slice(0, 64),
    });
  }

  const accessToken = generateToken(user._id, user.role, {
    expiresIn: '15m',
    sessionId: sessionDoc._id,
  });

  setAuthCookies(res, {
    accessToken,
    refreshToken: nextRefreshToken,
    csrfToken: nextCsrfToken,
    isProduction,
    sessionTtlMs,
  });

  const authContext = await resolveAuthContext(user, sessionDoc);
  return {
    authContext,
    csrfToken: nextCsrfToken,
    accessToken,
  };
}

/**
 * POST /api/auth/mfa/setup
 */
const setupMfa = async (req, res, next) => {
  try {
    setNoStoreHeaders(res);
    const user = await User.findById(req.user._id).select(
      '+mfaSecretEncrypted +mfaPendingSecretEncrypted +mfaPendingExpiresAt +mfaEnrollmentTokenHash +mfaEnrollmentTokenExpiresAt'
    );
    if (!user || user.platformRole !== 'super_admin') {
      return sendMfaError(res, 'Forbidden: Platform owner privileges required.', 403, 'PLATFORM_ACCESS_DENIED');
    }
    if (user.mfaEnabled) {
      return sendMfaError(res, 'MFA is already enrolled for this account.', 409, 'MFA_ALREADY_ENABLED');
    }
    if (user.mfaEnrollmentTokenHash) {
      const providedToken = String(
        req.body?.enrollmentToken || req.headers['x-mfa-enrollment-token'] || ''
      ).trim();
      if (!providedToken) {
        return sendMfaError(
          res,
          'A valid provisioning enrollment token is required for initial Super Admin MFA setup.',
          403,
          'MFA_ENROLLMENT_TOKEN_REQUIRED'
        );
      }
      if (!user.mfaEnrollmentTokenExpiresAt || user.mfaEnrollmentTokenExpiresAt <= new Date()) {
        return sendMfaError(
          res,
          'Initial MFA enrollment token has expired. Re-run offline reset/provisioning.',
          403,
          'MFA_ENROLLMENT_TOKEN_EXPIRED'
        );
      }
      const providedHash = crypto.createHash('sha256').update(providedToken).digest('hex');
      const expectedBuf = Buffer.from(user.mfaEnrollmentTokenHash, 'hex');
      const providedBuf = Buffer.from(providedHash, 'hex');
      if (expectedBuf.length !== providedBuf.length || !crypto.timingSafeEqual(expectedBuf, providedBuf)) {
        return sendMfaError(res, 'Invalid MFA enrollment token.', 403, 'INVALID_MFA_ENROLLMENT_TOKEN');
      }
    }
    if (req.session?.challengeExpiresAt && new Date(req.session.challengeExpiresAt) <= new Date()) {
      return sendMfaError(res, 'Enrollment session expired. Please sign in again.', 401, 'MFA_CHALLENGE_EXPIRED');
    }

    const ttlSeconds = Math.max(60, Number(process.env.MFA_ENROLLMENT_TTL) || 600);
    const expiresAt = new Date(Date.now() + ttlSeconds * 1000);
    const setup = await generateTotpSetup({ email: user.email });
    const encryptedPending = encryptMfaSecret(setup.secretBase32);

    await User.updateOne(
      { _id: user._id, mfaEnabled: false },
      {
        $set: {
          mfaPendingSecretEncrypted: encryptedPending,
          mfaPendingExpiresAt: expiresAt,
        },
      }
    );

    await PlatformAuditLog.create({
      actorUserId: user._id,
      actorRole: 'super_admin',
      action: 'MFA_ENROLLMENT_STARTED',
      targetType: 'security',
      targetId: String(user._id),
      status: 'success',
      ipAddress: String(req.ip || '').slice(0, 64),
      metadata: { requestId: req.requestId || null },
    });

    return sendSuccess(res, 'MFA setup initialized', {
      qrDataUrl: setup.qrDataUrl,
      manualEntryKey: setup.secretBase32,
      otpauthUri: setup.otpauthUri,
      expiresAt: expiresAt.toISOString(),
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/auth/mfa/setup/confirm
 */
const confirmMfaSetup = async (req, res, next) => {
  try {
    setNoStoreHeaders(res);
    const { code } = req.body || {};
    const user = await User.findById(req.user._id).select(
      '+mfaPendingSecretEncrypted +mfaPendingExpiresAt'
    );

    if (!user || user.platformRole !== 'super_admin') {
      return sendMfaError(res, 'Forbidden: Platform owner privileges required.', 403, 'PLATFORM_ACCESS_DENIED');
    }
    if (user.mfaEnabled) {
      return sendMfaError(res, 'MFA is already enrolled.', 409, 'MFA_ALREADY_ENABLED');
    }
    if (!user.mfaPendingSecretEncrypted || !user.mfaPendingExpiresAt || user.mfaPendingExpiresAt <= new Date()) {
      return sendMfaError(res, 'MFA enrollment challenge has expired. Restart setup.', 400, 'MFA_ENROLLMENT_EXPIRED');
    }

    const secretBase32 = decryptMfaSecret(user.mfaPendingSecretEncrypted);
    const check = verifyTotpCode({ secretBase32, token: code });
    if (!check.valid) {
      return sendMfaError(res, 'Invalid authentication code.', 400, 'INVALID_MFA_CODE');
    }

    const { plaintextCodes, hashedCodes } = generateRecoveryCodes(10);

    const updated = await User.findOneAndUpdate(
      { _id: user._id, mfaEnabled: false },
      {
        $set: {
          mfaEnabled: true,
          mfaSecretEncrypted: user.mfaPendingSecretEncrypted,
          mfaPendingSecretEncrypted: null,
          mfaPendingExpiresAt: null,
          mfaEnrollmentTokenHash: null,
          mfaEnrollmentTokenExpiresAt: null,
          mfaRecoveryCodeHashes: hashedCodes,
          mfaLastAcceptedStep: check.acceptedStep,
          mfaFailedAttempts: 0,
          mfaLockUntil: null,
        },
      },
      { returnDocument: 'after' }
    );

    if (!updated) {
      return sendMfaError(res, 'MFA enrollment already completed.', 409, 'MFA_ALREADY_ENABLED');
    }

    const { authContext, csrfToken, accessToken } = await upgradeSessionAndIssueTokens(
      res,
      req,
      updated,
      'mfa_verified'
    );

    await PlatformAuditLog.create({
      actorUserId: updated._id,
      actorRole: 'super_admin',
      action: 'MFA_ENROLLMENT_COMPLETED',
      targetType: 'security',
      targetId: String(updated._id),
      status: 'success',
      ipAddress: String(req.ip || '').slice(0, 64),
      metadata: { recoveryCodesGenerated: plaintextCodes.length, requestId: req.requestId || null },
    });

    const responseData = buildAuthResponse(updated, authContext, {
      csrfToken,
      recoveryCodes: plaintextCodes,
      ...(process.env.NODE_ENV === 'test' ? { token: accessToken } : {}),
    });

    return sendSuccess(res, 'MFA enrollment confirmed', responseData);
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/auth/mfa/verify
 */
const verifyMfa = async (req, res, next) => {
  try {
    setNoStoreHeaders(res);
    const { code } = req.body || {};
    const user = await User.findById(req.user._id).select(
      '+mfaSecretEncrypted +mfaLastAcceptedStep +mfaFailedAttempts +mfaLockUntil'
    );

    if (!user || user.platformRole !== 'super_admin') {
      return sendMfaError(res, 'Forbidden: Platform owner privileges required.', 403, 'PLATFORM_ACCESS_DENIED');
    }
    if (!user.mfaEnabled || !user.mfaSecretEncrypted) {
      return sendMfaError(res, 'MFA enrollment required.', 403, 'MFA_ENROLLMENT_REQUIRED');
    }
    if (req.session?.challengeExpiresAt && new Date(req.session.challengeExpiresAt) <= new Date()) {
      return sendMfaError(res, 'MFA challenge expired. Please sign in again.', 401, 'MFA_CHALLENGE_EXPIRED');
    }
    if (user.mfaLockUntil && user.mfaLockUntil > new Date()) {
      return sendMfaError(res, 'Too many invalid MFA attempts. Try again later.', 423, 'MFA_LOCKED');
    }

    const secretBase32 = decryptMfaSecret(user.mfaSecretEncrypted);
    const check = verifyTotpCode({
      secretBase32,
      token: code,
      lastAcceptedStep: user.mfaLastAcceptedStep,
    });

    if (!check.valid) {
      await recordFailedMfaAttempt(user._id);

      await PlatformAuditLog.create({
        actorUserId: user._id,
        actorRole: 'super_admin',
        action: 'MFA_VERIFICATION_FAILED',
        targetType: 'security',
        targetId: String(user._id),
        status: 'failure',
        ipAddress: String(req.ip || '').slice(0, 64),
        metadata: { reason: check.reason, requestId: req.requestId || null },
      });

      return sendMfaError(
        res,
        'Invalid or expired authentication code.',
        401,
        check.replayed ? 'MFA_CODE_REPLAYED' : 'INVALID_MFA_CODE'
      );
    }

    // Atomic replay protection against concurrent verification with same time-step
    const stepGuard = await User.findOneAndUpdate(
      {
        _id: user._id,
        $or: [
          { mfaLastAcceptedStep: null },
          { mfaLastAcceptedStep: { $lt: check.acceptedStep } },
        ],
      },
      {
        $set: {
          mfaLastAcceptedStep: check.acceptedStep,
          mfaFailedAttempts: 0,
          mfaLockUntil: null,
        },
      },
      { returnDocument: 'after' }
    );

    if (!stepGuard) {
      return sendMfaError(res, 'Authentication code already used. Wait for the next code.', 401, 'MFA_CODE_REPLAYED');
    }

    const { authContext, csrfToken, accessToken } = await upgradeSessionAndIssueTokens(
      res,
      req,
      stepGuard,
      'mfa_verified'
    );

    await PlatformAuditLog.create({
      actorUserId: stepGuard._id,
      actorRole: 'super_admin',
      action: 'MFA_VERIFICATION_SUCCESS',
      targetType: 'security',
      targetId: String(stepGuard._id),
      status: 'success',
      ipAddress: String(req.ip || '').slice(0, 64),
      metadata: { sessionId: authContext.sessionId, requestId: req.requestId || null },
    });

    const responseData = buildAuthResponse(stepGuard, authContext, {
      csrfToken,
      ...(process.env.NODE_ENV === 'test' ? { token: accessToken } : {}),
    });
    return sendSuccess(res, 'MFA verification successful', responseData);
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/auth/mfa/recovery
 * Requires valid restricted session, verified owner password, and unused recovery code.
 */
const verifyRecoveryCode = async (req, res, next) => {
  try {
    setNoStoreHeaders(res);
    const { password, recoveryCode } = req.body || {};
    if (!password || !recoveryCode) {
      return sendMfaError(res, 'Password and recovery code are required.', 400, 'MISSING_RECOVERY_CREDENTIALS');
    }

    const user = await User.findById(req.user._id).select(
      '+password +mfaRecoveryCodeHashes +mfaFailedAttempts +mfaLockUntil'
    );
    if (!user || user.platformRole !== 'super_admin' || !user.mfaEnabled) {
      return sendMfaError(res, 'Recovery authentication unavailable.', 403, 'MFA_RECOVERY_UNAVAILABLE');
    }
    if (user.mfaLockUntil && user.mfaLockUntil > new Date()) {
      return sendMfaError(res, 'Too many invalid MFA attempts. Try again later.', 423, 'MFA_LOCKED');
    }

    const pwMatch = await bcrypt.compare(String(password), user.password);
    if (!pwMatch) {
      await recordFailedMfaAttempt(user._id);
      await PlatformAuditLog.create({
        actorUserId: user._id,
        actorRole: 'super_admin',
        action: 'MFA_RECOVERY_FAILED',
        targetType: 'security',
        targetId: String(user._id),
        status: 'failure',
        ipAddress: String(req.ip || '').slice(0, 64),
        metadata: { reason: 'invalid_password' },
      });
      return sendMfaError(res, 'Invalid password or recovery code.', 401, 'INVALID_RECOVERY_CODE');
    }

    const codeHash = hashRecoveryCode(recoveryCode);
    const now = new Date();
    const consumedUser = await User.findOneAndUpdate(
      {
        _id: user._id,
        mfaEnabled: true,
        mfaRecoveryCodeHashes: codeHash,
        $or: [{ mfaLockUntil: null }, { mfaLockUntil: { $lte: now } }],
      },
      {
        $pull: { mfaRecoveryCodeHashes: codeHash },
        $set: { mfaFailedAttempts: 0, mfaLockUntil: null },
      },
      { returnDocument: 'after' }
    ).select('+mfaRecoveryCodeHashes');

    if (!consumedUser) {
      await recordFailedMfaAttempt(user._id);
      await PlatformAuditLog.create({
        actorUserId: user._id,
        actorRole: 'super_admin',
        action: 'MFA_RECOVERY_FAILED',
        targetType: 'security',
        targetId: String(user._id),
        status: 'failure',
        ipAddress: String(req.ip || '').slice(0, 64),
        metadata: { reason: 'invalid_or_reused_code' },
      });
      return sendMfaError(res, 'Invalid password or recovery code.', 401, 'INVALID_RECOVERY_CODE');
    }

    const { authContext, csrfToken, accessToken } = await upgradeSessionAndIssueTokens(
      res,
      req,
      consumedUser,
      'recovery_verified'
    );

    await PlatformAuditLog.create({
      actorUserId: consumedUser._id,
      actorRole: 'super_admin',
      action: 'MFA_RECOVERY_CODE_USED',
      targetType: 'security',
      targetId: String(consumedUser._id),
      status: 'success',
      ipAddress: String(req.ip || '').slice(0, 64),
      metadata: {
        remainingCodesCount: consumedUser.mfaRecoveryCodeHashes.length,
        sessionId: authContext.sessionId,
      },
    });

    const responseData = buildAuthResponse(consumedUser, authContext, {
      csrfToken,
      remainingRecoveryCodesCount: consumedUser.mfaRecoveryCodeHashes.length,
      reEnrollmentRecommended: true,
      ...(process.env.NODE_ENV === 'test' ? { token: accessToken } : {}),
    });

    return sendSuccess(res, 'Recovery authentication successful', responseData);
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/auth/mfa/recovery/regenerate
 * Requires PLATFORM_READY + currentPassword + fresh TOTP code + confirm: true
 */
const regenerateRecoveryCodes = async (req, res, next) => {
  try {
    setNoStoreHeaders(res);
    const { currentPassword, code, confirm } = req.body || {};
    if (req.session?.authenticationLevel === 'recovery_verified') {
      return sendMfaError(
        res,
        'Recovery-authenticated sessions must verify with an authenticator app or re-enroll MFA before regenerating codes.',
        403,
        'FRESH_TOTP_REQUIRED'
      );
    }
    if (confirm !== true) {
      return sendMfaError(res, 'Explicit confirmation is required.', 400, 'CONFIRMATION_REQUIRED');
    }

    const user = await User.findById(req.user._id).select(
      '+password +mfaSecretEncrypted +mfaLastAcceptedStep'
    );
    const pwMatch = await bcrypt.compare(String(currentPassword || ''), user.password);
    if (!pwMatch) {
      return sendMfaError(res, 'Invalid current password.', 401, 'INVALID_PASSWORD');
    }

    const secretBase32 = decryptMfaSecret(user.mfaSecretEncrypted);
    const totpCheck = verifyTotpCode({
      secretBase32,
      token: code,
      lastAcceptedStep: user.mfaLastAcceptedStep,
    });
    if (!totpCheck.valid) {
      return sendMfaError(res, 'Invalid or replayed TOTP code.', 401, 'INVALID_MFA_CODE');
    }

    const { plaintextCodes, hashedCodes } = generateRecoveryCodes(10);
    await User.updateOne(
      { _id: user._id },
      {
        $set: {
          mfaRecoveryCodeHashes: hashedCodes,
          mfaLastAcceptedStep: totpCheck.acceptedStep,
        },
      }
    );

    await PlatformAuditLog.create({
      actorUserId: user._id,
      actorRole: 'super_admin',
      action: 'MFA_RECOVERY_CODES_REGENERATED',
      targetType: 'security',
      targetId: String(user._id),
      status: 'success',
      ipAddress: String(req.ip || '').slice(0, 64),
      metadata: { count: plaintextCodes.length },
    });

    return sendSuccess(res, 'Recovery codes regenerated', {
      recoveryCodes: plaintextCodes,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/auth/mfa/change-password
 * Requires PLATFORM_READY + currentPassword + fresh TOTP code + strong newPassword (>=16 chars)
 */
const changeOwnerPassword = async (req, res, next) => {
  try {
    setNoStoreHeaders(res);
    const { currentPassword, newPassword, code } = req.body || {};
    if (req.session?.authenticationLevel === 'recovery_verified') {
      return sendMfaError(
        res,
        'Recovery-authenticated sessions cannot change the owner password without authenticator TOTP verification.',
        403,
        'FRESH_TOTP_REQUIRED'
      );
    }

    if (!newPassword || typeof newPassword !== 'string' || newPassword.length < 16 || Buffer.byteLength(newPassword, 'utf8') > 72) {
      return sendMfaError(
        res,
        'New Super Admin password must be 16 to 72 UTF-8 bytes.',
        400,
        'WEAK_OWNER_PASSWORD'
      );
    }

    const user = await User.findById(req.user._id).select(
      '+password +mfaSecretEncrypted +mfaLastAcceptedStep'
    );
    const pwMatch = await bcrypt.compare(String(currentPassword || ''), user.password);
    if (!pwMatch) {
      return sendMfaError(res, 'Invalid current password.', 401, 'INVALID_PASSWORD');
    }

    const secretBase32 = decryptMfaSecret(user.mfaSecretEncrypted);
    const totpCheck = verifyTotpCode({
      secretBase32,
      token: code,
      lastAcceptedStep: user.mfaLastAcceptedStep,
    });
    if (!totpCheck.valid) {
      return sendMfaError(res, 'Invalid or replayed TOTP code.', 401, 'INVALID_MFA_CODE');
    }

    user.password = newPassword;
    user.mfaLastAcceptedStep = totpCheck.acceptedStep;
    await user.save();

    await revokeAllUserSessions(user._id, 'super_admin_password_changed');
    clearAuthCookies(res, process.env.NODE_ENV === 'production');

    await PlatformAuditLog.create({
      actorUserId: user._id,
      actorRole: 'super_admin',
      action: 'SUPER_ADMIN_PASSWORD_CHANGED',
      targetType: 'security',
      targetId: String(user._id),
      status: 'success',
      ipAddress: String(req.ip || '').slice(0, 64),
      metadata: { sessionsRevoked: true },
    });

    return sendSuccess(res, 'Super Admin password changed. All sessions revoked; please sign in again.');
  } catch (error) {
    next(error);
  }
};

module.exports = {
  setupMfa,
  confirmMfaSetup,
  verifyMfa,
  verifyRecoveryCode,
  regenerateRecoveryCodes,
  changeOwnerPassword,
};
