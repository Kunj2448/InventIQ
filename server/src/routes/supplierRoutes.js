const express = require('express');
const {
  createSupplier,
  getSuppliers,
  getSupplierOptions,
  getSupplierById,
  updateSupplier,
  deleteSupplier,
} = require('../controllers/supplierController');
const { protect, authorize } = require('../middleware/authMiddleware');
const { validateBody, validateObjectIdParam } = require('../middleware/validateMiddleware');
const { supplierSchema, supplierUpdateSchema } = require('../validators/domainValidators');

const router = express.Router();

router.use(protect);
router.use(authorize('admin'));

router.get('/options', getSupplierOptions);

router.route('/')
  .get(getSuppliers)
  .post(validateBody(supplierSchema), createSupplier);

router.route('/:id')
  .all(validateObjectIdParam('id'))
  .get(getSupplierById)
  .put(validateBody(supplierUpdateSchema), updateSupplier)
  .delete(deleteSupplier);

module.exports = router;
