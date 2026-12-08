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
} = require('../controllers/authController');
const {
  protect,
  authorize,
  requireAuthentication,
  requireActiveAccount,
} = require('../middleware/authMiddleware');
const { validateBody } = require('../middleware/validateMiddleware');
const { loginSchema, registerSchema } = require('../validators/authValidators');

const router = express.Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test',
  message: {
    success: false,
    message: 'Too many authentication attempts. Please try again later.',
    data: null,
  },
});

router.get('/csrf', getCsrfToken);
router.post('/register', protect, authorize('admin'), validateBody(registerSchema), register);
router.post('/login', authLimiter, validateBody(loginSchema), login);
router.post('/refresh', authLimiter, refresh);
router.post('/logout', logout);
router.post('/logout-all', requireAuthentication, requireActiveAccount, logoutAll);
router.get('/me', requireAuthentication, requireActiveAccount, getMe);

module.exports = router;
