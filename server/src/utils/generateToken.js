const jwt = require('jsonwebtoken');

const JWT_ISSUER = 'inventiq';
const JWT_AUDIENCE = 'inventiq-api';

/**
 * Generate signed HS256 JWT access token with explicit issuer, audience, and token type.
 * Never embeds confidential company data, passwords, or secrets.
 */
const generateToken = (userId, role, optionsOrExpiresIn) => {
  const secret = process.env.JWT_SECRET;
  if (!secret || !secret.trim()) {
    throw new Error('JWT_SECRET is not configured.');
  }

  let expiresIn = process.env.JWT_EXPIRES_IN || '15m';
  let sessionId;
  let authVersion = 1;

  if (typeof optionsOrExpiresIn === 'string') {
    expiresIn = optionsOrExpiresIn;
  } else if (optionsOrExpiresIn && typeof optionsOrExpiresIn === 'object') {
    if (optionsOrExpiresIn.expiresIn) expiresIn = optionsOrExpiresIn.expiresIn;
    if (optionsOrExpiresIn.sessionId) sessionId = optionsOrExpiresIn.sessionId;
    if (typeof optionsOrExpiresIn.authVersion === 'number') authVersion = optionsOrExpiresIn.authVersion;
  }

  const payload = {
    id: String(userId),
    type: 'access',
    av: authVersion,
    ...(role ? { role } : {}),
    ...(sessionId ? { sid: String(sessionId) } : {}),
  };

  return jwt.sign(payload, secret.trim(), {
    algorithm: 'HS256',
    expiresIn,
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
  });
};

module.exports = generateToken;
module.exports.JWT_ISSUER = JWT_ISSUER;
module.exports.JWT_AUDIENCE = JWT_AUDIENCE;
