const express = require('express');
const { protect, authorize } = require('../middleware/authMiddleware');
const { sendSuccess } = require('../utils/apiResponse');
const { getInventoryLedger } = require('../services/inventoryService');

const router = express.Router();

router.use(protect);
router.use(authorize('admin'));

/**
 * @route   GET /api/inventory/ledger
 * @desc    Paginated read-only append-only inventory movement ledger
 * @access  Protected (Admin)
 */
router.get('/ledger', async (req, res, next) => {
  try {
    const result = await getInventoryLedger(req.query);
    return sendSuccess(res, 'Inventory ledger fetched successfully', result);
  } catch (error) {
    next(error);
  }
});

module.exports = router;
