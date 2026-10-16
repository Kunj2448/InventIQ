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
const { protect, authorize } = require('../middleware/authMiddleware');

const router = express.Router();

// Require JWT protect
router.use(protect);

// Require Admin authorization for financial and audit reports
router.get('/sales', authorize('admin'), getSalesReport);
router.get('/purchases', authorize('admin'), getPurchaseReport);
router.get('/inventory', authorize('admin'), getInventoryReport);
router.get('/profit', authorize('admin'), getProfitReport);
router.get('/product-performance', authorize('admin'), getProductPerformanceReport);
router.get('/supplier-performance', authorize('admin'), getSupplierReport);
router.get('/export', authorize('admin'), exportReport);

module.exports = router;
