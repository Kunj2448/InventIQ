const Notification = require('../models/Notification');
const Product = require('../models/Product');
const { sendSuccess, sendError } = require('../utils/apiResponse');

/**
 * @desc    Get all system notifications with unread count and filtering
 * @route   GET /api/notifications
 * @access  Protected
 */
const getNotifications = async (req, res, next) => {
  try {
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 15;
    const skip = (page - 1) * limit;

    const { type, priority, isRead, search } = req.query;

    const query = {};

    if (type && type !== 'all') query.type = type;
    if (priority && priority !== 'all') query.priority = priority;
    if (isRead === 'true') query.isRead = true;
    if (isRead === 'false') query.isRead = false;

    if (search && search.trim() !== '') {
      const searchRegex = new RegExp(search.trim(), 'i');
      query.$or = [{ title: searchRegex }, { message: searchRegex }];
    }

    const [notifications, total, unreadCount] = await Promise.all([
      Notification.find(query)
        .populate('createdBy', 'fullName email role')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      Notification.countDocuments(query),
      Notification.countDocuments({ isRead: false }),
    ]);

    const totalPages = Math.ceil(total / limit) || 1;

    return sendSuccess(res, 'Notifications fetched successfully', {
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
 * @desc    Get active Low Stock and Out of Stock inventory alerts
 * @route   GET /api/notifications/low-stock
 * @access  Protected
 */
const getLowStockAlerts = async (req, res, next) => {
  try {
    const products = await Product.find({ isActive: true })
      .populate('category', 'categoryName')
      .populate('supplier', 'supplierName contactPerson phone email')
      .sort({ stockQuantity: 1 });

    const outOfStockProducts = [];
    const lowStockProducts = [];

    products.forEach((prod) => {
      if (prod.stockQuantity === 0) {
        outOfStockProducts.push(prod);
      } else if (prod.stockQuantity <= prod.minimumStock) {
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

    const notification = await Notification.findByIdAndUpdate(
      id,
      { isRead: true },
      { new: true }
    );

    if (!notification) {
      return sendError(res, 'Notification not found', 404);
    }

    const unreadCount = await Notification.countDocuments({ isRead: false });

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
    await Notification.updateMany({ isRead: false }, { isRead: true });
    return sendSuccess(res, 'All notifications marked as read', { unreadCount: 0 });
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

    const notification = await Notification.findByIdAndDelete(id);
    if (!notification) {
      return sendError(res, 'Notification not found', 404);
    }

    const unreadCount = await Notification.countDocuments({ isRead: false });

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
    await Notification.deleteMany({ isRead: true });
    const unreadCount = await Notification.countDocuments({ isRead: false });
    return sendSuccess(res, 'Read notifications cleared successfully', { unreadCount });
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
};
