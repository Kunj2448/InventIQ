const express = require('express');
const {
  createProduct,
  getProducts,
  getProductById,
  updateProduct,
  adjustProductStockEndpoint,
  archiveProduct,
  restoreProduct,
  bulkProductAction,
  exportProductsCsv,
  deleteProduct,
} = require('../controllers/productController');
const { protect, authorize } = require('../middleware/authMiddleware');
const { validateBody, validateObjectIdParam } = require('../middleware/validateMiddleware');
const { manualAdjustmentSchema } = require('../validators/inventoryValidators');
const {
  productCreateSchema,
  productUpdateSchema,
  productBulkActionSchema,
} = require('../validators/domainValidators');

const router = express.Router();

router.use(protect);

router.get('/export', exportProductsCsv);
router.post('/bulk', authorize('admin'), validateBody(productBulkActionSchema), bulkProductAction);

router.route('/')
  .post(authorize('admin'), validateBody(productCreateSchema), createProduct)
  .get(getProducts);

router.route('/:id')
  .all(validateObjectIdParam('id'))
  .get(getProductById)
  .put(authorize('admin'), validateBody(productUpdateSchema), updateProduct)
  .delete(authorize('admin'), deleteProduct);

router.post(
  '/:id/adjust-stock',
  authorize('admin'),
  validateObjectIdParam('id'),
  validateBody(manualAdjustmentSchema),
  adjustProductStockEndpoint
);
router.patch('/:id/archive', authorize('admin'), validateObjectIdParam('id'), archiveProduct);
router.patch('/:id/restore', authorize('admin'), validateObjectIdParam('id'), restoreProduct);

module.exports = router;
