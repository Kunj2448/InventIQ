const ActivityLog = require('../models/ActivityLog');
const { sendSuccess } = require('../utils/apiResponse');

/**
 * @desc    Get central system activity logs with search, filtering, and pagination
 * @route   GET /api/activity-logs
 * @access  Protected (Admin only)
 */
const getActivityLogs = async (req, res, next) => {
  try {
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 15;
    const skip = (page - 1) * limit;

    const { module, action, search, user } = req.query;

    const query = {};

    if (module && module !== 'all') query.module = module;
    if (action && action !== 'all') query.action = action;
    if (user && user !== 'all' && user.match(/^[0-9a-fA-F]{24}$/)) query.user = user;

    if (search && search.trim() !== '') {
      const searchRegex = new RegExp(search.trim(), 'i');
      query.$or = [{ description: searchRegex }, { action: searchRegex }];
    }

    const [logs, total] = await Promise.all([
      ActivityLog.find(query)
        .populate('user', 'fullName email role employeeId')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      ActivityLog.countDocuments(query),
    ]);

    const totalPages = Math.ceil(total / limit) || 1;

    return sendSuccess(res, 'Activity logs fetched successfully', {
      logs,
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

module.exports = {
  getActivityLogs,
};
