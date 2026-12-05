const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Session = require('../models/Session');
const { sendError } = require('../utils/apiResponse');
const { ACCESS_COOKIE, parseCookies } = require('../utils/cookies');
const { logSecurityEvent } = require('../utils/securityLogger');

/**
 * Protect Routes - Verifies HS256 JWT from HttpOnly cookie or Authorization header,
 * enforces server-side revocable Session, passwordChangedAt, and active user status.
 */
const protect = async (req, res, next) => {
  const cookies = req.cookies || parseCookies(req);
  req.cookies = cookies;

  let token = cookies[ACCESS_COOKIE] || null;

  if (!token && req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (!token) {
    return sendError(res, 'Access denied. Authentication token missing.', 401);
  }

  try {
    const secret = process.env.JWT_SECRET;
    if (!secret || !secret.trim()) {
      return sendError(res, 'Server authentication configuration error.', 500);
    }

    const decoded = jwt.verify(token, secret.trim(), { algorithms: ['HS256'] });

    if (decoded.sid) {
      const now = new Date();
      const session = await Session.findById(decoded.sid)
        .select('revokedAt expiresAt maxExpiresAt')
        .lean();
      if (
        !session ||
        session.revokedAt ||
        session.expiresAt <= now ||
        (session.maxExpiresAt && session.maxExpiresAt <= now)
      ) {
        return sendError(res, 'Session revoked or expired. Please log in again.', 401);
      }
      req.sessionId = String(session._id);
    }

    const user = await User.findById(decoded.id);

    if (!user) {
      return sendError(res, 'User belonging to this token no longer exists.', 401);
    }

    if (!user.isActive) {
      return sendError(res, 'Account is deactivated. Please contact an administrator.', 403);
    }

    if (user.passwordChangedAt && decoded.iat) {
      const changedAtMs = user.passwordChangedAt.getTime();
      if (decoded.iat * 1000 < changedAtMs - 1000) {
        return sendError(res, 'Session invalidated due to password change. Please log in again.', 401);
      }
    }

    req.user = user;
    next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return sendError(res, 'Session expired. Please log in again.', 401);
    }
    if (error.name === 'JsonWebTokenError') {
      return sendError(res, 'Invalid authentication token.', 401);
    }
    return sendError(res, 'Authentication failed.', 401);
  }
};

/**
 * Role Authorization Middleware
 * Restricts route access to specified roles (e.g. 'admin')
 * @param  {...string} roles - Permitted user roles ('admin', 'staff')
 */
const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return sendError(res, 'User context not found. Ensure protect middleware is applied first.', 401);
    }

    if (!roles.includes(req.user.role)) {
      logSecurityEvent({
        actor: req.user,
        action: 'AUTHORIZATION_FAILED',
        moduleName: 'auth',
        description: `Role '${req.user.role}' denied access to ${req.method} ${req.originalUrl}`,
        metadata: { requiredRoles: roles, method: req.method, path: req.originalUrl },
      });
      return sendError(
        res,
        `Forbidden: User role '${req.user.role}' is not authorized to access this resource.`,
        403
      );
    }

    next();
  };
};

module.exports = {
  protect,
  authorize,
};
