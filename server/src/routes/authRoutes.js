const express = require('express');
const rateLimit = require('express-rate-limit');
const { register, login, logout, getMe } = require('../controllers/authController');
const { protect, authorize } = require('../middleware/authMiddleware');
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

/**
 * @route   POST /api/auth/register
 * @desc    Register a new user account (Admin only)
 * @access  Protected (Admin)
 */
router.post('/register', protect, authorize('admin'), validateBody(registerSchema), register);

/**
 * @route   POST /api/auth/login
 * @desc    Authenticate User and obtain JWT Token
 * @access  Public (Rate-limited)
 */
router.post('/login', authLimiter, validateBody(loginSchema), login);

/**
 * @route   POST /api/auth/logout
 * @desc    Logout User
 */
router.post('/logout', logout);

/**
 * @route   GET /api/auth/me
 * @desc    Get current authenticated user profile
 * @access  Protected
 */
router.get('/me', protect, getMe);

module.exports = router;
