const express = require('express');
const { getActivityLogs } = require('../controllers/activityLogController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

// Allow authenticated users to view activity logs
router.use(protect);

router.get('/', getActivityLogs);

module.exports = router;
