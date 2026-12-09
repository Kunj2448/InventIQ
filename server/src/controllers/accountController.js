const bcrypt = require('bcryptjs');
const User = require('../models/User');
const { sendSuccess, sendError } = require('../utils/apiResponse');
const { validateCompanyAdminPassword } = require('../utils/passwordPolicy');
const { revokeAllUserSessions } = require('../services/authService');
const { clearAuthCookies } = require('../utils/cookies');
const { logSecurityEvent } = require('../utils/securityLogger');
const { ACCESS_STATES } = require('../utils/accessStates');

function formatPersonalProfile(user, authContext) {
  const isConnected = Boolean(authContext?.companyId);
  const isPending = authContext?.accessState === ACCESS_STATES.CONNECTION_PENDING;
  const connectionStatus = isConnected ? 'connected' : isPending ? 'pending' : 'not_connected';

  return {
    id: String(user._id),
    fullName: user.fullName,
    email: user.email,
    phone: user.phone === '+00 00000 00000' ? '' : user.phone || '',
    accountType: user.accountType || null,
    platformRole: user.platformRole || 'user',
    emailVerified: Boolean(user.emailVerifiedAt),
    emailVerifiedAt: user.emailVerifiedAt || null,
    connectionStatus,
    accessState: authContext?.accessState || null,
    personalPreferences: {
      theme: user.personalPreferences?.theme || 'system',
      compactView: Boolean(user.personalPreferences?.compactView),
    },
    createdAt: user.createdAt,
    passwordChangedAt: user.passwordChangedAt || null,
  };
}

/**
 * GET /api/account/profile
 * Personal profile for verified global accounts (works for unconnected Staff without company membership).
 */
const getProfile = async (req, res, next) => {
  try {
    return sendSuccess(res, 'Personal profile fetched successfully', {
      profile: formatPersonalProfile(req.user, req.authContext),
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/account/profile
 * Updates allowlisted personal fields (fullName, phone) derived strictly from req.user._id.
 */
const updateProfile = async (req, res, next) => {
  try {
    const updates = {};
    if (req.body.fullName !== undefined) {
      updates.fullName = req.body.fullName.trim();
    }
    if (req.body.phone !== undefined) {
      updates.phone = req.body.phone.trim() || '+00 00000 00000';
    }

    const updatedUser = await User.findByIdAndUpdate(
      req.user._id,
      { $set: updates },
      { returnDocument: 'after', runValidators: true }
    );

    if (!updatedUser) {
      return sendError(res, 'Account not found.', 404);
    }

    const action =
      updatedUser.accountType === 'staff' ? 'STAFF_PROFILE_UPDATED' : 'ACCOUNT_PROFILE_UPDATED';
    await logSecurityEvent({
      actor: updatedUser,
      companyId: req.authContext?.companyId || null,
      action,
      moduleName: 'account',
      description: 'Personal profile updated',
      targetId: updatedUser._id,
      metadata: { updatedFields: Object.keys(updates) },
    });

    return sendSuccess(res, 'Profile updated successfully', {
      profile: formatPersonalProfile(updatedUser, req.authContext),
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/account/settings
 */
const getSettings = async (req, res, next) => {
  try {
    return sendSuccess(res, 'Personal settings fetched successfully', {
      preferences: {
        theme: req.user.personalPreferences?.theme || 'system',
        compactView: Boolean(req.user.personalPreferences?.compactView),
      },
      passwordChangedAt: req.user.passwordChangedAt || null,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/account/settings
 */
const updateSettings = async (req, res, next) => {
  try {
    const setFields = {};
    if (req.body.theme !== undefined) {
      setFields['personalPreferences.theme'] = req.body.theme;
    }
    if (req.body.compactView !== undefined) {
      setFields['personalPreferences.compactView'] = req.body.compactView;
    }

    const updatedUser = await User.findByIdAndUpdate(
      req.user._id,
      { $set: setFields },
      { returnDocument: 'after', runValidators: true }
    );

    const action =
      updatedUser.accountType === 'staff' ? 'STAFF_SETTINGS_UPDATED' : 'ACCOUNT_SETTINGS_UPDATED';
    await logSecurityEvent({
      actor: updatedUser,
      companyId: req.authContext?.companyId || null,
      action,
      moduleName: 'account',
      description: 'Personal account preferences updated',
      targetId: updatedUser._id,
      metadata: { updatedKeys: Object.keys(req.body) },
    });

    return sendSuccess(res, 'Personal settings updated successfully', {
      preferences: {
        theme: updatedUser.personalPreferences?.theme || 'system',
        compactView: Boolean(updatedUser.personalPreferences?.compactView),
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/account/change-password
 * Ordinary verified account password change. Super Admin is blocked and must use MFA-verified endpoint.
 */
const changeAccountPassword = async (req, res, next) => {
  try {
    if (req.user.platformRole === 'super_admin') {
      return res.status(403).json({
        success: false,
        code: 'USE_PLATFORM_MFA_PASSWORD_CHANGE',
        message: 'Platform owner password changes require fresh TOTP verification.',
        data: null,
      });
    }

    const { currentPassword, newPassword, confirmPassword } = req.body;
    const pwCheck = validateCompanyAdminPassword(newPassword);
    if (!pwCheck.valid) {
      return sendError(res, pwCheck.message, 400);
    }
    if (newPassword !== confirmPassword) {
      return sendError(res, 'Password confirmation does not match.', 400);
    }

    const userDoc = await User.findById(req.user._id).select('+password');
    if (!userDoc) {
      return sendError(res, 'Account not found.', 404);
    }

    const currentMatches = await bcrypt.compare(currentPassword, userDoc.password);
    if (!currentMatches) {
      return res.status(401).json({
        success: false,
        code: 'INVALID_CURRENT_PASSWORD',
        message: 'Current password is incorrect.',
        data: null,
      });
    }

    const isSamePassword = await bcrypt.compare(newPassword, userDoc.password);
    if (isSamePassword) {
      return sendError(res, 'New password must be different from your current password.', 400);
    }

    userDoc.password = newPassword;
    userDoc.passwordChangedAt = new Date();
    await userDoc.save();

    await revokeAllUserSessions(userDoc._id, 'password_changed');
    clearAuthCookies(res, process.env.NODE_ENV === 'production');

    const action =
      userDoc.accountType === 'staff' ? 'STAFF_PASSWORD_CHANGED' : 'ACCOUNT_PASSWORD_CHANGED';
    await logSecurityEvent({
      actor: userDoc,
      companyId: req.authContext?.companyId || null,
      action,
      moduleName: 'account',
      description: 'Account password changed and active sessions revoked',
      targetId: userDoc._id,
      metadata: { sessionsRevoked: true },
    });

    return sendSuccess(res, 'Password changed successfully. Please sign in again.', {
      reauthenticationRequired: true,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getProfile,
  updateProfile,
  getSettings,
  updateSettings,
  changeAccountPassword,
};
