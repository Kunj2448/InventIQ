const express = require('express');
const { register, login, logout, getMe } = require('../controllers/authController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

/**
 * @route   POST /api/auth/register
 * @desc    Register a user (First user automatically becomes Admin, subsequent accounts registered by Admin)
 */
router.post('/register', register);

/**
 * @route   POST /api/auth/login
 * @desc    Authenticate User and obtain JWT Token
 */
router.post('/login', login);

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
