const jwt = require('jsonwebtoken');

/**
 * Generate signed HS256 JWT token for user authentication.
 * Requires JWT_SECRET to be configured in the environment.
 * @param {string} userId - Mongoose User Object ID
 * @param {string} role - User role (admin | staff)
 * @param {string|Object} [optionsOrExpiresIn] - Optional lifetime string or { expiresIn, sessionId }
 * @returns {string} Signed JWT Token
 */
const generateToken = (userId, role, optionsOrExpiresIn) => {
  const secret = process.env.JWT_SECRET;
  if (!secret || !secret.trim()) {
    throw new Error('JWT_SECRET is not configured.');
  }

  let expiresIn = process.env.JWT_EXPIRES_IN || '15m';
  let sessionId;

  if (typeof optionsOrExpiresIn === 'string') {
    expiresIn = optionsOrExpiresIn;
  } else if (optionsOrExpiresIn && typeof optionsOrExpiresIn === 'object') {
    if (optionsOrExpiresIn.expiresIn) expiresIn = optionsOrExpiresIn.expiresIn;
    if (optionsOrExpiresIn.sessionId) sessionId = optionsOrExpiresIn.sessionId;
  }

  const payload = sessionId ? { id: userId, role, sid: String(sessionId) } : { id: userId, role };

  return jwt.sign(payload, secret.trim(), {
    algorithm: 'HS256',
    expiresIn,
  });
};

module.exports = generateToken;
