const express = require('express');
const {
  createSale,
  getSales,
  getSaleById,
  updateSale,
  deleteSale,
} = require('../controllers/saleController');
const { protect, authorize } = require('../middleware/authMiddleware');
const { validateBody } = require('../middleware/validateMiddleware');
const {
  createSaleSchema,
  updateSaleSchema,
  cancelSaleSchema,
} = require('../validators/saleValidators');

const router = express.Router();

router.use(protect);

router.route('/')
  .get(getSales)
  .post(validateBody(createSaleSchema), createSale);

router.route('/:id')
  .get(getSaleById)
  .put(authorize('admin'), validateBody(updateSaleSchema), updateSale)
  .delete(authorize('admin'), deleteSale);

router.post('/:id/cancel', authorize('admin'), validateBody(cancelSaleSchema), deleteSale);

module.exports = router;
