const express = require('express');
const {
  getNotifications,
  getLowStockAlerts,
  markAsRead,
  markAllAsRead,
  deleteNotification,
  clearAllNotifications,
} = require('../controllers/notificationController');
const { requireOperationalAccess } = require('../middleware/authMiddleware');
const { validateObjectIdParam } = require('../middleware/validateMiddleware');

const router = express.Router();

router.get('/', requireOperationalAccess(null), getNotifications);
router.get('/low-stock', requireOperationalAccess(null), getLowStockAlerts);
router.put('/read-all', requireOperationalAccess(null), markAllAsRead);
router.delete('/clear-all', requireOperationalAccess('settings:manage'), clearAllNotifications);
router.put('/:id/read', requireOperationalAccess(null), validateObjectIdParam('id'), markAsRead);
router.delete('/:id', requireOperationalAccess('settings:manage'), validateObjectIdParam('id'), deleteNotification);

module.exports = router;
