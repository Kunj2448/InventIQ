const express = require('express');
const { getPlatformMe, getPlatformSecurityStatus } = require('../controllers/platformController');
const {
  requireAuthentication,
  requireActiveAccount,
  requireSuperAdmin,
} = require('../middleware/authMiddleware');

const router = express.Router();

router.use(requireAuthentication, requireActiveAccount, requireSuperAdmin);

router.get('/me', getPlatformMe);
router.get('/security/status', getPlatformSecurityStatus);

module.exports = router;
