const express = require('express');
const {
  getNotifications,
  getLowStockAlerts,
  markAsRead,
  markAllAsRead,
  deleteNotification,
  clearAllNotifications,
} = require('../controllers/notificationController');
const { protect, authorize } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(protect);

router.get('/', getNotifications);
router.get('/low-stock', getLowStockAlerts);
router.put('/read-all', markAllAsRead);
router.delete('/clear-all', authorize('admin'), clearAllNotifications);
router.put('/:id/read', markAsRead);
router.delete('/:id', authorize('admin'), deleteNotification);

module.exports = router;
