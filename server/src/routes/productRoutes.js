const express = require('express');
const {
  createProduct,
  getProducts,
  getProductById,
  updateProduct,
  adjustProductStockEndpoint,
  archiveProduct,
  deleteProduct,
} = require('../controllers/productController');
const { protect, authorize } = require('../middleware/authMiddleware');
const { validateBody, validateObjectIdParam } = require('../middleware/validateMiddleware');
const { manualAdjustmentSchema } = require('../validators/inventoryValidators');
const { productCreateSchema, productUpdateSchema } = require('../validators/domainValidators');

const router = express.Router();

router.use(protect);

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

module.exports = router;
