/**
 * Standardized API Response Utilities
 */

/**
 * Send a success HTTP response
 * @param {Object} res - Express response object
 * @param {string} message - Response message
 * @param {Object|Array|null} data - Payload data
 * @param {number} statusCode - HTTP status code (Default 200)
 */
const sendSuccess = (res, message = 'Success', data = null, statusCode = 200) => {
  const response = {
    success: true,
    message,
  };
  if (data !== null && data !== undefined) {
    response.data = data;
  }
  return res.status(statusCode).json(response);
};

/**
 * Send an error HTTP response
 * @param {Object} res - Express response object
 * @param {string} message - Error message
 * @param {number} statusCode - HTTP status code (Default 500)
 * @param {Array|null} errors - Array of validation or field errors
 */
const sendError = (res, message = 'Internal Server Error', statusCode = 500, errors = null) => {
  const response = {
    success: false,
    message,
  };
  if (errors) {
    response.errors = errors;
  }
  return res.status(statusCode).json(response);
};

module.exports = {
  sendSuccess,
  sendError,
};
