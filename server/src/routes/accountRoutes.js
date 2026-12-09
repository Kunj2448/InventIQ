const express = require('express');
const {
  getProfile,
  updateProfile,
  getSettings,
  updateSettings,
  changeAccountPassword,
} = require('../controllers/accountController');
const {
  requireAuthentication,
  requireActiveAccount,
  requireVerifiedEmail,
} = require('../middleware/authMiddleware');
const { validateBody } = require('../middleware/validateMiddleware');
const {
  updateProfileSchema,
  updateSettingsSchema,
  changeAccountPasswordSchema,
} = require('../validators/accountValidators');

const router = express.Router();

const accountAuth = [requireAuthentication, requireActiveAccount, requireVerifiedEmail];

router.get('/profile', accountAuth, getProfile);
router.patch('/profile', accountAuth, validateBody(updateProfileSchema), updateProfile);
router.get('/settings', accountAuth, getSettings);
router.patch('/settings', accountAuth, validateBody(updateSettingsSchema), updateSettings);
router.post(
  '/change-password',
  accountAuth,
  validateBody(changeAccountPasswordSchema),
  changeAccountPassword
);

module.exports = router;
