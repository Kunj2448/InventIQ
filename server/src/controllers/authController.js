const User = require('../models/User');
const generateToken = require('../utils/generateToken');
const { sendSuccess, sendError } = require('../utils/apiResponse');

/**
 * @desc    Register a new user account (Staff / Admin)
 * @route   POST /api/auth/register
 * @access  Public (for initial setup) / Protected (Admin creates Staff)
 */
const register = async (req, res, next) => {
  try {
    const { fullName, email, password, phone, role } = req.body;

    // Validate Input
    if (!fullName || !email || !password || !phone) {
      return sendError(res, 'Please provide fullName, email, password, and phone number', 400);
    }

    // Check if user already exists
    const existingUser = await User.findOne({ email: email.toLowerCase() });
    if (existingUser) {
      return sendError(res, 'An account with this email address already exists', 400);
    }

    // Determine Role: First registered user becomes Admin automatically if no users exist
    const userCount = await User.countDocuments();
    let assignedRole = role ? role.toLowerCase() : 'staff';
    
    if (userCount === 0) {
      assignedRole = 'admin';
    } else if (req.user && req.user.role !== 'admin') {
      return sendError(res, 'Only Admin users can register new Staff accounts', 403);
    }

    // Create User
    const user = await User.create({
      fullName,
      email: email.toLowerCase(),
      password,
      phone,
      role: assignedRole,
      createdBy: req.user ? req.user._id : null,
    });

    // Generate Token
    const token = generateToken(user._id, user.role);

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
 * @access  Public
 */
const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    // Validate Input
    if (!email || !password) {
      return sendError(res, 'Please provide both email address and password', 400);
    }

    // Find User and explicitly select password field for comparison
    const user = await User.findOne({ email: email.toLowerCase() }).select('+password');

    if (!user) {
      return sendError(res, 'Invalid credentials. User does not exist.', 401);
    }

    if (!user.isActive) {
      return sendError(res, 'Account deactivated. Please contact your system administrator.', 403);
    }

    // Check Password Match
    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return sendError(res, 'Invalid credentials. Incorrect password.', 401);
    }

    // Update last login timestamp
    user.lastLogin = new Date();
    await user.save({ validateBeforeSave: false });

    // Generate Token
    const token = generateToken(user._id, user.role);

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
