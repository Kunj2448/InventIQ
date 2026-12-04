const express = require('express');
const { getHealthStatus, getLivenessStatus } = require('../controllers/healthController');

const router = express.Router();

router.get('/', getHealthStatus);
router.get('/live', getLivenessStatus);
router.get('/ready', getHealthStatus);

module.exports = router;
