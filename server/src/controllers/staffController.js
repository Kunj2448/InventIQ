const User = require('../models/User');
const Sale = require('../models/Sale');
const { sendSuccess, sendError } = require('../utils/apiResponse');
const { getSecurityPolicies } = require('../utils/securityPolicy');
const { escapeRegex, parsePagination } = require('../middleware/securityMiddleware');

/**
 * @desc    Create a new Staff / Employee account
 * @route   POST /api/staff
 * @access  Protected (Admin only)
 */
const createStaff = async (req, res, next) => {
  try {
    const { fullName, email, password, phone, role, employeeId, isActive } = req.body;

    if (!fullName || !email || !password || !phone) {
      return sendError(res, 'Please provide fullName, email, password, and phone', 400);
    }

    const policies = await getSecurityPolicies();
    if (password.length < policies.minPasswordLength) {
      return sendError(
        res,
        `Password must be at least ${policies.minPasswordLength} characters long`,
        400
      );
    }

    const trimmedEmail = email.trim().toLowerCase();

    const existingUser = await User.findOne({ email: trimmedEmail });
    if (existingUser) {
      return sendError(res, `User with email '${trimmedEmail}' already exists`, 400);
    }

    // Auto-generate employee ID if missing
    let finalEmpId = employeeId ? employeeId.trim().toUpperCase() : '';
    if (!finalEmpId) {
      const count = await User.countDocuments();
      finalEmpId = `EMP-${1000 + count + 1}`;
    }

    const user = await User.create({
      employeeId: finalEmpId,
      fullName: fullName.trim(),
      email: trimmedEmail,
      password,
      phone: phone.trim(),
      role: role || 'staff',
      isActive: isActive !== undefined ? Boolean(isActive) : true,
      createdBy: req.user._id,
    });

    const userObj = user.toJSON();

    return sendSuccess(res, 'Staff account created successfully', { user: userObj }, 201);
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get all staff accounts with searching, filtering, and pagination
 * @route   GET /api/staff
 * @access  Protected (Admin only)
 */
const getStaffList = async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query, 10);

    const { search, role, status, sortBy, sortOrder } = req.query;

    const query = {};

    // Search Filter
    if (search && String(search).trim() !== '') {
      const searchRegex = new RegExp(escapeRegex(search), 'i');
      query.$or = [
        { fullName: searchRegex },
        { email: searchRegex },
        { phone: searchRegex },
        { employeeId: searchRegex },
      ];
    }

    // Role Filter
    if (role && ['admin', 'staff'].includes(role)) {
      query.role = role;
    }

    // Status Filter
    if (status === 'active') {
      query.isActive = true;
    } else if (status === 'inactive') {
      query.isActive = false;
    }

    let sort = { createdAt: -1 };
    if (sortBy) {
      const order = sortOrder === 'asc' ? 1 : -1;
      if (['fullName', 'role', 'email', 'createdAt', 'lastLogin'].includes(sortBy)) {
        sort = { [sortBy]: order };
      }
    }

    const [staffList, total] = await Promise.all([
      User.find(query).sort(sort).skip(skip).limit(limit),
      User.countDocuments(query),
    ]);

    // Aggregate Sales Count per Staff Member
    const staffIds = staffList.map((u) => u._id);
    const salesCounts = await Sale.aggregate([
      { $match: { soldBy: { $in: staffIds }, status: { $ne: 'cancelled' } } },
      { $group: { _id: '$soldBy', count: { $sum: 1 }, totalRevenue: { $sum: '$totalAmount' } } },
    ]);

    const salesMap = {};
    salesCounts.forEach((item) => {
      salesMap[item._id.toString()] = {
        count: item.count,
        revenue: item.totalRevenue,
      };
    });

    const staffWithMetrics = staffList.map((user) => {
      const metrics = salesMap[user._id.toString()] || { count: 0, revenue: 0 };
      return {
        ...user.toJSON(),
        salesCount: metrics.count,
        totalRevenueGenerated: metrics.revenue,
      };
    });

    const totalPages = Math.ceil(total / limit) || 1;

    return sendSuccess(res, 'Staff list fetched successfully', {
      staff: staffWithMetrics,
      pagination: {
        total,
        page,
        pages: totalPages,
        limit,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get single staff profile & activity log
 * @route   GET /api/staff/:id
 * @access  Protected (Admin only)
 */
const getStaffById = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!id.match(/^[0-9a-fA-F]{24}$/)) {
      return sendError(res, 'Invalid user ID format', 400);
    }

    const user = await User.findById(id).populate('createdBy', 'fullName email');
    if (!user) {
      return sendError(res, 'Staff user not found', 404);
    }

    const [recentSales, lifetimeAgg] = await Promise.all([
      Sale.find({ soldBy: id, status: { $ne: 'cancelled' } })
        .select('invoiceNumber saleDate totalAmount paymentMethod paymentStatus status')
        .sort({ saleDate: -1, _id: -1 })
        .limit(10)
        .lean(),
      Sale.aggregate([
        { $match: { soldBy: user._id, status: { $ne: 'cancelled' } } },
        {
          $group: {
            _id: null,
            totalSalesCount: { $sum: 1 },
            totalRevenueGenerated: { $sum: '$totalAmount' },
          },
        },
      ]),
    ]);

    const lifetime = lifetimeAgg[0] || { totalSalesCount: 0, totalRevenueGenerated: 0 };

    return sendSuccess(res, 'Staff details fetched successfully', {
      user: {
        ...user.toJSON(),
        recentSales,
        totalSalesCount: lifetime.totalSalesCount,
        totalRevenueGenerated: lifetime.totalRevenueGenerated,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Update staff profile details
 * @route   PUT /api/staff/:id
 * @access  Protected (Admin only)
 */
const updateStaff = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!id.match(/^[0-9a-fA-F]{24}$/)) {
      return sendError(res, 'Invalid user ID format', 400);
    }

    const user = await User.findById(id);
    if (!user) {
      return sendError(res, 'Staff user not found', 404);
    }

    if (user.role === 'admin' && user.isActive) {
      const activeAdminCount = await User.countDocuments({ role: 'admin', isActive: true });
      if (activeAdminCount <= 1) {
        return sendError(res, 'Cannot deactivate the final active administrator', 400);
      }
    }

    const { fullName, email, phone, role, employeeId, isActive } = req.body;

    const isSelf = id === req.user._id.toString();
    if (isSelf && role && role !== user.role) {
      return sendError(res, 'You cannot change your own administrator role', 400);
    }
    if (isSelf && isActive === false) {
      return sendError(res, 'You cannot deactivate your own admin account', 400);
    }

    const willDemoteOrDeactivateAdmin =
      user.role === 'admin' &&
      user.isActive &&
      ((role && role !== 'admin') || isActive === false);
    if (willDemoteOrDeactivateAdmin) {
      const activeAdminCount = await User.countDocuments({ role: 'admin', isActive: true });
      if (activeAdminCount <= 1) {
        return sendError(res, 'Cannot deactivate or demote the final active administrator', 400);
      }
    }

    if (email && email.trim().toLowerCase() !== user.email) {
      const trimmedEmail = email.trim().toLowerCase();
      const existingEmail = await User.findOne({ email: trimmedEmail, _id: { $ne: id } });
      if (existingEmail) {
        return sendError(res, `User with email '${trimmedEmail}' already exists`, 400);
      }
      user.email = trimmedEmail;
    }

    if (fullName) user.fullName = fullName.trim();
    if (phone) user.phone = phone.trim();
    if (role && ['admin', 'staff'].includes(role)) user.role = role;
    if (employeeId !== undefined) user.employeeId = employeeId.trim().toUpperCase();
    if (isActive !== undefined) user.isActive = Boolean(isActive);

    await user.save();

    return sendSuccess(res, 'Staff profile updated successfully', { user: user.toJSON() });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Reset Staff Password
 * @route   PUT /api/staff/:id/reset-password
 * @access  Protected (Admin only)
 */
const resetStaffPassword = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!id.match(/^[0-9a-fA-F]{24}$/)) {
      return sendError(res, 'Invalid user ID format', 400);
    }

    const { newPassword } = req.body;
    const policies = await getSecurityPolicies();
    if (!newPassword || newPassword.length < policies.minPasswordLength) {
      return sendError(
        res,
        `New password must be at least ${policies.minPasswordLength} characters long`,
        400
      );
    }

    const user = await User.findById(id);
    if (!user) {
      return sendError(res, 'Staff user not found', 404);
    }

    if (user.role === 'admin' && user.isActive) {
      const activeAdminCount = await User.countDocuments({ role: 'admin', isActive: true });
      if (activeAdminCount <= 1) {
        return sendError(res, 'Cannot deactivate the final active administrator', 400);
      }
    }

    user.password = newPassword;
    await user.save();

    console.log(`🔒 SECURITY EVENT: Password for staff user '${user.email}' was reset by Admin '${req.user.email}' at ${new Date().toISOString()}`);

    return sendSuccess(res, `Password for '${user.fullName}' has been reset successfully`);
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Activate or Deactivate Staff status
 * @route   PUT /api/staff/:id/toggle-status
 * @access  Protected (Admin only)
 */
const toggleStaffStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!id.match(/^[0-9a-fA-F]{24}$/)) {
      return sendError(res, 'Invalid user ID format', 400);
    }

    if (id === req.user._id.toString()) {
      return sendError(res, 'You cannot deactivate your own admin account', 400);
    }

    const user = await User.findById(id);
    if (!user) {
      return sendError(res, 'Staff user not found', 404);
    }

    if (user.role === 'admin' && user.isActive) {
      const activeAdminCount = await User.countDocuments({ role: 'admin', isActive: true });
      if (activeAdminCount <= 1) {
        return sendError(res, 'Cannot deactivate the final active administrator', 400);
      }
    }

    user.isActive = !user.isActive;
    await user.save();

    return sendSuccess(
      res,
      `Staff user '${user.fullName}' is now ${user.isActive ? 'Active' : 'Inactive'}`,
      { user: user.toJSON() }
    );
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Delete / Soft Delete Staff user
 * @route   DELETE /api/staff/:id
 * @access  Protected (Admin only)
 */
const deleteStaff = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!id.match(/^[0-9a-fA-F]{24}$/)) {
      return sendError(res, 'Invalid user ID format', 400);
    }

    if (id === req.user._id.toString()) {
      return sendError(res, 'You cannot delete your own admin account', 400);
    }

    const targetUser = await User.findById(id);
    if (!targetUser) {
      return sendError(res, 'Staff user not found', 404);
    }

    if (targetUser.role === 'admin' && targetUser.isActive) {
      const activeAdminCount = await User.countDocuments({ role: 'admin', isActive: true });
      if (activeAdminCount <= 1) {
        return sendError(res, 'Cannot remove the final active administrator', 400);
      }
    }

    // Check if staff has completed sales
    const salesCount = await Sale.countDocuments({ soldBy: id });
    if (salesCount > 0) {
      // Deactivate instead of hard delete to preserve audit log
      const user = await User.findByIdAndUpdate(id, { isActive: false }, { new: true });
      return sendSuccess(
        res,
        `Staff member has ${salesCount} recorded sales. Account has been deactivated to preserve sales audit records.`,
        { user: user.toJSON() }
      );
    }

    await User.findByIdAndDelete(id);
    return sendSuccess(res, 'Staff account deleted successfully', { _id: id });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createStaff,
  getStaffList,
  getStaffById,
  updateStaff,
  resetStaffPassword,
  toggleStaffStatus,
  deleteStaff,
};
