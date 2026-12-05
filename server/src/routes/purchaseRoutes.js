const express = require('express');
const {
  createPurchase,
  getPurchases,
  exportPurchasesCsv,
  getPurchaseById,
  updatePurchase,
  recordPurchasePayment,
  deletePurchase,
} = require('../controllers/purchaseController');
const { protect, authorize } = require('../middleware/authMiddleware');
const { validateBody, validateObjectIdParam } = require('../middleware/validateMiddleware');
const {
  createPurchaseSchema,
  updatePurchaseSchema,
  cancelPurchaseSchema,
  recordPurchasePaymentSchema,
} = require('../validators/purchaseValidators');

const router = express.Router();

router.use(protect);
router.use(authorize('admin'));

router.get('/export', exportPurchasesCsv);

router.route('/')
  .get(getPurchases)
  .post(validateBody(createPurchaseSchema), createPurchase);

router.route('/:id')
  .all(validateObjectIdParam('id'))
  .get(getPurchaseById)
  .put(validateBody(updatePurchaseSchema), updatePurchase)
  .delete(deletePurchase);

router.post(
  '/:id/payments',
  validateObjectIdParam('id'),
  validateBody(recordPurchasePaymentSchema),
  recordPurchasePayment
);
router.post(
  '/:id/cancel',
  validateObjectIdParam('id'),
  validateBody(cancelPurchaseSchema),
  deletePurchase
);

module.exports = router;
