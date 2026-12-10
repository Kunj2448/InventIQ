const express = require('express');
const { requireOperationalAccess } = require('../middleware/authMiddleware');
const { sendSuccess } = require('../utils/apiResponse');
const { getInventoryLedger } = require('../services/inventoryService');

const router = express.Router();

router.use(requireOperationalAccess('inventory:read'));

/**
 * @route   GET /api/inventory/ledger
 * @desc    Paginated read-only append-only inventory movement ledger
 * @access  Protected (Company Admin or Staff with inventory:read)
 */
router.get('/ledger', async (req, res, next) => {
  try {
    const result = await getInventoryLedger(req.query, { companyId: req.companyId });
    return sendSuccess(res, 'Inventory ledger fetched successfully', result);
  } catch (error) {
    next(error);
  }
});

module.exports = router;
