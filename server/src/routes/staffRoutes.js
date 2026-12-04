const express = require('express');
const {
  createStaff,
  getStaffList,
  getStaffById,
  updateStaff,
  resetStaffPassword,
  toggleStaffStatus,
  deleteStaff,
} = require('../controllers/staffController');
const { protect, authorize } = require('../middleware/authMiddleware');
const { validateBody } = require('../middleware/validateMiddleware');
const {
  createStaffSchema,
  updateStaffSchema,
  resetPasswordSchema,
} = require('../validators/authValidators');

const router = express.Router();

// Require JWT protect and Admin Authorization for all staff endpoints
router.use(protect);
router.use(authorize('admin'));

router.route('/')
  .get(getStaffList)
  .post(validateBody(createStaffSchema), createStaff);

router.route('/:id')
  .get(getStaffById)
  .put(validateBody(updateStaffSchema), updateStaff)
  .delete(deleteStaff);

router.put('/:id/reset-password', validateBody(resetPasswordSchema), resetStaffPassword);
router.put('/:id/toggle-status', toggleStaffStatus);

module.exports = router;
