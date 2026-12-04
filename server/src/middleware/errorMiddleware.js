const { sendError } = require('../utils/apiResponse');

/**
 * Global Centralized Express Error Handling Middleware.
 * Never leaks stack traces, database details, or internal paths in production.
 */
const errorMiddleware = (err, req, res, next) => {
  const isProd = process.env.NODE_ENV === 'production';

  // Log redacted error details server-side (skip noisy logs during automated tests)
  if (process.env.NODE_ENV !== 'test') {
    const safeLog = {
      timestamp: new Date().toISOString(),
      method: req.method,
      path: req.originalUrl,
      name: err.name,
      statusCode: err.statusCode || 500,
      message: err.message,
    };
    if (!isProd && err.stack) {
      safeLog.stack = err.stack;
    }
    console.error('[Express Error]', JSON.stringify(safeLog));
  }

  // Malformed JSON body
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return sendError(res, 'Invalid JSON request payload.', 400);
  }

  // CORS Origin Rejection
  if (err.message && err.message.startsWith('CORS policy:')) {
    return sendError(res, err.message, 403);
  }

  // Mongoose CastError (Invalid ObjectId)
  if (err.name === 'CastError') {
    return sendError(res, `Invalid identifier format for ${err.path || 'resource'}.`, 400);
  }

  // Mongoose Duplicate Key Error
  if (err.code === 11000) {
    const field = err.keyValue ? Object.keys(err.keyValue).join(', ') : 'unique field';
    return sendError(res, `Duplicate value entered for: ${field}.`, 409);
  }

  // Mongoose ValidationError
  if (err.name === 'ValidationError' && err.errors) {
    const errors = Object.values(err.errors).map((e) => e.message);
    return sendError(res, 'Validation Error', 400, errors);
  }

  // JWT Errors
  if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
    return sendError(res, 'Invalid or expired authentication token.', 401);
  }

  const statusCode = err.statusCode || 500;
  const message =
    statusCode >= 500 && isProd
      ? 'Internal Server Error'
      : err.message || 'Internal Server Error';

  return sendError(res, message, statusCode);
};

module.exports = errorMiddleware;
