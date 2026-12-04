const jwt = require('jsonwebtoken');

/**
 * Generate JWT token for user authentication.
 * Requires JWT_SECRET to be configured in the environment.
 * @param {string} userId - Mongoose User Object ID
 * @param {string} role - User role (admin | staff)
 * @param {string} [expiresIn] - Optional token lifetime override (e.g., '30m', '7d')
 * @returns {string} Signed JWT Token
 */
const generateToken = (userId, role, expiresIn) => {
  const secret = process.env.JWT_SECRET;
  if (!secret || !secret.trim()) {
    throw new Error('JWT_SECRET is not configured.');
  }

  return jwt.sign(
    { id: userId, role },
    secret.trim(),
    {
      expiresIn: expiresIn || process.env.JWT_EXPIRES_IN || '7d',
    }
  );
};

module.exports = generateToken;
