const express = require('express');
const {
  getSettings,
  updateBusinessProfile,
  updateInvoiceSettings,
  updatePreferences,
  updateSecuritySettings,
  changeAdminPassword,
} = require('../controllers/settingController');
const { requireOperationalAccess } = require('../middleware/authMiddleware');
const { validateBody } = require('../middleware/validateMiddleware');
const { changePasswordSchema } = require('../validators/authValidators');
const {
  businessProfileSchema,
  invoiceSettingsSchema,
  preferencesSchema,
  securityPoliciesSchema,
} = require('../validators/domainValidators');

const router = express.Router();

router.use(requireOperationalAccess('settings:manage'));

router.get('/', getSettings);
router.put('/business-profile', validateBody(businessProfileSchema), updateBusinessProfile);
router.put('/invoice', validateBody(invoiceSettingsSchema), updateInvoiceSettings);
router.put('/preferences', validateBody(preferencesSchema), updatePreferences);
router.put('/security-policies', validateBody(securityPoliciesSchema), updateSecuritySettings);
router.put('/change-password', validateBody(changePasswordSchema), changeAdminPassword);

module.exports = router;
