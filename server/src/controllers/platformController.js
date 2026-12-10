const User = require('../models/User');
const Session = require('../models/Session');
const { sendSuccess } = require('../utils/apiResponse');
const { buildAuthResponse } = require('../services/authService');
const platformService = require('../services/platformService');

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

const getDashboard = async (req, res, next) => {
  try {
    const data = await platformService.getPlatformDashboard(req.query.range || '30d');
    return sendSuccess(res, 'Platform dashboard fetched', data);
  } catch (error) {
    next(error);
  }
};

const getCompanies = async (req, res, next) => {
  try {
    const data = await platformService.listCompanies(req.query);
    return sendSuccess(res, 'Companies fetched', data);
  } catch (error) {
    next(error);
  }
};

const getCompanyById = async (req, res, next) => {
  try {
    const data = await platformService.getCompanyDetails(req.params.id);
    return sendSuccess(res, 'Company details fetched', data);
  } catch (error) {
    next(error);
  }
};

const suspendCompany = async (req, res, next) => {
  try {
    const data = await platformService.suspendCompany({
      companyId: req.params.id,
      reason: req.body.reason,
      reasonCategory: req.body.reasonCategory,
      internalNote: req.body.internalNote || '',
      actor: req.user,
      ipAddress: req.ip || '',
      userAgent: req.get('user-agent') || '',
    });
    return sendSuccess(res, 'Company workspace suspended', data);
  } catch (error) {
    next(error);
  }
};

const reactivateCompany = async (req, res, next) => {
  try {
    const data = await platformService.reactivateCompany({
      companyId: req.params.id,
      reason: req.body?.reason || '',
      actor: req.user,
      ipAddress: req.ip || '',
      userAgent: req.get('user-agent') || '',
    });
    return sendSuccess(res, 'Company workspace reactivated', data);
  } catch (error) {
    next(error);
  }
};

const getUsers = async (req, res, next) => {
  try {
    const data = await platformService.listUsers(req.query);
    return sendSuccess(res, 'Platform users fetched', data);
  } catch (error) {
    next(error);
  }
};

const getUserById = async (req, res, next) => {
  try {
    const data = await platformService.getUserDetails(req.params.id);
    return sendSuccess(res, 'User details fetched', data);
  } catch (error) {
    next(error);
  }
};

const suspendUser = async (req, res, next) => {
  try {
    const data = await platformService.suspendUserAccount({
      userId: req.params.id,
      reason: req.body.reason,
      actor: req.user,
      ipAddress: req.ip || '',
      userAgent: req.get('user-agent') || '',
    });
    return sendSuccess(res, 'User account suspended', data);
  } catch (error) {
    next(error);
  }
};

const reactivateUser = async (req, res, next) => {
  try {
    const data = await platformService.reactivateUserAccount({
      userId: req.params.id,
      reason: req.body?.reason || '',
      actor: req.user,
      ipAddress: req.ip || '',
      userAgent: req.get('user-agent') || '',
    });
    return sendSuccess(res, 'User account reactivated', data);
  } catch (error) {
    next(error);
  }
};

const revokeUserSessions = async (req, res, next) => {
  try {
    const data = await platformService.revokeUserSessions({
      userId: req.params.id,
      reason: req.body?.reason || '',
      actor: req.user,
      ipAddress: req.ip || '',
      userAgent: req.get('user-agent') || '',
    });
    return sendSuccess(res, 'User sessions revoked', data);
  } catch (error) {
    next(error);
  }
};

const getMemberships = async (req, res, next) => {
  try {
    const data = await platformService.listMemberships(req.query);
    return sendSuccess(res, 'Platform memberships fetched', data);
  } catch (error) {
    next(error);
  }
};

const getAnalytics = async (req, res, next) => {
  try {
    const data = await platformService.getPlatformAnalytics(req.query.range || '30d');
    return sendSuccess(res, 'Platform analytics fetched', data);
  } catch (error) {
    next(error);
  }
};

const getSystemHealth = async (req, res, next) => {
  try {
    const data = await platformService.getSystemHealthSummary();
    return sendSuccess(res, 'System health fetched', data);
  } catch (error) {
    next(error);
  }
};

const getSecurityEvents = async (req, res, next) => {
  try {
    const data = await platformService.listSecurityEvents(req.query);
    return sendSuccess(res, 'Security events fetched', data);
  } catch (error) {
    next(error);
  }
};

const getSessions = async (req, res, next) => {
  try {
    const data = await platformService.listSessions(req.query, req.session?._id);
    return sendSuccess(res, 'Sessions fetched', data);
  } catch (error) {
    next(error);
  }
};

const revokeSession = async (req, res, next) => {
  try {
    const data = await platformService.revokeSessionById({
      sessionId: req.params.id,
      confirmCurrentSession: Boolean(req.body?.confirmCurrentSession),
      reason: req.body?.reason || '',
      actor: req.user,
      currentSessionId: req.session?._id,
      ipAddress: req.ip || '',
      userAgent: req.get('user-agent') || '',
    });
    return sendSuccess(res, 'Session revoked', data);
  } catch (error) {
    next(error);
  }
};

const revokeSessionsBulk = async (req, res, next) => {
  try {
    const data = await platformService.revokeSessionsBulk({
      sessionIds: req.body.sessionIds,
      confirmCurrentSession: Boolean(req.body?.confirmCurrentSession),
      reason: req.body?.reason || '',
      actor: req.user,
      currentSessionId: req.session?._id,
      ipAddress: req.ip || '',
      userAgent: req.get('user-agent') || '',
    });
    return sendSuccess(res, 'Selected sessions revoked', data);
  } catch (error) {
    next(error);
  }
};

const getAuditLogs = async (req, res, next) => {
  try {
    const data = await platformService.listAuditLogs(req.query);
    return sendSuccess(res, 'Platform audit logs fetched', data);
  } catch (error) {
    next(error);
  }
};

const getSettings = async (req, res, next) => {
  try {
    const data = await platformService.getPlatformSettings();
    return sendSuccess(res, 'Platform settings fetched', { settings: data });
  } catch (error) {
    next(error);
  }
};

const updateSettings = async (req, res, next) => {
  try {
    const data = await platformService.updatePlatformSettings({
      payload: req.body,
      actor: req.user,
      ipAddress: req.ip || '',
      userAgent: req.get('user-agent') || '',
    });
    return sendSuccess(res, 'Platform settings updated', { settings: data });
  } catch (error) {
    next(error);
  }
};

const updateProfile = async (req, res, next) => {
  try {
    const data = await platformService.updateSuperAdminProfile({
      payload: req.body,
      actor: req.user,
      ipAddress: req.ip || '',
      userAgent: req.get('user-agent') || '',
    });
    return sendSuccess(res, 'Super Admin profile updated', { user: data });
  } catch (error) {
    next(error);
  }
};

const publishAnnouncement = async (req, res, next) => {
  try {
    const data = await platformService.publishPlatformAnnouncement({
      title: req.body.title,
      message: req.body.message,
      priority: req.body.priority || 'medium',
      actor: req.user,
      ipAddress: req.ip || '',
      userAgent: req.get('user-agent') || '',
    });
    return sendSuccess(res, 'Platform announcement published', { announcement: data }, 201);
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getPlatformMe,
  getPlatformSecurityStatus,
  getDashboard,
  getCompanies,
  getCompanyById,
  suspendCompany,
  reactivateCompany,
  getUsers,
  getUserById,
  suspendUser,
  reactivateUser,
  revokeUserSessions,
  getMemberships,
  getAnalytics,
  getSystemHealth,
  getSecurityEvents,
  getSessions,
  revokeSession,
  revokeSessionsBulk,
  getAuditLogs,
  getSettings,
  updateSettings,
  publishAnnouncement,
  updateProfile,
};
