const express = require('express');
const {
  getSettings,
  updateBusinessProfile,
  updateInvoiceSettings,
  updatePreferences,
  updateSecuritySettings,
  changeAdminPassword,
} = require('../controllers/settingController');
const { protect, authorize } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(protect);
router.use(authorize('admin'));

router.get('/', getSettings);
router.put('/business-profile', updateBusinessProfile);
router.put('/invoice', updateInvoiceSettings);
router.put('/preferences', updatePreferences);
router.put('/security-policies', updateSecuritySettings);
router.put('/change-password', changeAdminPassword);

module.exports = router;
