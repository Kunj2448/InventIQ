const express = require('express');
const {
  createPurchase,
  getPurchases,
  getPurchaseById,
  updatePurchase,
  deletePurchase,
} = require('../controllers/purchaseController');
const { protect, authorize } = require('../middleware/authMiddleware');
const { validateBody } = require('../middleware/validateMiddleware');
const {
  createPurchaseSchema,
  updatePurchaseSchema,
  cancelPurchaseSchema,
} = require('../validators/purchaseValidators');

const router = express.Router();

router.use(protect);
router.use(authorize('admin'));

router.route('/')
  .get(getPurchases)
  .post(validateBody(createPurchaseSchema), createPurchase);

router.route('/:id')
  .get(getPurchaseById)
  .put(validateBody(updatePurchaseSchema), updatePurchase)
  .delete(deletePurchase);

router.post('/:id/cancel', validateBody(cancelPurchaseSchema), deletePurchase);

module.exports = router;
