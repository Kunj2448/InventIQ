const crypto = require('crypto');
const { ACCESS_COOKIE, REFRESH_COOKIE, CSRF_COOKIE, parseCookies } = require('../utils/cookies');
const { sendError } = require('../utils/apiResponse');

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function timingSafeMatch(a, b) {
  if (!a || !b || typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * CSRF & Origin verification middleware for state-changing requests.
 * Enforces Origin/Referer allowlist + double-submit X-CSRF-Token when cookie auth is used.
 */
function createCsrfMiddleware(allowedOrigins = []) {
  return (req, res, next) => {
    if (SAFE_METHODS.has(req.method)) {
      return next();
    }

    const cookies = parseCookies(req);
    req.cookies = cookies;

    const hasAuthCookie = Boolean(cookies[ACCESS_COOKIE] || cookies[REFRESH_COOKIE]);
    const hasBearerHeader = Boolean(
      req.headers.authorization && req.headers.authorization.startsWith('Bearer ')
    );

    // Always validate Origin / Referer if present on browser requests
    const origin = req.headers.origin;
    if (origin) {
      if (!allowedOrigins.includes(origin)) {
        return sendError(res, 'Untrusted request origin.', 403);
      }
    } else if (req.headers.referer && hasAuthCookie) {
      try {
        const refOrigin = new URL(req.headers.referer).origin;
        if (!allowedOrigins.includes(refOrigin)) {
          return sendError(res, 'Untrusted request referer.', 403);
        }
      } catch {
        return sendError(res, 'Invalid request referer.', 403);
      }
    }

    // Login issues a fresh session + CSRF token; Origin check above protects login CSRF
    if (req.path === '/auth/login' || req.originalUrl === '/api/auth/login') {
      return next();
    }

    // Require double-submit CSRF token whenever session cookies are present (or no Bearer token)
    if (hasAuthCookie || (!hasBearerHeader && cookies[CSRF_COOKIE])) {
      const cookieToken = cookies[CSRF_COOKIE];
      const headerToken = req.headers['x-csrf-token'];
      if (!timingSafeMatch(cookieToken, headerToken)) {
        return sendError(res, 'CSRF validation failed. Please refresh and try again.', 403);
      }
    }

    return next();
  };
}

module.exports = {
  createCsrfMiddleware,
};
