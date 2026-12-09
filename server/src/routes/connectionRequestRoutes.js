const express = require('express');
const rateLimit = require('express-rate-limit');
const {
  submitRequest,
  listMyRequests,
  getMyRequest,
  cancelMyRequest,
  listCompanyRequests,
  getCompanyRequest,
  approveCompanyRequest,
  rejectCompanyRequest,
} = require('../controllers/connectionRequestController');
const {
  requireAuthentication,
  requireActiveAccount,
  requireVerifiedEmail,
  requireTenantContext,
  requireCompanyAdmin,
  requireAccessState,
} = require('../middleware/authMiddleware');
const { validateBody, validateQuery, validateObjectIdParam } = require('../middleware/validateMiddleware');
const {
  submitConnectionRequestSchema,
  rejectConnectionRequestSchema,
  approveConnectionRequestSchema,
  listCompanyRequestsQuerySchema,
} = require('../validators/connectionRequestValidators');
const { ACCESS_STATES } = require('../utils/accessStates');

const requestSubmitLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: () => (process.env.NODE_ENV === 'production' || process.env.INVENTIQ_TEST_REQ_RATELIMIT === 'true' ? 15 : 100),
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test' && process.env.INVENTIQ_TEST_REQ_RATELIMIT !== 'true',
  message: {
    success: false,
    code: 'CONNECTION_REQUEST_RATE_LIMITED',
    message: 'Too many connection requests. Please try again later.',
    data: null,
  },
});

const staffRequestRouter = express.Router();
staffRequestRouter.use(requireAuthentication, requireActiveAccount, requireVerifiedEmail);

staffRequestRouter.post(
  '/requests',
  requestSubmitLimiter,
  requireAccessState(
    ACCESS_STATES.COMPANY_CONNECTION_REQUIRED,
    ACCESS_STATES.CONNECTION_PENDING
  ),
  validateBody(submitConnectionRequestSchema),
  submitRequest
);
staffRequestRouter.get(
  '/requests',
  requireAccessState(
    ACCESS_STATES.COMPANY_CONNECTION_REQUIRED,
    ACCESS_STATES.CONNECTION_PENDING,
    ACCESS_STATES.STAFF_READY
  ),
  listMyRequests
);
staffRequestRouter.get(
  '/requests/:requestId',
  validateObjectIdParam('requestId'),
  requireAccessState(
    ACCESS_STATES.COMPANY_CONNECTION_REQUIRED,
    ACCESS_STATES.CONNECTION_PENDING,
    ACCESS_STATES.STAFF_READY
  ),
  getMyRequest
);
staffRequestRouter.post(
  '/requests/:requestId/cancel',
  validateObjectIdParam('requestId'),
  requireAccessState(
    ACCESS_STATES.COMPANY_CONNECTION_REQUIRED,
    ACCESS_STATES.CONNECTION_PENDING
  ),
  cancelMyRequest
);

const companyRequestRouter = express.Router();
companyRequestRouter.use(requireTenantContext, requireCompanyAdmin);
companyRequestRouter.get('/', validateQuery(listCompanyRequestsQuerySchema), listCompanyRequests);
companyRequestRouter.get('/:requestId', validateObjectIdParam('requestId'), getCompanyRequest);
companyRequestRouter.post(
  '/:requestId/approve',
  validateObjectIdParam('requestId'),
  validateBody(approveConnectionRequestSchema),
  approveCompanyRequest
);
companyRequestRouter.post(
  '/:requestId/reject',
  validateObjectIdParam('requestId'),
  validateBody(rejectConnectionRequestSchema),
  rejectCompanyRequest
);

module.exports = {
  staffRequestRouter,
  companyRequestRouter,
};
