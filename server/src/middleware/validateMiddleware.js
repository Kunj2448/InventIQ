const { sendError } = require('../utils/apiResponse');

/**
 * Validate req.body against a Zod schema, stripping unknown fields to prevent mass assignment.
 */
function validateBody(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      const errors = result.error.issues.map((issue) => {
        const path = issue.path.length > 0 ? `${issue.path.join('.')}: ` : '';
        return `${path}${issue.message}`;
      });
      return sendError(res, errors[0] || 'Validation Error', 400, errors, 'VALIDATION_ERROR');
    }
    req.body = result.data;
    return next();
  };
}

function validateQuery(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.query);
    if (!result.success) {
      const errors = result.error.issues.map((issue) => {
        const path = issue.path.length > 0 ? `${issue.path.join('.')}: ` : '';
        return `${path}${issue.message}`;
      });
      return sendError(res, errors[0] || 'Invalid query parameters', 400, errors, 'VALIDATION_ERROR');
    }
    req.validatedQuery = result.data;
    return next();
  };
}

/**
 * Validate route :id parameter is a 24-char MongoDB ObjectId.
 */
function validateObjectIdParam(paramName = 'id') {
  return (req, res, next) => {
    const value = req.params?.[paramName];
    if (!value || !String(value).match(/^[0-9a-fA-F]{24}$/)) {
      return sendError(res, `Invalid ${paramName} format`, 400, null, 'INVALID_OBJECT_ID');
    }
    return next();
  };
}

module.exports = {
  validateBody,
  validateQuery,
  validateObjectIdParam,
};
