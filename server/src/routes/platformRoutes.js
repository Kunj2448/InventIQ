const express = require('express');
const {
  getPlatformMe,
  getPlatformSecurityStatus,
  getDashboard,
  getCompanies,
  getCompanyById,
  suspendCompany,
  reactivateCompany,
  getUsers,
  getUserById,
  suspendUser,
  reactivateUser,
  revokeUserSessions,
  getMemberships,
  getAnalytics,
  getSystemHealth,
  getSecurityEvents,
  getSessions,
  revokeSession,
  revokeSessionsBulk,
  getAuditLogs,
  getSettings,
  updateSettings,
  publishAnnouncement,
  updateProfile,
} = require('../controllers/platformController');
const {
  getPlatformNotifications,
  markPlatformNotificationAsRead,
  markAllPlatformNotificationsAsRead,
} = require('../controllers/notificationController');
const {
  requireAuthentication,
  requireActiveAccount,
  requireSuperAdmin,
} = require('../middleware/authMiddleware');
const { validateBody, validateObjectIdParam } = require('../middleware/validateMiddleware');
const {
  reasonSchema,
  optionalReasonSchema,
  revokeSessionSchema,
  bulkRevokeSessionsSchema,
  updatePlatformSettingsSchema,
  updatePlatformProfileSchema,
  announcementSchema,
} = require('../validators/platformValidators');

const router = express.Router();

router.use(requireAuthentication, requireActiveAccount, requireSuperAdmin);

router.get('/me', getPlatformMe);
router.put('/profile', validateBody(updatePlatformProfileSchema), updateProfile);
router.get('/security/status', getPlatformSecurityStatus);

router.get('/dashboard', getDashboard);
router.get('/analytics', getAnalytics);
router.get('/system-health', getSystemHealth);

router.get('/companies', getCompanies);
router.get('/companies/:id', validateObjectIdParam('id'), getCompanyById);
router.post('/companies/:id/suspend', validateObjectIdParam('id'), validateBody(reasonSchema), suspendCompany);
router.post('/companies/:id/reactivate', validateObjectIdParam('id'), validateBody(optionalReasonSchema), reactivateCompany);

router.get('/users', getUsers);
router.get('/users/:id', validateObjectIdParam('id'), getUserById);
router.post('/users/:id/suspend', validateObjectIdParam('id'), validateBody(reasonSchema), suspendUser);
router.post('/users/:id/reactivate', validateObjectIdParam('id'), validateBody(optionalReasonSchema), reactivateUser);
router.post('/users/:id/revoke-sessions', validateObjectIdParam('id'), validateBody(optionalReasonSchema), revokeUserSessions);

router.get('/memberships', getMemberships);
router.get('/security-events', getSecurityEvents);

router.get('/sessions', getSessions);
router.post('/sessions/revoke-bulk', validateBody(bulkRevokeSessionsSchema), revokeSessionsBulk);
router.post('/sessions/:id/revoke', validateObjectIdParam('id'), validateBody(revokeSessionSchema), revokeSession);

router.get('/audit-logs', getAuditLogs);
router.get('/notifications', getPlatformNotifications);
router.post('/announcements', validateBody(announcementSchema), publishAnnouncement);
router.put('/notifications/read-all', markAllPlatformNotificationsAsRead);
router.put('/notifications/:id/read', validateObjectIdParam('id'), markPlatformNotificationAsRead);

router.get('/settings', getSettings);
router.put('/settings', validateBody(updatePlatformSettingsSchema), updateSettings);

module.exports = router;
