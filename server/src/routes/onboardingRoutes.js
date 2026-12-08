const express = require('express');
const rateLimit = require('express-rate-limit');
const { createCompanyOnboarding } = require('../controllers/onboardingController');
const {
  requireAuthentication,
  requireActiveAccount,
  requireVerifiedEmail,
  requireAccessState,
} = require('../middleware/authMiddleware');
const { validateBody } = require('../middleware/validateMiddleware');
const { companyOnboardingSchema } = require('../validators/onboardingValidators');
const { ACCESS_STATES } = require('../utils/accessStates');

const router = express.Router();

const onboardingLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test',
  message: {
    success: false,
    code: 'ONBOARDING_RATE_LIMITED',
    message: 'Too many onboarding attempts. Please try again later.',
    data: null,
  },
});

router.post(
  '/company',
  onboardingLimiter,
  requireAuthentication,
  requireActiveAccount,
  requireVerifiedEmail,
  requireAccessState(ACCESS_STATES.COMPANY_ONBOARDING_REQUIRED, ACCESS_STATES.COMPANY_ADMIN_READY),
  validateBody(companyOnboardingSchema),
  createCompanyOnboarding
);

module.exports = router;
