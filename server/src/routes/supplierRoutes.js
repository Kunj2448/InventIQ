const express = require('express');
const {
  createSupplier,
  getSuppliers,
  getSupplierOptions,
  getSupplierById,
  updateSupplier,
  deleteSupplier,
} = require('../controllers/supplierController');
const { requireOperationalAccess } = require('../middleware/authMiddleware');
const { validateBody, validateObjectIdParam } = require('../middleware/validateMiddleware');
const { supplierSchema, supplierUpdateSchema } = require('../validators/domainValidators');

const router = express.Router();

router.get('/options', requireOperationalAccess('suppliers:read'), getSupplierOptions);

router.route('/')
  .get(requireOperationalAccess('suppliers:read'), getSuppliers)
  .post(requireOperationalAccess('suppliers:write'), validateBody(supplierSchema), createSupplier);

router.route('/:id')
  .all(validateObjectIdParam('id'))
  .get(requireOperationalAccess('suppliers:read'), getSupplierById)
  .put(requireOperationalAccess('suppliers:write'), validateBody(supplierUpdateSchema), updateSupplier)
  .delete(requireOperationalAccess('suppliers:write'), deleteSupplier);

module.exports = router;
