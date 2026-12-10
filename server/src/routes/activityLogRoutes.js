const express = require('express');
const { getActivityLogs } = require('../controllers/activityLogController');
const { requireOperationalAccess } = require('../middleware/authMiddleware');

const router = express.Router();

router.get('/', requireOperationalAccess('activity_logs:read'), getActivityLogs);

module.exports = router;
