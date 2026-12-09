const express = require('express');
const rateLimit = require('express-rate-limit');
const {
  getConnectionId,
  generateConnectionId,
  rotateConnectionId,
  revokeConnectionId,
  lookupConnectionId,
} = require('../controllers/connectionInviteController');
const {
  requireAuthentication,
  requireActiveAccount,
  requireVerifiedEmail,
  requireTenantContext,
  requireCompanyAdmin,
  requireAccessState,
} = require('../middleware/authMiddleware');
const { validateBody } = require('../middleware/validateMiddleware');
const {
  generateOrRotateConnectionIdSchema,
  lookupConnectionIdSchema,
} = require('../validators/connectionInviteValidators');
const { ACCESS_STATES } = require('../utils/accessStates');

const connectionLookupLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: () =>
    process.env.NODE_ENV === 'production' || process.env.INVENTIQ_TEST_LOOKUP_RATELIMIT === 'true'
      ? 10
      : 100,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test' && process.env.INVENTIQ_TEST_LOOKUP_RATELIMIT !== 'true',
  message: {
    success: false,
    code: 'CONNECTION_LOOKUP_RATE_LIMITED',
    message: 'Too many Company Connection ID lookup attempts. Please try again later.',
    data: null,
  },
});

const companyConnectionRouter = express.Router();
companyConnectionRouter.use(requireTenantContext, requireCompanyAdmin);
companyConnectionRouter.get('/', getConnectionId);
companyConnectionRouter.post(
  '/generate',
  validateBody(generateOrRotateConnectionIdSchema),
  generateConnectionId
);
companyConnectionRouter.post(
  '/rotate',
  validateBody(generateOrRotateConnectionIdSchema),
  rotateConnectionId
);
companyConnectionRouter.post('/revoke', revokeConnectionId);

const staffConnectionLookupRouter = express.Router();
staffConnectionLookupRouter.post(
  '/lookup',
  connectionLookupLimiter,
  requireAuthentication,
  requireActiveAccount,
  requireVerifiedEmail,
  requireAccessState(ACCESS_STATES.COMPANY_CONNECTION_REQUIRED),
  validateBody(lookupConnectionIdSchema),
  lookupConnectionId
);

module.exports = {
  companyConnectionRouter,
  staffConnectionLookupRouter,
};
