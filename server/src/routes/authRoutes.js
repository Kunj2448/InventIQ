const express = require('express');
const rateLimit = require('express-rate-limit');
const {
  register,
  login,
  refresh,
  logout,
  logoutAll,
  getCsrfToken,
  getMe,
  forgotPassword,
  resetPassword,
} = require('../controllers/authController');
const {
  setupMfa,
  confirmMfaSetup,
  verifyMfa,
  verifyRecoveryCode,
  regenerateRecoveryCodes,
  changeOwnerPassword,
} = require('../controllers/mfaController');
const {
  getRegistrationStatus,
  registerCompanyAdmin,
  registerStaff,
  verifyEmail,
  resendVerificationEmail,
} = require('../controllers/onboardingController');
const {
  protect,
  authorize,
  requireAuthentication,
  requireActiveAccount,
  requireSuperAdmin,
} = require('../middleware/authMiddleware');
const { validateBody } = require('../middleware/validateMiddleware');
const { loginSchema, registerSchema } = require('../validators/authValidators');
const { forgotPasswordSchema, resetPasswordWithTokenSchema } = require('../validators/authValidators');
const {
  companyAdminRegisterSchema,
  staffRegisterSchema,
  emailVerifySchema,
  emailResendSchema,
} = require('../validators/onboardingValidators');

const router = express.Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === 'production' ? 20 : 100,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test',
  message: {
    success: false,
    message: 'Too many authentication attempts. Please try again later.',
    data: null,
  },
});

const mfaLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test' && process.env.INVENTIQ_TEST_MFA_RATELIMIT !== 'true',
  message: {
    success: false,
    code: 'MFA_RATE_LIMITED',
    message: 'Too many MFA verification attempts. Please try again later.',
    data: null,
  },
});

const registrationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test' && process.env.INVENTIQ_TEST_REG_RATELIMIT !== 'true',
  message: {
    success: false,
    code: 'REGISTRATION_RATE_LIMITED',
    message: 'Too many registration attempts. Please try again later.',
    data: null,
  },
});

router.get('/csrf', getCsrfToken);
router.get('/registration-status', getRegistrationStatus);
router.post('/register', protect, authorize('admin'), validateBody(registerSchema), register);
router.post(
  '/register/company-admin',
  registrationLimiter,
  validateBody(companyAdminRegisterSchema),
  registerCompanyAdmin
);
router.post(
  '/register/staff',
  registrationLimiter,
  validateBody(staffRegisterSchema),
  registerStaff
);
router.post('/email/verify', authLimiter, validateBody(emailVerifySchema), verifyEmail);
router.post(
  '/email/resend',
  registrationLimiter,
  async (req, res, next) => {
    // Attach optional authenticated user context if cookie/bearer exists, without failing for public resend
    const hasCreds =
      (req.headers.cookie && req.headers.cookie.includes('inventiq_access=')) ||
      (req.headers.authorization && req.headers.authorization.startsWith('Bearer '));
    if (!hasCreds) return next();
    return requireAuthentication(req, res, (err) => {
      if (err) return next();
      return next();
    });
  },
  validateBody(emailResendSchema),
  resendVerificationEmail
);
router.post('/login', authLimiter, validateBody(loginSchema), login);
router.post('/forgot-password', authLimiter, validateBody(forgotPasswordSchema), forgotPassword);
router.post('/reset-password', authLimiter, validateBody(resetPasswordWithTokenSchema), resetPassword);
router.post('/refresh', authLimiter, refresh);
router.post('/logout', logout);
router.post('/logout-all', requireAuthentication, requireActiveAccount, logoutAll);
router.get('/me', requireAuthentication, requireActiveAccount, getMe);

// Super Admin MFA & Recovery Routes
router.post('/mfa/setup', mfaLimiter, requireAuthentication, requireActiveAccount, setupMfa);
router.post('/mfa/setup/confirm', mfaLimiter, requireAuthentication, requireActiveAccount, confirmMfaSetup);
router.post('/mfa/verify', mfaLimiter, requireAuthentication, requireActiveAccount, verifyMfa);
router.post('/mfa/recovery', mfaLimiter, requireAuthentication, requireActiveAccount, verifyRecoveryCode);
router.post('/mfa/recovery/regenerate', mfaLimiter, requireAuthentication, requireActiveAccount, requireSuperAdmin, regenerateRecoveryCodes);
router.post('/mfa/change-password', mfaLimiter, requireAuthentication, requireActiveAccount, requireSuperAdmin, changeOwnerPassword);

module.exports = router;
