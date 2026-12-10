const express = require('express');
const {
  getSalesReport,
  getPurchaseReport,
  getInventoryReport,
  getProfitReport,
  getProductPerformanceReport,
  getSupplierReport,
  exportReport,
} = require('../controllers/reportController');
const { requireOperationalAccess } = require('../middleware/authMiddleware');

const router = express.Router();

router.get('/sales', requireOperationalAccess('reports:read'), getSalesReport);
router.get('/purchases', requireOperationalAccess('reports:read'), getPurchaseReport);
router.get('/inventory', requireOperationalAccess('reports:read'), getInventoryReport);
router.get('/profit', requireOperationalAccess('reports:read'), getProfitReport);
router.get('/product-performance', requireOperationalAccess('reports:read'), getProductPerformanceReport);
router.get('/supplier-performance', requireOperationalAccess('reports:read'), getSupplierReport);
router.get('/export', requireOperationalAccess('reports:export'), exportReport);

module.exports = router;
