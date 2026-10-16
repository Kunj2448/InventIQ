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

const router = express.Router();

// Require JWT protect and Admin Authorization for all staff endpoints
router.use(protect);
router.use(authorize('admin'));

router.route('/')
  .get(getStaffList)
  .post(createStaff);

router.route('/:id')
  .get(getStaffById)
  .put(updateStaff)
  .delete(deleteStaff);

router.put('/:id/reset-password', resetStaffPassword);
router.put('/:id/toggle-status', toggleStaffStatus);

module.exports = router;
