const crypto = require('crypto');
const User = require('../models/User');
const Sale = require('../models/Sale');
const Session = require('../models/Session');
const Setting = require('../models/Setting');
const { sendSuccess, sendError } = require('../utils/apiResponse');
const { getSecurityPolicies } = require('../utils/securityPolicy');
const { escapeRegex, parsePagination } = require('../middleware/securityMiddleware');
const { runInTransaction } = require('../utils/transaction');
const { logSecurityEvent } = require('../utils/securityLogger');
const AppError = require('../utils/appError');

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

    // Auto-generate collision-safe employee ID if missing
    let finalEmpId = employeeId ? employeeId.trim().toUpperCase() : '';
    if (!finalEmpId) {
      const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
      finalEmpId = `EMP-${rand}`;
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

    await logSecurityEvent({
      actor: req.user,
      action: 'USER_CREATED',
      moduleName: 'staff',
      description: `Created ${user.role} account for ${user.email}`,
      targetId: user._id,
      metadata: { targetEmail: user.email, assignedRole: user.role },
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

    const { fullName, email, phone, role, employeeId, isActive } = req.body;

    const isSelf = id === req.user._id.toString();
    if (isSelf && role && role !== req.user.role) {
      return sendError(res, 'You cannot change your own administrator role', 400);
    }
    if (isSelf && isActive === false) {
      return sendError(res, 'You cannot deactivate your own admin account', 400);
    }

    const result = await runInTransaction(async (session) => {
      const user = await User.findById(id).session(session);
      if (!user) {
        throw new AppError('Staff user not found', 404);
      }

      const prevRole = user.role;
      const prevActive = user.isActive;
      const willDemoteOrDeactivateAdmin =
        user.role === 'admin' &&
        user.isActive &&
        ((role && role !== 'admin') || isActive === false);

      if (willDemoteOrDeactivateAdmin) {
        // Serialize concurrent admin-demotion/deactivation transactions via singleton Setting lock
        await Setting.findOneAndUpdate(
          {},
          { $inc: { __adminLock: 1 } },
          { upsert: true, session }
        );
        const activeAdminCount = await User.countDocuments({ role: 'admin', isActive: true }).session(session);
        if (activeAdminCount <= 1) {
          throw new AppError('Cannot deactivate or demote the final active administrator', 400);
        }
      }

      if (email && email.trim().toLowerCase() !== user.email) {
        const trimmedEmail = email.trim().toLowerCase();
        const existingEmail = await User.findOne({ email: trimmedEmail, _id: { $ne: id } }).session(session);
        if (existingEmail) {
          throw new AppError(`User with email '${trimmedEmail}' already exists`, 400);
        }
        user.email = trimmedEmail;
      }

      if (fullName) user.fullName = fullName.trim();
      if (phone) user.phone = phone.trim();
      if (role && ['admin', 'staff'].includes(role)) user.role = role;
      if (employeeId !== undefined) user.employeeId = employeeId.trim().toUpperCase();
      if (isActive !== undefined) user.isActive = Boolean(isActive);

      await user.save({ session });

      const roleChanged = prevRole !== user.role;
      const deactivated = prevActive && !user.isActive;

      if (roleChanged || deactivated) {
        await Session.updateMany(
          { user: user._id, revokedAt: null },
          {
            $set: {
              revokedAt: new Date(),
              revokedReason: deactivated ? 'account_deactivated' : 'role_changed',
            },
          },
          { session }
        );
      }

      if (roleChanged) {
        await logSecurityEvent({
          actor: req.user,
          action: 'ROLE_CHANGED',
          moduleName: 'staff',
          description: `Changed role for ${user.email} from ${prevRole} to ${user.role}`,
          targetId: user._id,
          metadata: { previousRole: prevRole, newRole: user.role },
          session,
        });
      }
      if (deactivated || (!prevActive && user.isActive)) {
        await logSecurityEvent({
          actor: req.user,
          action: user.isActive ? 'ACCOUNT_ACTIVATED' : 'ACCOUNT_DEACTIVATED',
          moduleName: 'staff',
          description: `${user.isActive ? 'Activated' : 'Deactivated'} account ${user.email}`,
          targetId: user._id,
          session,
        });
      }

      return user.toJSON();
    });

    return sendSuccess(res, 'Staff profile updated successfully', { user: result });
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

    user.password = newPassword;
    await user.save();

    await Session.updateMany(
      { user: user._id, revokedAt: null },
      { $set: { revokedAt: new Date(), revokedReason: 'password_reset' } }
    );

    await logSecurityEvent({
      actor: req.user,
      action: 'PASSWORD_CHANGED',
      moduleName: 'staff',
      description: `Admin reset password for ${user.email}`,
      targetId: user._id,
    });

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

    const updatedUser = await runInTransaction(async (session) => {
      const user = await User.findById(id).session(session);
      if (!user) {
        throw new AppError('Staff user not found', 404);
      }

      if (user.role === 'admin' && user.isActive) {
        await Setting.findOneAndUpdate(
          {},
          { $inc: { __adminLock: 1 } },
          { upsert: true, session }
        );
        const activeAdminCount = await User.countDocuments({ role: 'admin', isActive: true }).session(session);
        if (activeAdminCount <= 1) {
          throw new AppError('Cannot deactivate the final active administrator', 400);
        }
      }

      user.isActive = !user.isActive;
      await user.save({ session });

      if (!user.isActive) {
        await Session.updateMany(
          { user: user._id, revokedAt: null },
          { $set: { revokedAt: new Date(), revokedReason: 'account_deactivated' } },
          { session }
        );
      }

      await logSecurityEvent({
        actor: req.user,
        action: user.isActive ? 'ACCOUNT_ACTIVATED' : 'ACCOUNT_DEACTIVATED',
        moduleName: 'staff',
        description: `${user.isActive ? 'Activated' : 'Deactivated'} account ${user.email}`,
        targetId: user._id,
        session,
      });

      return user.toJSON();
    });

    return sendSuccess(
      res,
      `Staff user '${updatedUser.fullName}' is now ${updatedUser.isActive ? 'Active' : 'Inactive'}`,
      { user: updatedUser }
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

    const outcome = await runInTransaction(async (session) => {
      const targetUser = await User.findById(id).session(session);
      if (!targetUser) {
        throw new AppError('Staff user not found', 404);
      }

      if (targetUser.role === 'admin' && targetUser.isActive) {
        await Setting.findOneAndUpdate(
          {},
          { $inc: { __adminLock: 1 } },
          { upsert: true, session }
        );
        const activeAdminCount = await User.countDocuments({ role: 'admin', isActive: true }).session(session);
        if (activeAdminCount <= 1) {
          throw new AppError('Cannot remove the final active administrator', 400);
        }
      }

      await Session.updateMany(
        { user: id, revokedAt: null },
        { $set: { revokedAt: new Date(), revokedReason: 'account_deleted' } },
        { session }
      );

      const salesCount = await Sale.countDocuments({ soldBy: id }).session(session);
      if (salesCount > 0) {
        const user = await User.findByIdAndUpdate(id, { isActive: false }, { new: true, session });
        await logSecurityEvent({
          actor: req.user,
          action: 'ACCOUNT_DEACTIVATED',
          moduleName: 'staff',
          description: `Deactivated account ${targetUser.email} on delete (${salesCount} sales preserved)`,
          targetId: targetUser._id,
          session,
        });
        return {
          deactivated: true,
          salesCount,
          user: user.toJSON(),
        };
      }

      await User.findByIdAndDelete(id).session(session);
      await logSecurityEvent({
        actor: req.user,
        action: 'USER_DELETED',
        moduleName: 'staff',
        description: `Deleted account ${targetUser.email}`,
        targetId: targetUser._id,
        session,
      });
      return { deactivated: false };
    });

    if (outcome.deactivated) {
      return sendSuccess(
        res,
        `Staff member has ${outcome.salesCount} recorded sales. Account has been deactivated to preserve sales audit records.`,
        { user: outcome.user }
      );
    }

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
