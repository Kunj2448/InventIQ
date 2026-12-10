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
const { requireOperationalAccess } = require('../middleware/authMiddleware');
const { validateBody, validateObjectIdParam } = require('../middleware/validateMiddleware');
const {
  createPurchaseSchema,
  updatePurchaseSchema,
  cancelPurchaseSchema,
  recordPurchasePaymentSchema,
} = require('../validators/purchaseValidators');

const router = express.Router();

router.get('/export', requireOperationalAccess('purchases:read'), exportPurchasesCsv);

router.route('/')
  .get(requireOperationalAccess('purchases:read'), getPurchases)
  .post(requireOperationalAccess('purchases:write'), validateBody(createPurchaseSchema), createPurchase);

router.route('/:id')
  .all(validateObjectIdParam('id'))
  .get(requireOperationalAccess('purchases:read'), getPurchaseById)
  .put(requireOperationalAccess('purchases:write'), validateBody(updatePurchaseSchema), updatePurchase)
  .delete(requireOperationalAccess('purchases:write'), deletePurchase);

router.post(
  '/:id/payments',
  requireOperationalAccess('purchases:write'),
  validateObjectIdParam('id'),
  validateBody(recordPurchasePaymentSchema),
  recordPurchasePayment
);
router.post(
  '/:id/cancel',
  requireOperationalAccess('purchases:write'),
  validateObjectIdParam('id'),
  validateBody(cancelPurchaseSchema),
  deletePurchase
);

module.exports = router;
