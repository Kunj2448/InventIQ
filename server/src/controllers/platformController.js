const User = require('../models/User');
const Session = require('../models/Session');
const { sendSuccess } = require('../utils/apiResponse');
const { buildAuthResponse } = require('../services/authService');

/**
 * GET /api/platform/me
 */
const getPlatformMe = async (req, res) => {
  const authData = buildAuthResponse(req.user, req.authContext);
  return sendSuccess(res, 'Platform owner profile fetched', {
    ...authData,
    security: {
      mfaEnabled: Boolean(req.user.mfaEnabled),
      mfaVerified: Boolean(req.session?.mfaVerified),
      authenticationLevel: req.session?.authenticationLevel || 'mfa_verified',
      mfaVerifiedAt: req.session?.mfaVerifiedAt || null,
    },
  });
};

/**
 * GET /api/platform/security/status
 */
const getPlatformSecurityStatus = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id).select('+mfaRecoveryCodeHashes').lean();
    const activeSessionsCount = await Session.countDocuments({
      user: req.user._id,
      revokedAt: null,
      expiresAt: { $gt: new Date() },
    });

    return sendSuccess(res, 'Platform security status fetched', {
      mfaEnabled: Boolean(user?.mfaEnabled),
      remainingRecoveryCodesCount: Array.isArray(user?.mfaRecoveryCodeHashes)
        ? user.mfaRecoveryCodeHashes.length
        : 0,
      authenticationLevel: req.session?.authenticationLevel || 'mfa_verified',
      mfaVerifiedAt: req.session?.mfaVerifiedAt || null,
      mfaResetAt: user?.mfaResetAt || null,
      activeSessionsCount,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getPlatformMe,
  getPlatformSecurityStatus,
};
