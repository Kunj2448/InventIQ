const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { sendError } = require('../utils/apiResponse');

/**
 * Protect Routes - Verifies JWT Token from Authorization header
 */
const protect = async (req, res, next) => {
  let token;

  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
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

    // Verify Token
    const decoded = jwt.verify(token, secret.trim());

    // Fetch user from database
    const user = await User.findById(decoded.id);

    if (!user) {
      return sendError(res, 'User belonging to this token no longer exists.', 401);
    }

    if (!user.isActive) {
      return sendError(res, 'Account is deactivated. Please contact an administrator.', 403);
    }

    // Attach user to request object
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
      return sendError(
        res,
        `Access denied. Role '${req.user.role}' is not authorized to perform this action.`,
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
