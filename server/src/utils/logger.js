const Notification = require('../models/Notification');
const ActivityLog = require('../models/ActivityLog');

/**
 * Create a system notification asynchronously
 */
const createNotification = async ({
  title,
  message,
  type = 'info',
  priority = 'medium',
  module = 'products',
  createdBy = null,
}) => {
  try {
    // Avoid duplicate unread notification with identical title and message created in last 2 minutes
    const twoMinsAgo = new Date(Date.now() - 2 * 60 * 1000);
    const existing = await Notification.findOne({
      title,
      message,
      isRead: false,
      createdAt: { $gte: twoMinsAgo },
    });

    if (existing) return existing;

    return await Notification.create({
      title,
      message,
      type,
      priority,
      module,
      createdBy,
    });
  } catch (err) {
    console.error('Failed to log notification:', err.message);
  }
};

/**
 * Log a user activity action to central audit trail
 */
const createActivityLog = async ({
  user,
  action,
  module,
  description,
  ipAddress = '',
}) => {
  try {
    if (!user) return;

    return await ActivityLog.create({
      user,
      action,
      module,
      description,
      ipAddress,
    });
  } catch (err) {
    console.error('Failed to log activity:', err.message);
  }
};

module.exports = {
  createNotification,
  createActivityLog,
};
