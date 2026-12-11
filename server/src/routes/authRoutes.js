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
  recoverPassword,
  getRecoveryCodesStatusController,
  acknowledgeRecoveryCodesController,
  regenerateRecoveryCodesController,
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
} = require('../controllers/onboardingController');
const {
  protect,
  authorize,
  requireAuthentication,
  requireActiveAccount,
  requireSuperAdmin,
} = require('../middleware/authMiddleware');
const { validateBody } = require('../middleware/validateMiddleware');
const {
  loginSchema,
  registerSchema,
  recoverPasswordWithCodeSchema,
  regenerateRecoveryCodesSchema,
} = require('../validators/authValidators');
const {
  companyAdminRegisterSchema,
  staffRegisterSchema,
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
router.post('/login', authLimiter, validateBody(loginSchema), login);
router.post('/recover-password', authLimiter, validateBody(recoverPasswordWithCodeSchema), recoverPassword);
router.post('/refresh', authLimiter, refresh);
router.post('/logout', logout);
router.post('/logout-all', requireAuthentication, requireActiveAccount, logoutAll);
router.get('/me', requireAuthentication, requireActiveAccount, getMe);
router.get('/recovery-codes/status', requireAuthentication, requireActiveAccount, getRecoveryCodesStatusController);
router.post('/recovery-codes/acknowledge', requireAuthentication, requireActiveAccount, acknowledgeRecoveryCodesController);
router.post(
  '/recovery-codes/regenerate',
  authLimiter,
  requireAuthentication,
  requireActiveAccount,
  validateBody(regenerateRecoveryCodesSchema),
  regenerateRecoveryCodesController
);

// Super Admin MFA & Recovery Routes
router.post('/mfa/setup', mfaLimiter, requireAuthentication, requireActiveAccount, setupMfa);
router.post('/mfa/setup/confirm', mfaLimiter, requireAuthentication, requireActiveAccount, confirmMfaSetup);
router.post('/mfa/verify', mfaLimiter, requireAuthentication, requireActiveAccount, verifyMfa);
router.post('/mfa/recovery', mfaLimiter, requireAuthentication, requireActiveAccount, verifyRecoveryCode);
router.post('/mfa/recovery/regenerate', mfaLimiter, requireAuthentication, requireActiveAccount, requireSuperAdmin, regenerateRecoveryCodes);
router.post('/mfa/change-password', mfaLimiter, requireAuthentication, requireActiveAccount, requireSuperAdmin, changeOwnerPassword);

module.exports = router;
