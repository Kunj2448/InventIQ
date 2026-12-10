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
const { requireOperationalAccess } = require('../middleware/authMiddleware');
const { validateBody, validateObjectIdParam } = require('../middleware/validateMiddleware');
const { manualAdjustmentSchema } = require('../validators/inventoryValidators');
const {
  productCreateSchema,
  productUpdateSchema,
  productBulkActionSchema,
} = require('../validators/domainValidators');

const router = express.Router();

router.get('/export', requireOperationalAccess('products:export'), exportProductsCsv);
router.post(
  '/bulk',
  requireOperationalAccess('products:write'),
  validateBody(productBulkActionSchema),
  bulkProductAction
);

router.route('/')
  .post(requireOperationalAccess('products:write'), validateBody(productCreateSchema), createProduct)
  .get(requireOperationalAccess('products:read'), getProducts);

router.route('/:id')
  .all(validateObjectIdParam('id'))
  .get(requireOperationalAccess('products:read'), getProductById)
  .put(requireOperationalAccess('products:write'), validateBody(productUpdateSchema), updateProduct)
  .delete(requireOperationalAccess('products:write'), deleteProduct);

router.post(
  '/:id/adjust-stock',
  requireOperationalAccess('inventory:adjust'),
  validateObjectIdParam('id'),
  validateBody(manualAdjustmentSchema),
  adjustProductStockEndpoint
);
router.patch('/:id/archive', requireOperationalAccess('products:write'), validateObjectIdParam('id'), archiveProduct);
router.patch('/:id/restore', requireOperationalAccess('products:write'), validateObjectIdParam('id'), restoreProduct);

module.exports = router;
