const Sale = require('../models/Sale');
const Purchase = require('../models/Purchase');
const Product = require('../models/Product');
const Supplier = require('../models/Supplier');
const Category = require('../models/Category');
const { sendSuccess, sendError } = require('../utils/apiResponse');

// Helper to parse date filters
const getDateRangeFilter = (preset, startDate, endDate, dateField = 'createdAt') => {
  const filter = {};
  const now = new Date();

  if (startDate || endDate) {
    filter[dateField] = {};
    if (startDate) filter[dateField].$gte = new Date(startDate);
    if (endDate) {
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      filter[dateField].$lte = end;
    }
    return filter;
  }

  if (!preset || preset === 'all_time') return filter;

  const start = new Date();
  if (preset === 'today') {
    start.setHours(0, 0, 0, 0);
  } else if (preset === 'last_7_days') {
    start.setDate(now.getDate() - 7);
  } else if (preset === 'last_30_days') {
    start.setDate(now.getDate() - 30);
  } else if (preset === 'this_month') {
    start.setDate(1);
    start.setHours(0, 0, 0, 0);
  } else if (preset === 'this_year') {
    start.setMonth(0, 1);
    start.setHours(0, 0, 0, 0);
  }

  filter[dateField] = { $gte: start, $lte: now };
  return filter;
};

/**
 * @desc    Get Sales Report
 * @route   GET /api/reports/sales
 * @access  Protected (Admin)
 */
const getSalesReport = async (req, res, next) => {
  try {
    const { datePreset, startDate, endDate, paymentMethod, paymentStatus } = req.query;

    const query = getDateRangeFilter(datePreset, startDate, endDate, 'saleDate');

    if (paymentMethod && paymentMethod !== 'all') {
      query.paymentMethod = paymentMethod;
    }
    if (paymentStatus && paymentStatus !== 'all') {
      query.paymentStatus = paymentStatus;
    }

    const sales = await Sale.find(query)
      .populate('soldBy', 'fullName email role')
      .populate('items.product', 'productName sku')
      .sort({ saleDate: -1 });

    let totalRevenue = 0;
    let totalItemsSold = 0;

    sales.forEach((sale) => {
      totalRevenue += sale.totalAmount || 0;
      if (sale.items) {
        sale.items.forEach((item) => {
          totalItemsSold += item.quantity || 0;
        });
      }
    });

    const averageOrderValue = sales.length > 0 ? totalRevenue / sales.length : 0;

    return sendSuccess(res, 'Sales report generated successfully', {
      summary: {
        totalSalesCount: sales.length,
        totalRevenue,
        totalItemsSold,
        averageOrderValue,
      },
      report: sales,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get Purchase Report
 * @route   GET /api/reports/purchases
 * @access  Protected (Admin)
 */
const getPurchaseReport = async (req, res, next) => {
  try {
    const { datePreset, startDate, endDate, supplier, paymentStatus } = req.query;

    const query = getDateRangeFilter(datePreset, startDate, endDate, 'purchaseDate');

    if (supplier && supplier !== 'all' && supplier.match(/^[0-9a-fA-F]{24}$/)) {
      query.supplier = supplier;
    }
    if (paymentStatus && paymentStatus !== 'all') {
      query.paymentStatus = paymentStatus;
    }

    const purchases = await Purchase.find(query)
      .populate('supplier', 'supplierName contactPerson phone email')
      .populate('purchasedBy', 'fullName email role')
      .populate('items.product', 'productName sku')
      .sort({ purchaseDate: -1 });

    let totalExpenditure = 0;
    let totalItemsPurchased = 0;

    purchases.forEach((p) => {
      totalExpenditure += p.totalAmount || 0;
      if (p.items) {
        p.items.forEach((item) => {
          totalItemsPurchased += item.quantity || 0;
        });
      }
    });

    return sendSuccess(res, 'Purchase report generated successfully', {
      summary: {
        totalPurchasesCount: purchases.length,
        totalExpenditure,
        totalItemsPurchased,
      },
      report: purchases,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get Inventory Audit Report
 * @route   GET /api/reports/inventory
 * @access  Protected (Admin)
 */
const getInventoryReport = async (req, res, next) => {
  try {
    const { category, supplier, stockStatus } = req.query;

    const query = {};

    if (category && category !== 'all' && category.match(/^[0-9a-fA-F]{24}$/)) {
      query.category = category;
    }

    if (supplier && supplier !== 'all' && supplier.match(/^[0-9a-fA-F]{24}$/)) {
      query.supplier = supplier;
    }

    const products = await Product.find(query)
      .populate('category', 'categoryName')
      .populate('supplier', 'supplierName')
      .sort({ stockQuantity: 1 });

    let totalInventoryValue = 0;
    let totalSellingValue = 0;
    let lowStockCount = 0;
    let outOfStockCount = 0;

    let filteredProducts = products.map((prod) => {
      const invValue = (prod.stockQuantity || 0) * (prod.purchasePrice || 0);
      const sellValue = (prod.stockQuantity || 0) * (prod.sellingPrice || 0);
      totalInventoryValue += invValue;
      totalSellingValue += sellValue;

      const isOutOfStock = prod.stockQuantity === 0;
      const isLowStock = prod.stockQuantity > 0 && prod.stockQuantity <= prod.minimumStock;

      if (isOutOfStock) outOfStockCount++;
      if (isLowStock) lowStockCount++;

      return {
        ...prod.toObject(),
        inventoryValue: invValue,
        potentialSalesValue: sellValue,
        stockStatus: isOutOfStock ? 'out_of_stock' : isLowStock ? 'low_stock' : 'in_stock',
      };
    });

    if (stockStatus && stockStatus !== 'all') {
      filteredProducts = filteredProducts.filter((p) => p.stockStatus === stockStatus);
    }

    return sendSuccess(res, 'Inventory report generated successfully', {
      summary: {
        totalProductsCount: products.length,
        totalInventoryValue,
        totalSellingValue,
        lowStockCount,
        outOfStockCount,
      },
      report: filteredProducts,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get Profit & Loss Financial Report
 * @route   GET /api/reports/profit
 * @access  Protected (Admin)
 */
const getProfitReport = async (req, res, next) => {
  try {
    const { datePreset, startDate, endDate } = req.query;

    const saleQuery = getDateRangeFilter(datePreset, startDate, endDate, 'saleDate');
    const sales = await Sale.find(saleQuery).populate('items.product', 'productName purchasePrice sellingPrice');

    let totalRevenue = 0;
    let totalCostOfGoodsSold = 0;

    const productMargins = {};

    sales.forEach((sale) => {
      totalRevenue += sale.totalAmount || 0;

      if (sale.items) {
        sale.items.forEach((item) => {
          const qty = item.quantity || 0;
          const sellPrice = item.sellingPrice || 0;
          const costPrice = item.product?.purchasePrice || 0;

          const itemRevenue = qty * sellPrice;
          const itemCost = qty * costPrice;
          totalCostOfGoodsSold += itemCost;

          const prodId = item.product?._id?.toString() || 'unknown';
          const prodName = item.product?.productName || 'General Product';

          if (!productMargins[prodId]) {
            productMargins[prodId] = {
              productName: prodName,
              unitsSold: 0,
              revenue: 0,
              cost: 0,
              grossProfit: 0,
            };
          }

          productMargins[prodId].unitsSold += qty;
          productMargins[prodId].revenue += itemRevenue;
          productMargins[prodId].cost += itemCost;
          productMargins[prodId].grossProfit += itemRevenue - itemCost;
        });
      }
    });

    const grossProfit = totalRevenue - totalCostOfGoodsSold;
    const profitMarginPercentage = totalRevenue > 0 ? (grossProfit / totalRevenue) * 100 : 0;

    return sendSuccess(res, 'Profit & Loss report generated successfully', {
      summary: {
        totalRevenue,
        totalCostOfGoodsSold,
        grossProfit,
        profitMarginPercentage,
      },
      report: Object.values(productMargins),
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get Product Performance Report (Best Sellers & Slow Moving)
 * @route   GET /api/reports/product-performance
 * @access  Protected (Admin)
 */
const getProductPerformanceReport = async (req, res, next) => {
  try {
    const { datePreset, startDate, endDate } = req.query;

    const saleQuery = getDateRangeFilter(datePreset, startDate, endDate, 'saleDate');
    const sales = await Sale.find(saleQuery).populate('items.product', 'productName sku stockQuantity purchasePrice');

    const productMap = {};

    sales.forEach((sale) => {
      if (sale.items) {
        sale.items.forEach((item) => {
          if (!item.product) return;
          const prodId = item.product._id.toString();

          if (!productMap[prodId]) {
            productMap[prodId] = {
              _id: prodId,
              productName: item.product.productName,
              sku: item.product.sku,
              unitsSold: 0,
              revenue: 0,
              cost: 0,
              profit: 0,
              remainingStock: item.product.stockQuantity || 0,
            };
          }

          const qty = item.quantity || 0;
          const sellPrice = item.sellingPrice || 0;
          const costPrice = item.product.purchasePrice || 0;

          productMap[prodId].unitsSold += qty;
          productMap[prodId].revenue += qty * sellPrice;
          productMap[prodId].cost += qty * costPrice;
          productMap[prodId].profit += qty * (sellPrice - costPrice);
        });
      }
    });

    const report = Object.values(productMap).sort((a, b) => b.unitsSold - a.unitsSold);

    const bestSellers = report.slice(0, 5);
    const slowMoving = report.slice(-5).reverse();

    return sendSuccess(res, 'Product performance report generated successfully', {
      summary: {
        totalProductsSoldTypes: report.length,
        bestSellers,
        slowMoving,
      },
      report,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get Supplier Audit Report
 * @route   GET /api/reports/supplier-performance
 * @access  Protected (Admin)
 */
const getSupplierReport = async (req, res, next) => {
  try {
    const suppliers = await Supplier.find().sort({ supplierName: 1 });

    const supplierIds = suppliers.map((sup) => sup._id);

    const [productCounts, purchaseMetrics] = await Promise.all([
      Product.aggregate([
        { $match: { supplier: { $in: supplierIds } } },
        { $group: { _id: '$supplier', count: { $sum: 1 } } },
      ]),
      Purchase.aggregate([
        { $match: { supplier: { $in: supplierIds } } },
        {
          $group: {
            _id: '$supplier',
            purchaseCount: { $sum: 1 },
            totalSpent: { $sum: '$totalAmount' },
          },
        },
      ]),
    ]);

    const prodCountMap = {};
    productCounts.forEach((item) => {
      prodCountMap[item._id.toString()] = item.count;
    });

    const purchaseMap = {};
    purchaseMetrics.forEach((item) => {
      purchaseMap[item._id.toString()] = {
        count: item.purchaseCount,
        spent: item.totalSpent,
      };
    });

    let totalExpenditureAcrossSuppliers = 0;

    const report = suppliers.map((sup) => {
      const pMetrics = purchaseMap[sup._id.toString()] || { count: 0, spent: 0 };
      totalExpenditureAcrossSuppliers += pMetrics.spent;

      return {
        ...sup.toObject(),
        productsSuppliedCount: prodCountMap[sup._id.toString()] || 0,
        purchaseCount: pMetrics.count,
        totalPurchasesAmount: pMetrics.spent,
      };
    });

    return sendSuccess(res, 'Supplier report generated successfully', {
      summary: {
        totalSuppliersCount: suppliers.length,
        totalExpenditureAcrossSuppliers,
      },
      report,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Export Report Data to CSV Stream
 * @route   GET /api/reports/export
 * @access  Protected (Admin)
 */
const exportReport = async (req, res, next) => {
  try {
    const { reportType, format } = req.query;

    let filename = `inventiq_${reportType || 'sales'}_report_${Date.now()}.csv`;
    let csvData = '';

    if (reportType === 'sales') {
      const sales = await Sale.find()
        .populate('soldBy', 'fullName')
        .populate('items.product', 'productName')
        .sort({ saleDate: -1 });

      csvData = 'Invoice Number,Sale Date,Sold By,Items Count,Total Amount,Payment Method,Payment Status\n';
      sales.forEach((s) => {
        csvData += `"${s.invoiceNumber}","${new Date(s.saleDate).toLocaleDateString()}","${s.soldBy?.fullName || 'N/A'}",${s.items?.length || 0},${s.totalAmount},"${s.paymentMethod}","${s.paymentStatus}"\n`;
      });
    } else if (reportType === 'purchases') {
      const purchases = await Purchase.find()
        .populate('supplier', 'supplierName')
        .populate('purchasedBy', 'fullName')
        .sort({ purchaseDate: -1 });

      csvData = 'Invoice Number,Supplier,Purchase Date,Purchased By,Items Count,Total Amount,Payment Status\n';
      purchases.forEach((p) => {
        csvData += `"${p.invoiceNumber}","${p.supplier?.supplierName || 'N/A'}","${new Date(p.purchaseDate).toLocaleDateString()}","${p.purchasedBy?.fullName || 'N/A'}",${p.items?.length || 0},${p.totalAmount},"${p.paymentStatus}"\n`;
      });
    } else if (reportType === 'inventory') {
      const products = await Product.find().populate('category', 'categoryName').populate('supplier', 'supplierName');

      csvData = 'Product Name,SKU,Category,Supplier,Current Stock,Min Stock,Purchase Price,Selling Price,Stock Value\n';
      products.forEach((p) => {
        const val = (p.stockQuantity || 0) * (p.purchasePrice || 0);
        csvData += `"${p.productName}","${p.sku}","${p.category?.categoryName || 'N/A'}","${p.supplier?.supplierName || 'N/A'}",${p.stockQuantity},${p.minimumStock},${p.purchasePrice},${p.sellingPrice},${val}\n`;
      });
    } else {
      csvData = 'Report Type,Generated At\n';
      csvData += `"${reportType || 'General'}","${new Date().toISOString()}"\n`;
    }

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.status(200).send(csvData);
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getSalesReport,
  getPurchaseReport,
  getInventoryReport,
  getProfitReport,
  getProductPerformanceReport,
  getSupplierReport,
  exportReport,
};
