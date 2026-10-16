const { sendError } = require('../utils/apiResponse');

/**
 * Global Centralized Express Error Handling Middleware
 */
const errorMiddleware = (err, req, res, next) => {
  err.statusCode = err.statusCode || 500;
  err.message = err.message || 'Internal Server Error';

  // Log error stack trace in development
  if (process.env.NODE_ENV === 'development') {
    console.error(`[Express Error] ${req.method} ${req.originalUrl}:`, err);
  }

  // Handle Mongoose CastError (Invalid ObjectId)
  if (err.name === 'CastError') {
    return sendError(res, `Resource not found. Invalid ${err.path}`, 400);
  }

  // Handle Mongoose Duplicate Key Error
  if (err.code === 11000) {
    const field = Object.keys(err.keyValue).join(', ');
    return sendError(res, `Duplicate field value entered for: ${field}`, 400);
  }

  // Handle Mongoose ValidationError
  if (err.name === 'ValidationError') {
    const errors = Object.values(err.errors).map((e) => e.message);
    return sendError(res, 'Validation Error', 400, errors);
  }

  // Send generic structured error response
  return sendError(res, err.message, err.statusCode);
};

module.exports = errorMiddleware;
