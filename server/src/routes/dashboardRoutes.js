const express = require('express');
const { getDashboardSummary } = require('../controllers/dashboardController');
const { requireOperationalAccess } = require('../middleware/authMiddleware');

const router = express.Router();

router.get('/summary', requireOperationalAccess(null), getDashboardSummary);

module.exports = router;
