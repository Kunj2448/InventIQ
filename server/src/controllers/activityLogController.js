const ActivityLog = require('../models/ActivityLog');
const { sendSuccess } = require('../utils/apiResponse');
const { escapeRegex, parsePagination } = require('../middleware/securityMiddleware');
const { isValidObjectId, parseDateRangeFilter } = require('../utils/queryHelpers');
const { resolveLegacyCompanyId } = require('../utils/legacyTenantBridge');

/**
 * @desc    Get central system activity logs with search, filtering, and pagination
 * @route   GET /api/activity-logs
 * @access  Protected (Admin only)
 */
const getActivityLogs = async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query, 15);
    const companyId =
      req.companyId ||
      req.tenantContext?.companyId ||
      (await resolveLegacyCompanyId({ allowAutoTestCompany: true }));

    const { module, action, search, user, datePreset, startDate, endDate } = req.query;

    const query = {
      companyId,
      ...parseDateRangeFilter(datePreset, startDate, endDate, 'createdAt'),
    };

    if (module && module !== 'all') query.module = module;
    if (action && action !== 'all') query.action = action;
    if (isValidObjectId(user)) query.user = user;

    if (search && String(search).trim() !== '') {
      const searchRegex = new RegExp(escapeRegex(search), 'i');
      query.$or = [{ description: searchRegex }, { action: searchRegex }];
    }

    const [logs, total] = await Promise.all([
      ActivityLog.find(query)
        .populate('user', 'fullName email role employeeId')
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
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
