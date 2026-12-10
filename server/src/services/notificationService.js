const crypto = require('crypto');
const Notification = require('../models/Notification');
const { escapeRegex } = require('../middleware/securityMiddleware');

const STAFF_ALLOWED_MODULES = ['products', 'sales'];

function sanitizeTargetPath(targetPath) {
  if (!targetPath || typeof targetPath !== 'string') return null;
  const trimmed = targetPath.trim();
  if (!/^\/(?!\/)[^\r\n]*$/.test(trimmed)) return null;
  return trimmed.slice(0, 200);
}

async function createNotification(payload, session = null) {
  const doc = {
    companyId: payload.companyId || null,
    scope: payload.scope || 'company',
    recipientUserId: payload.recipientUserId || null,
    title: String(payload.title || '').trim().slice(0, 140),
    message: String(payload.message || '').trim().slice(0, 500),
    type: payload.type || 'info',
    priority: payload.priority || 'medium',
    module: payload.module || 'products',
    targetPath: sanitizeTargetPath(payload.targetPath),
    requiredPermission: payload.requiredPermission || null,
    eventId: payload.eventId || crypto.randomUUID(),
    dedupKey: payload.dedupKey || null,
    createdBy: payload.createdBy || null,
  };

  try {
    if (session) {
      const [created] = await Notification.create([doc], { session });
      return created;
    }
    return await Notification.create(doc);
  } catch (err) {
    if (err && err.code === 11000 && doc.dedupKey) {
      return await Notification.findOne({
        companyId: doc.companyId,
        scope: doc.scope,
        dedupKey: doc.dedupKey,
      }).lean();
    }
    throw err;
  }
}

async function createPlatformNotification(
  { title, message, type = 'info', priority = 'medium', module = 'platform', targetPath = '/platform', dedupKey = null, createdBy = null },
  session = null
) {
  return createNotification(
    {
      scope: 'platform',
      companyId: null,
      recipientUserId: null,
      title,
      message,
      type,
      priority,
      module,
      targetPath,
      dedupKey,
      createdBy,
    },
    session
  );
}

async function createCompanyNotification(
  {
    companyId,
    title,
    message,
    type = 'info',
    priority = 'medium',
    module = 'products',
    requiredPermission = null,
    targetPath = null,
    dedupKey = null,
    createdBy = null,
  },
  session = null
) {
  if (!companyId) return null;
  return createNotification(
    {
      scope: 'company',
      companyId,
      recipientUserId: null,
      title,
      message,
      type,
      priority,
      module,
      requiredPermission,
      targetPath,
      dedupKey,
      createdBy,
    },
    session
  );
}

async function createPersonalNotification(
  {
    recipientUserId,
    companyId = null,
    scope = 'account',
    title,
    message,
    type = 'info',
    priority = 'medium',
    module = 'auth',
    targetPath = '/staff/notifications',
    dedupKey = null,
    createdBy = null,
  },
  session = null
) {
  if (!recipientUserId) return null;
  return createNotification(
    {
      scope: scope === 'membership' && companyId ? 'membership' : 'account',
      companyId: scope === 'membership' ? companyId : null,
      recipientUserId,
      title,
      message,
      type,
      priority,
      module,
      targetPath,
      dedupKey,
      createdBy,
    },
    session
  );
}

function buildScopeFilter({ scope, companyId, recipientUserId, isAdmin = false, permissions = [] }) {
  if (scope === 'platform') {
    return { scope: 'platform' };
  }
  if (scope === 'personal') {
    return {
      recipientUserId,
      scope: { $in: ['account', 'membership'] },
    };
  }
  const base = { companyId, scope: 'company' };
  if (!isAdmin) {
    base.module = { $in: STAFF_ALLOWED_MODULES };
    if (Array.isArray(permissions)) {
      base.$or = [
        { requiredPermission: null },
        { requiredPermission: { $in: permissions } },
      ];
    }
  }
  return base;
}

async function listScopedNotifications({
  scope,
  companyId = null,
  recipientUserId = null,
  isAdmin = false,
  permissions = [],
  page = 1,
  limit = 15,
  skip = 0,
  type = null,
  priority = null,
  category = null,
  isRead = null,
  search = '',
}) {
  const baseFilter = buildScopeFilter({ scope, companyId, recipientUserId, isAdmin, permissions });
  const query = { ...baseFilter };

  if (type && type !== 'all') query.type = type;
  if (priority && priority !== 'all') query.priority = priority;
  if (category && category !== 'all') {
    query.module = String(category).toLowerCase();
  }
  if (isRead === 'true' || isRead === true) query.isRead = true;
  if (isRead === 'false' || isRead === false) query.isRead = false;

  if (search && String(search).trim() !== '') {
    const searchRegex = new RegExp(escapeRegex(search), 'i');
    const searchCond = [{ title: searchRegex }, { message: searchRegex }];
    if (query.$or) {
      query.$and = [{ $or: query.$or }, { $or: searchCond }];
      delete query.$or;
    } else {
      query.$or = searchCond;
    }
  }

  const [notifications, total, unreadCount] = await Promise.all([
    Notification.find(query)
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Notification.countDocuments(query),
    Notification.countDocuments({ ...baseFilter, isRead: false }),
  ]);

  const totalPages = Math.ceil(total / limit) || 1;
  return {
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
  };
}

async function markScopedNotificationRead({ id, scope, companyId = null, recipientUserId = null, isAdmin = false, permissions = [] }) {
  const baseFilter = buildScopeFilter({ scope, companyId, recipientUserId, isAdmin, permissions });
  const notification = await Notification.findOneAndUpdate(
    { _id: id, ...baseFilter },
    { isRead: true },
    { returnDocument: 'after' }
  ).lean();
  if (!notification) return null;

  const unreadCount = await Notification.countDocuments({ ...baseFilter, isRead: false });
  return { notification, unreadCount };
}

async function markAllScopedNotificationsRead({ scope, companyId = null, recipientUserId = null, isAdmin = false, permissions = [] }) {
  const baseFilter = buildScopeFilter({ scope, companyId, recipientUserId, isAdmin, permissions });
  await Notification.updateMany({ ...baseFilter, isRead: false }, { isRead: true });
  return { unreadCount: 0 };
}

module.exports = {
  STAFF_ALLOWED_MODULES,
  sanitizeTargetPath,
  createNotification,
  createPlatformNotification,
  createCompanyNotification,
  createPersonalNotification,
  listScopedNotifications,
  markScopedNotificationRead,
  markAllScopedNotificationsRead,
};
