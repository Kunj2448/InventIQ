const Notification = require('../models/Notification');
const Product = require('../models/Product');
const { sendSuccess, sendError } = require('../utils/apiResponse');
const { escapeRegex, parsePagination } = require('../middleware/securityMiddleware');
const { resolveLegacyCompanyId } = require('../utils/legacyTenantBridge');
const { getRequestTenantContext } = require('../utils/tenantAuthorization');
const {
  listScopedNotifications,
  markScopedNotificationRead,
  markAllScopedNotificationsRead,
} = require('../services/notificationService');

const STAFF_ALLOWED_MODULES = ['products', 'sales'];

async function resolveScopedCompanyId(req) {
  return (
    req.companyId ||
    req.tenantContext?.companyId ||
    (await resolveLegacyCompanyId({ allowAutoTestCompany: true }))
  );
}

/**
 * @desc    Get all system notifications with unread count and filtering
 * @route   GET /api/notifications
 * @access  Protected
 */
const getNotifications = async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query, 15);
    const { type, priority, isRead, search } = req.query;
    const { isCompanyAdmin: isAdmin } = getRequestTenantContext(req);
    const companyId = await resolveScopedCompanyId(req);
    const permissions = req.authContext?.permissions || [];

    const data = await listScopedNotifications({
      scope: 'company',
      companyId,
      isAdmin,
      permissions,
      page,
      limit,
      skip,
      type,
      priority,
      isRead,
      search,
    });

    return sendSuccess(res, 'Notifications fetched successfully', data);
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get active Low Stock and Out of Stock inventory alerts
 * @route   GET /api/notifications/low-stock
 * @access  Protected
 */
const getLowStockAlerts = async (req, res, next) => {
  try {
    const { isCompanyAdmin: isAdmin } = getRequestTenantContext(req);
    const companyId = await resolveScopedCompanyId(req);
    const products = await Product.find({
      companyId,
      isActive: true,
      status: { $ne: 'archived' },
      $expr: { $lte: ['$stockQuantity', '$minimumStock'] },
    })
      .select(isAdmin ? '' : '-purchasePrice')
      .populate('category', 'categoryName')
      .populate('supplier', isAdmin ? 'supplierName contactPerson phone email' : 'supplierName')
      .sort({ stockQuantity: 1, _id: 1 })
      .lean();

    const outOfStockProducts = [];
    const lowStockProducts = [];

    products.forEach((prod) => {
      if (prod.stockQuantity === 0) {
        outOfStockProducts.push(prod);
      } else {
        lowStockProducts.push(prod);
      }
    });

    return sendSuccess(res, 'Low stock inventory alerts fetched successfully', {
      summary: {
        totalAlertsCount: outOfStockProducts.length + lowStockProducts.length,
        outOfStockCount: outOfStockProducts.length,
        lowStockCount: lowStockProducts.length,
      },
      outOfStockProducts,
      lowStockProducts,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Mark a single notification as read
 * @route   PUT /api/notifications/:id/read
 * @access  Protected
 */
const markAsRead = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!id.match(/^[0-9a-fA-F]{24}$/)) {
      return sendError(res, 'Invalid notification ID format', 400);
    }

    const { isCompanyAdmin: isAdmin } = getRequestTenantContext(req);
    const companyId = await resolveScopedCompanyId(req);
    const existing = await Notification.findOne({ _id: id, companyId, scope: 'company' }).lean();
    if (!existing) {
      return sendError(res, 'Notification not found', 404);
    }
    if (!isAdmin && !STAFF_ALLOWED_MODULES.includes(existing.module)) {
      return sendError(res, 'Access denied. You cannot modify administrative notifications.', 403);
    }

    const notification = await Notification.findOneAndUpdate(
      { _id: id, companyId, scope: 'company' },
      { isRead: true },
      { returnDocument: 'after' }
    ).lean();

    const unreadFilter = isAdmin
      ? { companyId, scope: 'company', isRead: false }
      : { companyId, scope: 'company', isRead: false, module: { $in: STAFF_ALLOWED_MODULES } };
    const unreadCount = await Notification.countDocuments(unreadFilter);

    return sendSuccess(res, 'Notification marked as read', { notification, unreadCount });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Mark all notifications as read
 * @route   PUT /api/notifications/read-all
 * @access  Protected
 */
const markAllAsRead = async (req, res, next) => {
  try {
    const { isCompanyAdmin: isAdmin } = getRequestTenantContext(req);
    const companyId = await resolveScopedCompanyId(req);
    const filter = isAdmin
      ? { companyId, scope: 'company', isRead: false }
      : { companyId, scope: 'company', isRead: false, module: { $in: STAFF_ALLOWED_MODULES } };
    await Notification.updateMany(filter, { isRead: true });
    const unreadCount = isAdmin
      ? 0
      : await Notification.countDocuments({ companyId, scope: 'company', isRead: false, module: { $in: STAFF_ALLOWED_MODULES } });
    return sendSuccess(res, 'All notifications marked as read', { unreadCount });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Delete a notification
 * @route   DELETE /api/notifications/:id
 * @access  Protected
 */
const deleteNotification = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!id.match(/^[0-9a-fA-F]{24}$/)) {
      return sendError(res, 'Invalid notification ID format', 400);
    }

    const { isCompanyAdmin: isAdmin } = getRequestTenantContext(req);
    const companyId = await resolveScopedCompanyId(req);
    const existing = await Notification.findOne({ _id: id, companyId, scope: 'company' }).lean();
    if (!existing) {
      return sendError(res, 'Notification not found', 404);
    }
    if (!isAdmin && !STAFF_ALLOWED_MODULES.includes(existing.module)) {
      return sendError(res, 'Access denied. You cannot delete administrative notifications.', 403);
    }

    await Notification.findOneAndDelete({ _id: id, companyId, scope: 'company' });

    const unreadFilter = isAdmin
      ? { companyId, scope: 'company', isRead: false }
      : { companyId, scope: 'company', isRead: false, module: { $in: STAFF_ALLOWED_MODULES } };
    const unreadCount = await Notification.countDocuments(unreadFilter);

    return sendSuccess(res, 'Notification deleted successfully', { _id: id, unreadCount });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Clear all read notifications
 * @route   DELETE /api/notifications/clear-all
 * @access  Protected
 */
const clearAllNotifications = async (req, res, next) => {
  try {
    const companyId = await resolveScopedCompanyId(req);
    await Notification.deleteMany({ companyId, scope: 'company', isRead: true });
    const unreadCount = await Notification.countDocuments({ companyId, scope: 'company', isRead: false });
    return sendSuccess(res, 'Read notifications cleared successfully', { unreadCount });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get personal account and membership notifications for the authenticated user
 * @route   GET /api/account/notifications
 * @access  Protected (accountAuth — no active company membership required)
 */
const getPersonalNotifications = async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query, 15);
    const { isRead, category, search } = req.query;

    const baseScope = {
      recipientUserId: req.user._id,
      scope: { $in: ['account', 'membership'] },
    };
    const query = { ...baseScope };

    if (isRead === 'true') query.isRead = true;
    if (isRead === 'false') query.isRead = false;
    if (category && category !== 'all') {
      const allowedCategories = ['connection', 'staff', 'auth', 'company'];
      if (allowedCategories.includes(String(category).toLowerCase())) {
        query.module = String(category).toLowerCase();
      }
    }
    if (search && String(search).trim() !== '') {
      const searchRegex = new RegExp(escapeRegex(search), 'i');
      query.$or = [{ title: searchRegex }, { message: searchRegex }];
    }

    const [notifications, total, unreadCount] = await Promise.all([
      Notification.find(query)
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Notification.countDocuments(query),
      Notification.countDocuments({ ...baseScope, isRead: false }),
    ]);

    const totalPages = Math.ceil(total / limit) || 1;

    return sendSuccess(res, 'Personal notifications fetched successfully', {
      notifications,
      unreadCount,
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
 * @desc    Mark a single personal notification as read
 * @route   PUT /api/account/notifications/:id/read
 * @access  Protected (accountAuth)
 */
const markPersonalNotificationAsRead = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!id.match(/^[0-9a-fA-F]{24}$/)) {
      return sendError(res, 'Invalid notification ID format', 400);
    }

    const baseScope = {
      recipientUserId: req.user._id,
      scope: { $in: ['account', 'membership'] },
    };
    const notification = await Notification.findOneAndUpdate(
      { _id: id, ...baseScope },
      { isRead: true },
      { returnDocument: 'after' }
    ).lean();

    if (!notification) {
      return sendError(res, 'Notification not found', 404);
    }

    const unreadCount = await Notification.countDocuments({ ...baseScope, isRead: false });
    return sendSuccess(res, 'Notification marked as read', { notification, unreadCount });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Mark all personal notifications for the authenticated user as read
 * @route   PUT /api/account/notifications/read-all
 * @access  Protected (accountAuth)
 */
const markAllPersonalNotificationsAsRead = async (req, res, next) => {
  try {
    await Notification.updateMany(
      {
        recipientUserId: req.user._id,
        scope: { $in: ['account', 'membership'] },
        isRead: false,
      },
      { isRead: true }
    );
    return sendSuccess(res, 'All personal notifications marked as read', { unreadCount: 0 });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get platform-level notifications for Super Admin
 * @route   GET /api/platform/notifications
 * @access  Protected (Super Admin + MFA)
 */
const getPlatformNotifications = async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query, 15);
    const { isRead, category, priority, search } = req.query;
    const data = await listScopedNotifications({
      scope: 'platform',
      isRead,
      category,
      priority,
      search,
      page,
      limit,
      skip,
    });
    return sendSuccess(res, 'Platform notifications fetched successfully', data);
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Mark a single platform notification as read
 * @route   PUT /api/platform/notifications/:id/read
 * @access  Protected (Super Admin + MFA)
 */
const markPlatformNotificationAsRead = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!id.match(/^[0-9a-fA-F]{24}$/)) {
      return sendError(res, 'Invalid notification ID format', 400);
    }
    const result = await markScopedNotificationRead({ id, scope: 'platform' });
    if (!result) {
      return sendError(res, 'Platform notification not found', 404);
    }
    return sendSuccess(res, 'Platform notification marked as read', result);
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Mark all platform notifications as read
 * @route   PUT /api/platform/notifications/read-all
 * @access  Protected (Super Admin + MFA)
 */
const markAllPlatformNotificationsAsRead = async (req, res, next) => {
  try {
    const result = await markAllScopedNotificationsRead({ scope: 'platform' });
    return sendSuccess(res, 'All platform notifications marked as read', result);
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getNotifications,
  getLowStockAlerts,
  markAsRead,
  markAllAsRead,
  deleteNotification,
  clearAllNotifications,
  getPersonalNotifications,
  markPersonalNotificationAsRead,
  markAllPersonalNotificationsAsRead,
  getPlatformNotifications,
  markPlatformNotificationAsRead,
  markAllPlatformNotificationsAsRead,
};
