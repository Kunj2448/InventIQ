const bcrypt = require('bcryptjs');
const User = require('../models/User');
const Session = require('../models/Session');
const generateToken = require('../utils/generateToken');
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

const LOCKOUT_DURATION_MS = 15 * 60 * 1000;
// Pre-computed bcrypt hash used for constant-time comparison when account does not exist
const DUMMY_BCRYPT_HASH = '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy';

/**
 * @desc    Register a new user account (Admin only)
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
      createdBy: req.user._id,
    });

    await logSecurityEvent({
      actor: req.user,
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
    const normalizedEmail = email.trim().toLowerCase();
    const policies = await getSecurityPolicies();
    const isProduction = process.env.NODE_ENV === 'production';

    const user = await User.findOne({ email: normalizedEmail }).select(
      '+password +failedLoginAttempts +lockUntil'
    );

    // Always run bcrypt comparison to avoid timing-based account enumeration
    const isMatch = await bcrypt.compare(password, user ? user.password : DUMMY_BCRYPT_HASH);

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
          metadata: { email: user.email, ip: req.ip },
        });
      }
      return sendError(res, 'Invalid email or password.', 401);
    }

    if (!user.isActive) {
      await logSecurityEvent({
        actor: user,
        action: 'LOGIN_FAILED',
        moduleName: 'auth',
        description: `Login blocked for deactivated account ${user.email}`,
        metadata: { email: user.email, reason: 'inactive', ip: req.ip },
      });
      return sendError(res, 'Account deactivated. Please contact your system administrator.', 403);
    }

    if (user.lockUntil && user.lockUntil > new Date()) {
      await logSecurityEvent({
        actor: user,
        action: 'LOGIN_FAILED',
        moduleName: 'auth',
        description: `Login blocked for locked account ${user.email}`,
        metadata: { email: user.email, reason: 'locked', ip: req.ip },
      });
      return sendError(
        res,
        'Account temporarily locked due to multiple failed login attempts. Please try again later.',
        423
      );
    }

    user.failedLoginAttempts = 0;
    user.lockUntil = null;
    user.lastLogin = new Date();
    await user.save({ validateBeforeSave: false });

    const sessionTimeoutMinutes = Math.max(5, Number(policies.sessionTimeoutMinutes) || 60);
    const sessionTtlMs = sessionTimeoutMinutes * 60 * 1000;
    const maxSessionMs = Math.max(sessionTtlMs * 12, 24 * 60 * 60 * 1000);
    const nowMs = Date.now();
    const maxExpiresAt = new Date(nowMs + maxSessionMs);
    const expiresAt = new Date(Math.min(nowMs + sessionTtlMs, maxExpiresAt.getTime()));
    const rawRefreshToken = generateOpaqueToken(48);
    const csrfToken = generateOpaqueToken(32);

    const session = await Session.create({
      user: user._id,
      refreshTokenHash: hashToken(rawRefreshToken),
      expiresAt,
      maxExpiresAt,
      userAgent: String(req.headers['user-agent'] || '').slice(0, 256),
      ip: String(req.ip || '').slice(0, 64),
    });

    const accessToken = generateToken(user._id, user.role, {
      expiresIn: '15m',
      sessionId: session._id,
    });

    setAuthCookies(res, {
      accessToken,
      refreshToken: rawRefreshToken,
      csrfToken,
      isProduction,
      sessionTtlMs,
    });

    await logSecurityEvent({
      actor: user,
      action: 'LOGIN_SUCCESS',
      moduleName: 'auth',
      description: `User ${user.email} signed in`,
      metadata: { sessionId: String(session._id), ip: req.ip },
    });

    const payload = {
      user: {
        _id: user._id,
        fullName: user.fullName,
        email: user.email,
        phone: user.phone,
        role: user.role,
        profileImage: user.profileImage,
        isActive: user.isActive,
        lastLogin: user.lastLogin,
      },
      csrfToken,
    };

    // Expose Bearer token in automated test harness only (browser uses HttpOnly cookies)
    if (process.env.NODE_ENV === 'test') {
      payload.token = accessToken;
    }

    return sendSuccess(res, 'Login successful', payload);
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Rotate Refresh Token & Issue Fresh Short-Lived Access Token
 *          Uses atomic findOneAndUpdate + 15s concurrent-tab grace window + replay detection.
 * @route   POST /api/auth/refresh
 * @access  Cookie-authenticated (Refresh Cookie)
 */
const CONCURRENT_REFRESH_GRACE_MS = 15 * 1000;

const refresh = async (req, res, next) => {
  try {
    const isProduction = process.env.NODE_ENV === 'production';
    const cookies = req.cookies || parseCookies(req);
    const rawRefresh = cookies[REFRESH_COOKIE];

    if (!rawRefresh) {
      clearAuthCookies(res, isProduction);
      return sendError(res, 'Refresh session missing. Please log in again.', 401);
    }

    const tokenHash = hashToken(rawRefresh);
    const now = new Date();
    const policies = await getSecurityPolicies();
    const sessionTimeoutMinutes = Math.max(5, Number(policies.sessionTimeoutMinutes) || 60);
    const sessionTtlMs = sessionTimeoutMinutes * 60 * 1000;

    const nextRefreshToken = generateOpaqueToken(48);
    const nextRefreshHash = hashToken(nextRefreshToken);
    const nextCsrfToken = generateOpaqueToken(32);

    // 1. Atomic rotation if tokenHash matches active, unexpired session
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
      if (!user || !user.isActive) {
        await Session.updateOne(
          { _id: rotatedSession._id },
          { $set: { revokedAt: now, revokedReason: !user ? 'user_deleted' : 'user_deactivated' } }
        );
        clearAuthCookies(res, isProduction);
        return sendError(res, 'Account unavailable or deactivated.', !user ? 401 : 403);
      }

      // Clamp sliding expiresAt to absolute maxExpiresAt
      const boundedExpiresAt = new Date(
        Math.min(now.getTime() + sessionTtlMs, rotatedSession.maxExpiresAt.getTime())
      );
      await Session.updateOne({ _id: rotatedSession._id }, { $set: { expiresAt: boundedExpiresAt } });

      const accessToken = generateToken(user._id, user.role, {
        expiresIn: '15m',
        sessionId: rotatedSession._id,
      });

      setAuthCookies(res, {
        accessToken,
        refreshToken: nextRefreshToken,
        csrfToken: nextCsrfToken,
        isProduction,
        sessionTtlMs: Math.max(60000, boundedExpiresAt.getTime() - now.getTime()),
      });

      return sendSuccess(res, 'Session refreshed successfully', {
        user,
        csrfToken: nextCsrfToken,
      });
    }

    // 2. Did not rotate: check concurrent-tab grace window, replay, or expiration
    const existing = await Session.findOne({
      $or: [{ refreshTokenHash: tokenHash }, { previousRefreshTokenHash: tokenHash }],
    });

    if (!existing) {
      clearAuthCookies(res, isProduction);
      return sendError(res, 'Invalid refresh session. Please log in again.', 401);
    }

    // Concurrent tab grace window: previous token used within 15s of rotation on active session
    if (
      existing.previousRefreshTokenHash === tokenHash &&
      !existing.revokedAt &&
      existing.previousTokenExpiresAt &&
      existing.previousTokenExpiresAt > now &&
      existing.expiresAt > now &&
      existing.maxExpiresAt > now
    ) {
      const user = await User.findById(existing.user);
      if (!user || !user.isActive) {
        clearAuthCookies(res, isProduction);
        return sendError(res, 'Account unavailable or deactivated.', !user ? 401 : 403);
      }
      const accessToken = generateToken(user._id, user.role, {
        expiresIn: '15m',
        sessionId: existing._id,
      });
      setAuthCookies(res, {
        accessToken,
        refreshToken: null,
        csrfToken: nextCsrfToken,
        isProduction,
        sessionTtlMs: Math.max(60000, existing.expiresAt.getTime() - now.getTime()),
      });
      return sendSuccess(res, 'Session synchronized', {
        user,
        csrfToken: nextCsrfToken,
      });
    }

    // Expired idle or absolute lifetime
    if (!existing.revokedAt && (existing.expiresAt <= now || existing.maxExpiresAt <= now)) {
      existing.revokedAt = now;
      existing.revokedReason = 'expired';
      await existing.save();
      clearAuthCookies(res, isProduction);
      return sendError(res, 'Session expired. Please log in again.', 401);
    }

    // Revoked session or stale rotated refresh token replay -> revoke all active sessions for user
    await Session.updateMany(
      { user: existing.user, revokedAt: null },
      { $set: { revokedAt: now, revokedReason: 'refresh_reuse_detected' } }
    );
    clearAuthCookies(res, isProduction);
    await logSecurityEvent({
      actor: { _id: existing.user, role: 'system', fullName: 'SessionMonitor' },
      action: 'SESSION_REVOKED',
      moduleName: 'auth',
      description: 'Revoked all user sessions after replayed/revoked refresh token attempt',
      targetId: existing.user,
      metadata: { sessionId: String(existing._id), ip: req.ip },
    });
    return sendError(res, 'Session revoked. Please log in again.', 401);
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Logout User & Revoke Server-Side Session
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
        { new: true }
      );
    }

    if (!revokedSession && req.sessionId) {
      revokedSession = await Session.findOneAndUpdate(
        { _id: req.sessionId, revokedAt: null },
        { $set: { revokedAt: new Date(), revokedReason: 'logout' } },
        { new: true }
      );
    }

    if (!revokedSession && cookies[ACCESS_COOKIE]) {
      const jwt = require('jsonwebtoken');
      const decoded = jwt.decode(cookies[ACCESS_COOKIE]);
      if (decoded?.sid) {
        revokedSession = await Session.findOneAndUpdate(
          { _id: decoded.sid, revokedAt: null },
          { $set: { revokedAt: new Date(), revokedReason: 'logout' } },
          { new: true }
        );
      }
    }

    if (revokedSession) {
      await logSecurityEvent({
        actor: req.user || { _id: revokedSession.user, role: 'user', fullName: 'User' },
        action: 'LOGOUT',
        moduleName: 'auth',
        description: 'User logged out and server-side session revoked',
        targetId: revokedSession.user,
        metadata: { sessionId: String(revokedSession._id), ip: req.ip },
      });
    }
  } catch {
    // Always clear cookies even if session lookup fails
  }

  clearAuthCookies(res, isProduction);
  return sendSuccess(res, 'Logged out successfully');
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
 * @desc    Get Current Authenticated User Profile
 * @route   GET /api/auth/me
 * @access  Protected
 */
const getMe = async (req, res) => {
  return sendSuccess(res, 'Current authenticated user profile fetched successfully', {
    user: req.user,
  });
};

module.exports = {
  register,
  login,
  refresh,
  logout,
  getCsrfToken,
  getMe,
};
