const express = require('express');
const {
  createSale,
  getSales,
  exportSalesCsv,
  getSaleById,
  updateSale,
  recordSalePayment,
  deleteSale,
} = require('../controllers/saleController');
const { protect, authorize } = require('../middleware/authMiddleware');
const { validateBody, validateObjectIdParam } = require('../middleware/validateMiddleware');
const {
  createSaleSchema,
  updateSaleSchema,
  cancelSaleSchema,
  recordSalePaymentSchema,
} = require('../validators/saleValidators');

const router = express.Router();

router.use(protect);

router.get('/export', exportSalesCsv);

router.route('/')
  .get(getSales)
  .post(validateBody(createSaleSchema), createSale);

router.route('/:id')
  .all(validateObjectIdParam('id'))
  .get(getSaleById)
  .put(authorize('admin'), validateBody(updateSaleSchema), updateSale)
  .delete(authorize('admin'), deleteSale);

router.post(
  '/:id/payments',
  authorize('admin'),
  validateObjectIdParam('id'),
  validateBody(recordSalePaymentSchema),
  recordSalePayment
);
router.post(
  '/:id/cancel',
  authorize('admin'),
  validateObjectIdParam('id'),
  validateBody(cancelSaleSchema),
  deleteSale
);

module.exports = router;
