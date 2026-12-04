/**
 * Standardized API Response Utilities
 */

/**
 * Send a success HTTP response
 * Preserves { success, message, data } and optionally includes top-level pagination.
 */
const sendSuccess = (
  res,
  message = 'Success',
  data = null,
  statusCode = 200,
  pagination = undefined
) => {
  const response = {
    success: true,
    message,
  };
  if (data !== null && data !== undefined) {
    response.data = data;
  }
  if (pagination !== undefined) {
    response.pagination = pagination;
  } else if (data && typeof data === 'object' && !Array.isArray(data) && data.pagination) {
    response.pagination = data.pagination;
  }
  return res.status(statusCode).json(response);
};

/**
 * Send an error HTTP response
 */
const sendError = (
  res,
  message = 'Internal Server Error',
  statusCode = 500,
  errors = null,
  errorCode = undefined
) => {
  const response = {
    success: false,
    message,
  };
  if (errorCode) {
    response.errorCode = errorCode;
  }
  if (errors) {
    response.errors = errors;
  }
  return res.status(statusCode).json(response);
};

module.exports = {
  sendSuccess,
  sendError,
};
