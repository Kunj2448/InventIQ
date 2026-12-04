const Sale = require('../models/Sale');
const Purchase = require('../models/Purchase');
const Product = require('../models/Product');
const Supplier = require('../models/Supplier');
const Category = require('../models/Category');
const { sendSuccess, sendError } = require('../utils/apiResponse');
const { escapeCsvCell } = require('../middleware/securityMiddleware');
const { getStartOfDayInTimeZone, resolveDashboardDateRange, SUPPORTED_DASHBOARD_PRESETS } = require('../utils/queryHelpers');
const {
  roundMoney,
  multiplyMoney,
  sumMoney,
  calculateGrossMarginPct,
} = require('../utils/money');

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

  if (SUPPORTED_DASHBOARD_PRESETS.includes(preset) && preset !== 'custom') {
    const resolved = resolveDashboardDateRange({ preset, timeZone: 'Asia/Kolkata' });
    filter[dateField] = { $gte: resolved.startDate, $lte: resolved.endDate };
    return filter;
  }

  let start = new Date();
  if (preset === 'today') {
    start = getStartOfDayInTimeZone(now, 'Asia/Kolkata');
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

    const query = {
      ...getDateRangeFilter(datePreset, startDate, endDate, 'saleDate'),
      status: { $ne: 'cancelled' },
    };

    if (paymentMethod && paymentMethod !== 'all') {
      query.paymentMethod = paymentMethod;
    }
    if (paymentStatus && paymentStatus !== 'all') {
      query.paymentStatus = paymentStatus;
    }

    const [sales, aggResult] = await Promise.all([
      Sale.find(query)
        .populate('soldBy', 'fullName email role')
        .populate('items.product', 'productName sku status')
        .sort({ saleDate: -1 })
        .lean(),
      Sale.aggregate([
        { $match: query },
        {
          $group: {
            _id: null,
            totalSalesCount: { $sum: 1 },
            totalRevenue: { $sum: '$totalAmount' },
            totalGrossSales: { $sum: { $ifNull: ['$grossAmount', '$totalAmount'] } },
            totalDiscounts: { $sum: { $ifNull: ['$discountAmount', 0] } },
            totalTaxCollected: { $sum: { $ifNull: ['$taxAmount', 0] } },
            totalItemsSold: { $sum: { $sum: '$items.quantity' } },
          },
        },
      ]),
    ]);

    const agg = aggResult[0] || {
      totalSalesCount: 0,
      totalRevenue: 0,
      totalGrossSales: 0,
      totalDiscounts: 0,
      totalTaxCollected: 0,
      totalItemsSold: 0,
    };

    const totalRevenue = roundMoney(agg.totalRevenue);
    const averageOrderValue =
      agg.totalSalesCount > 0 ? roundMoney(totalRevenue / agg.totalSalesCount) : 0;

    return sendSuccess(res, 'Sales report generated successfully', {
      summary: {
        totalSalesCount: agg.totalSalesCount,
        totalRevenue,
        totalGrossSales: roundMoney(agg.totalGrossSales),
        totalDiscounts: roundMoney(agg.totalDiscounts),
        totalTaxCollected: roundMoney(agg.totalTaxCollected),
        totalItemsSold: agg.totalItemsSold,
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

    const query = {
      ...getDateRangeFilter(datePreset, startDate, endDate, 'purchaseDate'),
      status: { $ne: 'cancelled' },
    };

    if (supplier && supplier !== 'all' && supplier.match(/^[0-9a-fA-F]{24}$/)) {
      query.supplier = supplier;
    }
    if (paymentStatus && paymentStatus !== 'all') {
      query.paymentStatus = paymentStatus;
    }

    const purchases = await Purchase.find(query)
      .populate('supplier', 'supplierName contactPerson phone email')
      .populate('purchasedBy', 'fullName email role')
      .populate('items.product', 'productName sku status')
      .sort({ purchaseDate: -1 })
      .lean();

    let totalExpenditure = 0;
    let totalItemsPurchased = 0;

    purchases.forEach((p) => {
      totalExpenditure = sumMoney([totalExpenditure, p.totalAmount || 0]);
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

    const query = {
      $or: [{ status: 'active', isActive: true }, { stockQuantity: { $gt: 0 } }],
    };

    if (category && category !== 'all' && category.match(/^[0-9a-fA-F]{24}$/)) {
      query.category = category;
    }

    if (supplier && supplier !== 'all' && supplier.match(/^[0-9a-fA-F]{24}$/)) {
      query.supplier = supplier;
    }

    const products = await Product.find(query)
      .populate('category', 'categoryName')
      .populate('supplier', 'supplierName')
      .sort({ stockQuantity: 1 })
      .lean();

    let totalInventoryValue = 0;
    let totalSellingValue = 0;
    let lowStockCount = 0;
    let outOfStockCount = 0;

    let filteredProducts = products.map((prod) => {
      const invValue = multiplyMoney(prod.purchasePrice || 0, prod.stockQuantity || 0);
      const sellValue = multiplyMoney(prod.sellingPrice || 0, prod.stockQuantity || 0);
      totalInventoryValue = sumMoney([totalInventoryValue, invValue]);
      totalSellingValue = sumMoney([totalSellingValue, sellValue]);

      const isOutOfStock = prod.stockQuantity === 0;
      const isLowStock = prod.stockQuantity > 0 && prod.stockQuantity <= prod.minimumStock;

      if (isOutOfStock) outOfStockCount++;
      if (isLowStock) lowStockCount++;

      return {
        ...prod,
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

    const saleQuery = {
      ...getDateRangeFilter(datePreset, startDate, endDate, 'saleDate'),
      status: { $ne: 'cancelled' },
    };
    const sales = await Sale.find(saleQuery)
      .populate('items.product', 'productName sku status')
      .lean();

    let totalRevenue = 0;
    let totalNetSalesExclTax = 0;
    let verifiedRevenue = 0;
    let totalCostOfGoodsSold = 0;
    let unverifiedItemsCount = 0;

    const productMargins = {};

    sales.forEach((sale) => {
      const saleTax = sale.taxAmount || 0;
      const saleDiscount = sale.discountAmount || 0;
      const saleGross = sale.grossAmount || sale.totalAmount || 0;
      const saleNetExclTax = Math.max(0, roundMoney(saleGross - saleDiscount));

      totalRevenue = sumMoney([totalRevenue, sale.totalAmount || 0]);
      totalNetSalesExclTax = sumMoney([totalNetSalesExclTax, saleNetExclTax]);

      // Distribute discount proportionally if needed, or compute per-item revenue
      const items = sale.items || [];
      items.forEach((item) => {
        const qty = item.quantity || 0;
        const sellPrice = item.sellingPrice || 0;
        const itemRevenue = item.subtotal !== undefined ? roundMoney(item.subtotal) : multiplyMoney(sellPrice, qty);

        const hasStoredCost =
          item.costStatus !== 'unavailable' &&
          item.costPrice !== null &&
          item.costPrice !== undefined &&
          Number.isFinite(Number(item.costPrice));

        const prodId = item.product?._id?.toString() || item.skuSnapshot || item.productNameSnapshot || 'unknown';
        const prodName = item.product?.productName || item.productNameSnapshot || 'Archived/Deleted Product';

        if (!productMargins[prodId]) {
          productMargins[prodId] = {
            productName: prodName,
            unitsSold: 0,
            revenue: 0,
            cost: 0,
            grossProfit: 0,
            hasUnverifiedCost: false,
          };
        }

        productMargins[prodId].unitsSold += qty;
        productMargins[prodId].revenue = sumMoney([productMargins[prodId].revenue, itemRevenue]);

        if (hasStoredCost) {
          const itemCost =
            item.cogs !== null && item.cogs !== undefined
              ? roundMoney(item.cogs)
              : multiplyMoney(item.costPrice, qty);
          totalCostOfGoodsSold = sumMoney([totalCostOfGoodsSold, itemCost]);
          verifiedRevenue = sumMoney([verifiedRevenue, itemRevenue]);

          if (!productMargins[prodId].hasUnverifiedCost) {
            productMargins[prodId].cost = sumMoney([productMargins[prodId].cost, itemCost]);
            productMargins[prodId].grossProfit = roundMoney(
              productMargins[prodId].revenue - productMargins[prodId].cost
            );
          }
        } else {
          unverifiedItemsCount += 1;
          productMargins[prodId].hasUnverifiedCost = true;
          productMargins[prodId].cost = null;
          productMargins[prodId].grossProfit = null;
        }
      });
    });

    const hasUnverifiedCost = unverifiedItemsCount > 0;
    const grossProfit = hasUnverifiedCost
      ? null
      : roundMoney(totalNetSalesExclTax - totalCostOfGoodsSold);
    const profitMarginPercentage = hasUnverifiedCost
      ? null
      : calculateGrossMarginPct(grossProfit, totalNetSalesExclTax);

    return sendSuccess(res, 'Profit & Loss report generated successfully', {
      summary: {
        totalRevenue,
        netSalesExclTax: totalNetSalesExclTax,
        totalCostOfGoodsSold: hasUnverifiedCost ? null : totalCostOfGoodsSold,
        grossProfit,
        profitMarginPercentage,
        hasUnverifiedCost,
        unverifiedItemsCount,
        verifiedCostOfGoodsSold: totalCostOfGoodsSold,
        verifiedRevenue,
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

    const saleQuery = {
      ...getDateRangeFilter(datePreset, startDate, endDate, 'saleDate'),
      status: { $ne: 'cancelled' },
    };
    const sales = await Sale.find(saleQuery)
      .populate('items.product', 'productName sku stockQuantity status')
      .lean();

    const productMap = {};

    sales.forEach((sale) => {
      if (sale.items) {
        sale.items.forEach((item) => {
          const prodId = item.product?._id?.toString() || item.skuSnapshot || item.productNameSnapshot;
          if (!prodId) return;

          if (!productMap[prodId]) {
            productMap[prodId] = {
              _id: prodId,
              productName: item.product?.productName || item.productNameSnapshot || 'Unknown Product',
              sku: item.product?.sku || item.skuSnapshot || '',
              unitsSold: 0,
              revenue: 0,
              cost: 0,
              profit: 0,
              hasUnverifiedCost: false,
              remainingStock: item.product?.stockQuantity || 0,
            };
          }

          const qty = item.quantity || 0;
          const sellPrice = item.sellingPrice || 0;
          const itemRevenue = multiplyMoney(sellPrice, qty);

          productMap[prodId].unitsSold += qty;
          productMap[prodId].revenue = sumMoney([productMap[prodId].revenue, itemRevenue]);

          const hasStoredCost =
            item.costStatus !== 'unavailable' &&
            item.costPrice !== null &&
            item.costPrice !== undefined &&
            Number.isFinite(Number(item.costPrice));

          if (hasStoredCost) {
            const itemCost = multiplyMoney(item.costPrice, qty);
            if (!productMap[prodId].hasUnverifiedCost) {
              productMap[prodId].cost = sumMoney([productMap[prodId].cost, itemCost]);
              productMap[prodId].profit = roundMoney(
                productMap[prodId].revenue - productMap[prodId].cost
              );
            }
          } else {
            productMap[prodId].hasUnverifiedCost = true;
            productMap[prodId].cost = null;
            productMap[prodId].profit = null;
          }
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
        { $match: { supplier: { $in: supplierIds }, status: { $ne: 'cancelled' } } },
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
    const {
      reportType,
      datePreset,
      startDate,
      endDate,
      supplier,
      category,
      paymentMethod,
      paymentStatus,
    } = req.query;

    let filename = `inventiq_${reportType || 'sales'}_report_${Date.now()}.csv`;
    let csvData = '';

    if (reportType === 'sales') {
      const salesQuery = {
        ...getDateRangeFilter(datePreset, startDate, endDate, 'saleDate'),
        status: { $ne: 'cancelled' },
      };
      if (paymentMethod && paymentMethod !== 'all') salesQuery.paymentMethod = paymentMethod;
      if (paymentStatus && paymentStatus !== 'all') salesQuery.paymentStatus = paymentStatus;

      const sales = await Sale.find(salesQuery)
        .populate('soldBy', 'fullName')
        .populate('items.product', 'productName')
        .sort({ saleDate: -1 })
        .lean();

      csvData = 'Invoice Number,Sale Date,Sold By,Items Count,Total Amount,Payment Method,Payment Status\n';
      sales.forEach((s) => {
        csvData += [
          escapeCsvCell(s.invoiceNumber),
          escapeCsvCell(new Date(s.saleDate).toLocaleDateString()),
          escapeCsvCell(s.soldBy?.fullName || 'N/A'),
          s.items?.length || 0,
          s.totalAmount || 0,
          escapeCsvCell(s.paymentMethod),
          escapeCsvCell(s.paymentStatus),
        ].join(',') + '\n';
      });
    } else if (reportType === 'purchases') {
      const purchaseQuery = {
        ...getDateRangeFilter(datePreset, startDate, endDate, 'purchaseDate'),
        status: { $ne: 'cancelled' },
      };
      if (supplier && supplier !== 'all' && supplier.match(/^[0-9a-fA-F]{24}$/)) {
        purchaseQuery.supplier = supplier;
      }
      if (paymentStatus && paymentStatus !== 'all') purchaseQuery.paymentStatus = paymentStatus;

      const purchases = await Purchase.find(purchaseQuery)
        .populate('supplier', 'supplierName')
        .populate('purchasedBy', 'fullName')
        .sort({ purchaseDate: -1 })
        .lean();

      csvData = 'Invoice Number,Supplier,Purchase Date,Purchased By,Items Count,Total Amount,Payment Status\n';
      purchases.forEach((p) => {
        csvData += [
          escapeCsvCell(p.invoiceNumber),
          escapeCsvCell(p.supplier?.supplierName || 'N/A'),
          escapeCsvCell(new Date(p.purchaseDate).toLocaleDateString()),
          escapeCsvCell(p.purchasedBy?.fullName || 'N/A'),
          p.items?.length || 0,
          p.totalAmount || 0,
          escapeCsvCell(p.paymentStatus),
        ].join(',') + '\n';
      });
    } else if (reportType === 'inventory') {
      const invQuery = {
        $or: [{ status: 'active', isActive: true }, { stockQuantity: { $gt: 0 } }],
      };
      if (category && category !== 'all' && category.match(/^[0-9a-fA-F]{24}$/)) {
        invQuery.category = category;
      }
      if (supplier && supplier !== 'all' && supplier.match(/^[0-9a-fA-F]{24}$/)) {
        invQuery.supplier = supplier;
      }

      const products = await Product.find(invQuery)
        .populate('category', 'categoryName')
        .populate('supplier', 'supplierName')
        .lean();

      csvData = 'Product Name,SKU,Category,Supplier,Current Stock,Min Stock,Purchase Price,Selling Price,Stock Value\n';
      products.forEach((p) => {
        const val = (p.stockQuantity || 0) * (p.purchasePrice || 0);
        csvData += [
          escapeCsvCell(p.productName),
          escapeCsvCell(p.sku),
          escapeCsvCell(p.category?.categoryName || 'N/A'),
          escapeCsvCell(p.supplier?.supplierName || 'N/A'),
          p.stockQuantity || 0,
          p.minimumStock || 0,
          p.purchasePrice || 0,
          p.sellingPrice || 0,
          val,
        ].join(',') + '\n';
      });
    } else {
      csvData = 'Report Type,Generated At\n';
      csvData += `${escapeCsvCell(reportType || 'General')},${escapeCsvCell(new Date().toISOString())}\n`;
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
