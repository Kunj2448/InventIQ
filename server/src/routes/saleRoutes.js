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
const { requireOperationalAccess } = require('../middleware/authMiddleware');
const { validateBody, validateObjectIdParam } = require('../middleware/validateMiddleware');
const {
  createSaleSchema,
  updateSaleSchema,
  cancelSaleSchema,
  recordSalePaymentSchema,
} = require('../validators/saleValidators');

const router = express.Router();

router.get(
  '/export',
  requireOperationalAccess(['reports:export', 'sales:read_all', 'sales:read_own']),
  exportSalesCsv
);

router.route('/')
  .get(requireOperationalAccess(['sales:read_all', 'sales:read_own']), getSales)
  .post(requireOperationalAccess('pos:operate'), validateBody(createSaleSchema), createSale);

router.route('/:id')
  .all(validateObjectIdParam('id'))
  .get(requireOperationalAccess(['sales:read_all', 'sales:read_own']), getSaleById)
  .put(requireOperationalAccess('sales:manage'), validateBody(updateSaleSchema), updateSale)
  .delete(requireOperationalAccess('sales:manage'), deleteSale);

router.post(
  '/:id/payments',
  requireOperationalAccess('sales:manage'),
  validateObjectIdParam('id'),
  validateBody(recordSalePaymentSchema),
  recordSalePayment
);
router.post(
  '/:id/cancel',
  requireOperationalAccess('sales:manage'),
  validateObjectIdParam('id'),
  validateBody(cancelSaleSchema),
  deleteSale
);

module.exports = router;
