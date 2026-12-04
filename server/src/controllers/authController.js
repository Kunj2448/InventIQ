const User = require('../models/User');
const generateToken = require('../utils/generateToken');
const { sendSuccess, sendError } = require('../utils/apiResponse');
const { getSecurityPolicies } = require('../utils/securityPolicy');

const LOCKOUT_DURATION_MS = 15 * 60 * 1000;

/**
 * @desc    Register a new user account (Admin only)
 * @route   POST /api/auth/register
 * @access  Protected (Admin only)
 */
const register = async (req, res, next) => {
  try {
    const { fullName, email, password, phone, role } = req.body;
    const normalizedEmail = email.trim().toLowerCase();

    const policies = await getSecurityPolicies();
    if (password.length < policies.minPasswordLength) {
      return sendError(
        res,
        `Password must be at least ${policies.minPasswordLength} characters long`,
        400
      );
    }

    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) {
      return sendError(res, 'An account with this email address already exists', 409);
    }

    const assignedRole = role === 'admin' ? 'admin' : 'staff';

    const user = await User.create({
      fullName,
      email: normalizedEmail,
      password,
      phone,
      role: assignedRole,
      createdBy: req.user._id,
    });

    const token = generateToken(user._id, user.role, `${policies.sessionTimeoutMinutes}m`);

    return sendSuccess(
      res,
      `User account registered successfully as ${user.role}`,
      {
        user: {
          _id: user._id,
          fullName: user.fullName,
          email: user.email,
          phone: user.phone,
          role: user.role,
          isActive: user.isActive,
          createdAt: user.createdAt,
        },
        token,
      },
      201
    );
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Authenticate User & Obtain JWT Token
 * @route   POST /api/auth/login
 * @access  Public (Rate-limited)
 */
const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const normalizedEmail = email.trim().toLowerCase();
    const policies = await getSecurityPolicies();

    const user = await User.findOne({ email: normalizedEmail }).select(
      '+password +failedLoginAttempts +lockUntil'
    );

    if (!user) {
      return sendError(res, 'Invalid email or password.', 401);
    }

    if (!user.isActive) {
      return sendError(res, 'Account deactivated. Please contact your system administrator.', 403);
    }

    if (user.lockUntil && user.lockUntil > new Date()) {
      return sendError(
        res,
        'Account temporarily locked due to multiple failed login attempts. Please try again later.',
        423
      );
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      const nextAttempts = (user.failedLoginAttempts || 0) + 1;
      user.failedLoginAttempts = nextAttempts;

      if (nextAttempts >= policies.maxLoginAttempts) {
        user.lockUntil = new Date(Date.now() + LOCKOUT_DURATION_MS);
        user.failedLoginAttempts = 0;
      }

      await user.save({ validateBeforeSave: false });
      return sendError(res, 'Invalid email or password.', 401);
    }

    user.failedLoginAttempts = 0;
    user.lockUntil = null;
    user.lastLogin = new Date();
    await user.save({ validateBeforeSave: false });

    const token = generateToken(user._id, user.role, `${policies.sessionTimeoutMinutes}m`);

    return sendSuccess(res, 'Login successful', {
      user: {
        _id: user._id,
        fullName: user.fullName,
        email: user.email,
        phone: user.phone,
        role: user.role,
        profileImage: user.profileImage,
        isActive: user.isActive,
        lastLogin: user.lastLogin,
      },
      token,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Logout User & Invalidate Client Token Context
 * @route   POST /api/auth/logout
 * @access  Public / Protected
 */
const logout = async (req, res) => {
  return sendSuccess(res, 'Logged out successfully');
};

/**
 * @desc    Get Current Authenticated User Profile
 * @route   GET /api/auth/me
 * @access  Protected
 */
const getMe = async (req, res) => {
  return sendSuccess(res, 'Current authenticated user profile fetched successfully', {
    user: req.user,
  });
};

module.exports = {
  register,
  login,
  logout,
  getMe,
};
