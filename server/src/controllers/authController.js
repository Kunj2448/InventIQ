const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Session = require('../models/Session');
const { sendSuccess, sendError } = require('../utils/apiResponse');
const { getSecurityPolicies } = require('../utils/securityPolicy');
const { logSecurityEvent } = require('../utils/securityLogger');
const {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
  CSRF_COOKIE,
  parseCookies,
  hashToken,
  generateOpaqueToken,
  setAuthCookies,
  setCsrfCookie,
  clearAuthCookies,
} = require('../utils/cookies');
const {
  authenticateCredentials,
  rotateRefreshSession,
  revokeSessionById,
  revokeAllUserSessions,
  buildAuthResponse,
  resolveAuthContext,
  recoverPasswordWithCode,
  getRecoveryCodesStatus,
  acknowledgeRecoveryCodes,
  regenerateRecoveryCodes,
} = require('../services/authService');

/**
 * @desc    Register a new user account (Admin only, legacy v2.0 compatibility)
 * @route   POST /api/auth/register
 * @access  Protected (Admin only)
 */
const register = async (req, res, next) => {
  try {
    const { fullName, email, password, phone, role } = req.body;
    const normalizedEmail = email.trim().toLowerCase();

    const policies = await getSecurityPolicies();
    if (password.length < policies.minPasswordLength) {
      return sendError(
        res,
        `Password must be at least ${policies.minPasswordLength} characters long`,
        400
      );
    }

    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) {
      return sendError(res, 'An account with this email address already exists', 409);
    }

    const assignedRole = role === 'admin' ? 'admin' : 'staff';

    const user = await User.create({
      fullName,
      email: normalizedEmail,
      password,
      phone,
      role: assignedRole,
      platformRole: 'user',
      createdBy: req.user._id,
    });

    await logSecurityEvent({
      actor: req.user,
      companyId: req.companyId || null,
      action: 'USER_CREATED',
      moduleName: 'auth',
      description: `Admin registered ${user.role} account ${user.email}`,
      targetId: user._id,
      metadata: { targetEmail: user.email, assignedRole: user.role },
    });

    return sendSuccess(
      res,
      `User account registered successfully as ${user.role}`,
      {
        user: {
          _id: user._id,
          fullName: user.fullName,
          email: user.email,
          phone: user.phone,
          role: user.role,
          isActive: user.isActive,
          createdAt: user.createdAt,
        },
      },
      201
    );
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Authenticate User & Establish Revocable HttpOnly Cookie Session
 * @route   POST /api/auth/login
 * @access  Public (Rate-limited)
 */
const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const isProduction = process.env.NODE_ENV === 'production';

    const result = await authenticateCredentials({
      email,
      password,
      ip: req.ip,
      userAgent: req.headers['user-agent'],
    });

    if (!result.ok) {
      return res.status(result.statusCode).json({
        success: false,
        code: result.code,
        message: result.message,
        data: null,
      });
    }

    setAuthCookies(res, {
      accessToken: result.accessToken,
      refreshToken: result.rawRefreshToken,
      csrfToken: result.csrfToken,
      isProduction,
      sessionTtlMs: result.sessionTtlMs,
    });

    const authData = buildAuthResponse(result.user, result.authContext, {
      csrfToken: result.csrfToken,
      ...(process.env.NODE_ENV === 'test' ? { token: result.accessToken } : {}),
    });

    return sendSuccess(res, 'Login successful', authData);
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Rotate Refresh Token & Issue Fresh Short-Lived Access Token
 * @route   POST /api/auth/refresh
 * @access  Cookie-authenticated (Refresh Cookie)
 */
const refresh = async (req, res, next) => {
  try {
    const isProduction = process.env.NODE_ENV === 'production';
    const cookies = req.cookies || parseCookies(req);
    const rawRefresh = cookies[REFRESH_COOKIE];

    if (!rawRefresh) {
      clearAuthCookies(res, isProduction);
      return sendError(res, 'Refresh session missing. Please log in again.', 401);
    }

    const result = await rotateRefreshSession({ rawRefreshToken: rawRefresh });

    if (!result.ok) {
      clearAuthCookies(res, isProduction);
      return res.status(result.statusCode).json({
        success: false,
        code: result.code,
        message: result.message,
        data: null,
      });
    }

    setAuthCookies(res, {
      accessToken: result.accessToken,
      refreshToken: result.rawRefreshToken,
      csrfToken: result.csrfToken,
      isProduction,
      sessionTtlMs: result.sessionTtlMs,
    });

    const authData = buildAuthResponse(result.user, result.authContext, {
      csrfToken: result.csrfToken,
    });

    return sendSuccess(
      res,
      result.isGrace ? 'Session synchronized' : 'Session refreshed successfully',
      authData
    );
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Logout User & Revoke Current Server-Side Session
 * @route   POST /api/auth/logout
 * @access  Public / Protected
 */
const logout = async (req, res) => {
  const isProduction = process.env.NODE_ENV === 'production';
  try {
    const cookies = req.cookies || parseCookies(req);
    const rawRefresh = cookies[REFRESH_COOKIE];
    let revokedSession = null;

    if (rawRefresh) {
      revokedSession = await Session.findOneAndUpdate(
        { refreshTokenHash: hashToken(rawRefresh), revokedAt: null },
        { $set: { revokedAt: new Date(), revokedReason: 'logout' } },
        { returnDocument: 'after' }
      );
    }

    if (!revokedSession && req.sessionId) {
      revokedSession = await Session.findOneAndUpdate(
        { _id: req.sessionId, revokedAt: null },
        { $set: { revokedAt: new Date(), revokedReason: 'logout' } },
        { returnDocument: 'after' }
      );
    }

    if (!revokedSession && cookies[ACCESS_COOKIE]) {
      const decoded = jwt.decode(cookies[ACCESS_COOKIE]);
      if (decoded?.sid) {
        await revokeSessionById(decoded.sid, 'logout');
        revokedSession = await Session.findById(decoded.sid).lean();
      }
    }

    if (revokedSession) {
      await logSecurityEvent({
        actor: req.user || { _id: revokedSession.user, role: 'user', fullName: 'User' },
        companyId: revokedSession.activeCompanyId || null,
        action: 'LOGOUT',
        moduleName: 'auth',
        description: 'User logged out and server-side session revoked',
        targetId: revokedSession.user,
        metadata: { sessionId: String(revokedSession._id), ip: req.ip },
      });
    }
  } catch {
    // Always clear cookies
  }

  clearAuthCookies(res, isProduction);
  return sendSuccess(res, 'Logged out successfully');
};

/**
 * @desc    Logout From All Devices (Revoke all active user sessions)
 * @route   POST /api/auth/logout-all
 * @access  Protected
 */
const logoutAll = async (req, res, next) => {
  const isProduction = process.env.NODE_ENV === 'production';
  try {
    await revokeAllUserSessions(req.user._id, 'logout_all_devices');
    await logSecurityEvent({
      actor: req.user,
      companyId: req.companyId || null,
      action: 'LOGOUT_ALL',
      moduleName: 'auth',
      description: `User ${req.user.email} revoked all active sessions`,
      targetId: req.user._id,
      metadata: { ip: req.ip },
    });
    clearAuthCookies(res, isProduction);
    return sendSuccess(res, 'All active sessions have been revoked');
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Issue or Return CSRF Double-Submit Token Cookie
 * @route   GET /api/auth/csrf
 * @access  Public
 */
const getCsrfToken = async (req, res) => {
  const isProduction = process.env.NODE_ENV === 'production';
  const cookies = req.cookies || parseCookies(req);
  const csrfToken = cookies[CSRF_COOKIE] || generateOpaqueToken(32);
  setCsrfCookie(res, { csrfToken, isProduction });
  return sendSuccess(res, 'CSRF token issued', { csrfToken });
};

/**
 * @desc    Get Current Authenticated User Profile & Resolved Access State
 * @route   GET /api/auth/me
 * @access  Protected (requireAuthentication + requireActiveAccount)
 */
const getMe = async (req, res) => {
  const authContext = req.authContext || (await resolveAuthContext(req.user, req.session));
  const authData = buildAuthResponse(req.user, authContext);
  return sendSuccess(res, 'Current authenticated user profile fetched successfully', authData);
};

/**
 * @desc    Recover Password using Single-Use Recovery Code
 * @route   POST /api/auth/recover-password
 * @access  Public (Rate Limited, Non-Enumerating)
 */
const recoverPassword = async (req, res, next) => {
  try {
    const result = await recoverPasswordWithCode({
      email: req.body.email,
      recoveryCode: req.body.recoveryCode,
      newPassword: req.body.newPassword,
    });
    if (!result.ok) {
      return sendError(res, result.message, result.statusCode, result.code);
    }
    clearAuthCookies(res, process.env.NODE_ENV === 'production');
    return sendSuccess(res, result.message, { remainingCodes: result.remainingCodes });
  } catch (error) {
    next(error);
  }
};

const getRecoveryCodesStatusController = async (req, res, next) => {
  try {
    const status = await getRecoveryCodesStatus(req.user._id);
    return sendSuccess(res, 'Recovery code status fetched.', status);
  } catch (error) {
    next(error);
  }
};

const acknowledgeRecoveryCodesController = async (req, res, next) => {
  try {
    const result = await acknowledgeRecoveryCodes(req.user._id);
    return sendSuccess(res, 'Recovery codes acknowledged.', result);
  } catch (error) {
    next(error);
  }
};

const regenerateRecoveryCodesController = async (req, res, next) => {
  try {
    const result = await regenerateRecoveryCodes({
      userId: req.user._id,
      currentPassword: req.body.currentPassword,
    });
    if (!result.ok) {
      return sendError(res, result.message, result.statusCode, result.code);
    }
    return sendSuccess(res, 'New recovery codes generated. Previous codes are now invalid.', {
      recoveryCodes: result.recoveryCodes,
      generatedAt: result.generatedAt,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  register,
  login,
  refresh,
  logout,
  logoutAll,
  getCsrfToken,
  getMe,
  recoverPassword,
  getRecoveryCodesStatusController,
  acknowledgeRecoveryCodesController,
  regenerateRecoveryCodesController,
};
