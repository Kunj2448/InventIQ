const Sale = require('../models/Sale');
const Purchase = require('../models/Purchase');
const Product = require('../models/Product');
const Supplier = require('../models/Supplier');
const Category = require('../models/Category');
const Setting = require('../models/Setting');
const { sendSuccess, sendError } = require('../utils/apiResponse');
const { escapeCsvCell, parsePagination } = require('../middleware/securityMiddleware');
const { generateXlsxBuffer } = require('../utils/xlsxExport');
const {
  getDatePartsInTimeZone,
  getZonedDayStartUtc,
  addCalendarDays,
  resolveDashboardDateRange,
  SUPPORTED_DASHBOARD_PRESETS,
} = require('../utils/queryHelpers');
const {
  roundMoney,
  multiplyMoney,
  sumMoney,
  calculateGrossMarginPct,
} = require('../utils/money');
const { resolveLegacyCompanyId } = require('../utils/legacyTenantBridge');
const { toObjectId } = require('../utils/tenantRepository');
const { getRequestTenantContext } = require('../utils/tenantAuthorization');

async function resolveScopedCompanyId(req) {
  return (
    req.companyId ||
    req.tenantContext?.companyId ||
    (await resolveLegacyCompanyId({ allowAutoTestCompany: true }))
  );
}

async function resolveCompanyTimeZone(companyId) {
  if (!companyId) return 'Asia/Kolkata';
  const settings = await Setting.findOne({ companyId }).select('timeZone').lean();
  return settings?.timeZone || 'Asia/Kolkata';
}

function formatDateInTimeZone(dateValue, timeZone = 'Asia/Kolkata') {
  const d = new Date(dateValue);
  if (Number.isNaN(d.getTime())) return '';
  const parts = getDatePartsInTimeZone(d, timeZone);
  return `${parts.year}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`;
}

const MAX_EXPORT_ROWS = 5000;
const MAX_EXPORT_RANGE_DAYS = 366;
const ALLOWED_EXPORT_REPORT_TYPES = [
  'sales',
  'purchases',
  'inventory',
  'profit',
  'product',
  'product-performance',
  'supplier',
  'supplier-performance',
];
const ADMIN_ONLY_EXPORT_TYPES = ['profit', 'purchases', 'supplier', 'supplier-performance'];

// Helper to parse date filters consistently in Asia/Kolkata timezone
const getDateRangeFilter = (preset, startDate, endDate, dateField = 'createdAt', timeZone = 'Asia/Kolkata') => {
  const filter = {};

  if (startDate || endDate) {
    const now = new Date();
    const sDate = startDate ? new Date(startDate) : null;
    const eDate = endDate ? new Date(endDate) : null;
    const rangeObj = {};
    if (sDate && !Number.isNaN(sDate.getTime())) {
      const sParts = getDatePartsInTimeZone(sDate, timeZone);
      rangeObj.$gte = getZonedDayStartUtc(sParts.year, sParts.month, sParts.day, timeZone);
    }
    if (eDate && !Number.isNaN(eDate.getTime())) {
      const eParts = getDatePartsInTimeZone(eDate, timeZone);
      const eNext = addCalendarDays(eParts.year, eParts.month, eParts.day, 1);
      rangeObj.$lte = new Date(getZonedDayStartUtc(eNext.year, eNext.month, eNext.day, timeZone).getTime() - 1);
    }
    if (Object.keys(rangeObj).length > 0) filter[dateField] = rangeObj;
    return filter;
  }

  if (!preset || preset === 'all_time' || preset === 'custom') return filter;

  const normalizedPreset =
    preset === 'last_7_days' || preset === '7d'
      ? '7days'
      : preset === 'last_30_days' || preset === '30d'
      ? '30days'
      : preset;

  if (SUPPORTED_DASHBOARD_PRESETS.includes(normalizedPreset)) {
    const resolved = resolveDashboardDateRange({ preset: normalizedPreset, timeZone });
    filter[dateField] = { $gte: resolved.startDate, $lte: resolved.endDate };
    return filter;
  }

  if (normalizedPreset === 'this_year') {
    const now = new Date();
    const parts = getDatePartsInTimeZone(now, timeZone);
    const tomorrow = addCalendarDays(parts.year, parts.month, parts.day, 1);
    filter[dateField] = {
      $gte: getZonedDayStartUtc(parts.year, 1, 1, timeZone),
      $lte: new Date(getZonedDayStartUtc(tomorrow.year, tomorrow.month, tomorrow.day, timeZone).getTime() - 1),
    };
    return filter;
  }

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
    const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 25, maxLimit: 100 });
    const companyId = await resolveScopedCompanyId(req);
    const companyOid = toObjectId(companyId);
    const timeZone = await resolveCompanyTimeZone(companyId);

    const query = {
      companyId: companyOid,
      ...getDateRangeFilter(datePreset, startDate, endDate, 'saleDate', timeZone),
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
        .sort({ saleDate: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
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
    const totalCount = agg.totalSalesCount;

    return sendSuccess(res, 'Sales report generated successfully', {
      summary: {
        totalSalesCount: totalCount,
        totalRevenue,
        totalGrossSales: roundMoney(agg.totalGrossSales),
        totalDiscounts: roundMoney(agg.totalDiscounts),
        totalTaxCollected: roundMoney(agg.totalTaxCollected),
        totalItemsSold: agg.totalItemsSold,
        averageOrderValue,
      },
      report: sales,
      pagination: {
        page,
        limit,
        totalCount,
        totalPages: Math.max(1, Math.ceil(totalCount / limit)),
      },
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
    const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 25, maxLimit: 100 });
    const mongoose = require('mongoose');
    const companyId = await resolveScopedCompanyId(req);
    const companyOid = toObjectId(companyId);
    const timeZone = await resolveCompanyTimeZone(companyId);

    const query = {
      companyId: companyOid,
      ...getDateRangeFilter(datePreset, startDate, endDate, 'purchaseDate', timeZone),
      status: { $ne: 'cancelled' },
    };

    if (supplier && supplier !== 'all' && supplier.match(/^[0-9a-fA-F]{24}$/)) {
      query.supplier = new mongoose.Types.ObjectId(supplier);
    }
    if (paymentStatus && paymentStatus !== 'all') {
      query.paymentStatus = paymentStatus;
    }

    const [purchases, aggResult] = await Promise.all([
      Purchase.find(query)
        .populate('supplier', 'supplierName contactPerson phone email')
        .populate('purchasedBy', 'fullName email role')
        .populate('items.product', 'productName sku status')
        .sort({ purchaseDate: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Purchase.aggregate([
        { $match: query },
        {
          $group: {
            _id: null,
            totalPurchasesCount: { $sum: 1 },
            totalExpenditure: { $sum: { $ifNull: ['$totalAmount', 0] } },
            totalItemsPurchased: { $sum: { $sum: '$items.quantity' } },
          },
        },
      ]),
    ]);

    const agg = aggResult[0] || {
      totalPurchasesCount: 0,
      totalExpenditure: 0,
      totalItemsPurchased: 0,
    };
    const totalCount = agg.totalPurchasesCount;

    return sendSuccess(res, 'Purchase report generated successfully', {
      summary: {
        totalPurchasesCount: totalCount,
        totalExpenditure: roundMoney(agg.totalExpenditure),
        totalItemsPurchased: agg.totalItemsPurchased,
      },
      report: purchases,
      pagination: {
        page,
        limit,
        totalCount,
        totalPages: Math.max(1, Math.ceil(totalCount / limit)),
      },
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
    const companyId = await resolveScopedCompanyId(req);

    const query = {
      companyId,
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

    const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 25, maxLimit: 100 });
    const totalCount = filteredProducts.length;
    const pagedProducts = filteredProducts.slice(skip, skip + limit);

    return sendSuccess(res, 'Inventory report generated successfully', {
      summary: {
        totalProductsCount: products.length,
        totalInventoryValue,
        totalSellingValue,
        lowStockCount,
        outOfStockCount,
      },
      report: pagedProducts,
      pagination: {
        page,
        limit,
        totalCount,
        totalPages: Math.max(1, Math.ceil(totalCount / limit)),
      },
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
    const companyId = await resolveScopedCompanyId(req);
    const timeZone = await resolveCompanyTimeZone(companyId);

    const saleQuery = {
      companyId,
      ...getDateRangeFilter(datePreset, startDate, endDate, 'saleDate', timeZone),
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

    const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 25, maxLimit: 100 });
    const allMargins = Object.values(productMargins);
    const totalCount = allMargins.length;
    const pagedMargins = allMargins.slice(skip, skip + limit);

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
      report: pagedMargins,
      pagination: {
        page,
        limit,
        totalCount,
        totalPages: Math.max(1, Math.ceil(totalCount / limit)),
      },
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
    const companyId = await resolveScopedCompanyId(req);
    const timeZone = await resolveCompanyTimeZone(companyId);

    const saleQuery = {
      companyId,
      ...getDateRangeFilter(datePreset, startDate, endDate, 'saleDate', timeZone),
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

    const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 25, maxLimit: 100 });
    const totalCount = report.length;
    const pagedReport = report.slice(skip, skip + limit);

    const bestSellers = report.slice(0, 5);
    const slowMoving = report.slice(-5).reverse();

    return sendSuccess(res, 'Product performance report generated successfully', {
      summary: {
        totalProductsSoldTypes: report.length,
        bestSellers,
        slowMoving,
      },
      report: pagedReport,
      pagination: {
        page,
        limit,
        totalCount,
        totalPages: Math.max(1, Math.ceil(totalCount / limit)),
      },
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
    const companyId = await resolveScopedCompanyId(req);
    const companyOid = toObjectId(companyId);
    const suppliers = await Supplier.find({ companyId }).sort({ supplierName: 1 });

    const supplierIds = suppliers.map((sup) => sup._id);

    const [productCounts, purchaseMetrics] = await Promise.all([
      Product.aggregate([
        { $match: { companyId: companyOid, supplier: { $in: supplierIds } } },
        { $group: { _id: '$supplier', count: { $sum: 1 } } },
      ]),
      Purchase.aggregate([
        { $match: { companyId: companyOid, supplier: { $in: supplierIds }, status: { $ne: 'cancelled' } } },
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

    const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 25, maxLimit: 100 });
    const totalCount = report.length;
    const pagedSuppliers = report.slice(skip, skip + limit);

    return sendSuccess(res, 'Supplier report generated successfully', {
      summary: {
        totalSuppliersCount: suppliers.length,
        totalExpenditureAcrossSuppliers,
      },
      report: pagedSuppliers,
      pagination: {
        page,
        limit,
        totalCount,
        totalPages: Math.max(1, Math.ceil(totalCount / limit)),
      },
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
    const companyId = await resolveScopedCompanyId(req);
    const { isCompanyAdmin: isAdmin } = getRequestTenantContext(req);
    const rawQuery = req.query || {};

    const queryFields = [
      'reportType',
      'format',
      'datePreset',
      'startDate',
      'endDate',
      'supplier',
      'category',
      'stockStatus',
      'paymentMethod',
      'paymentStatus',
    ];
    for (const field of queryFields) {
      if (Array.isArray(rawQuery[field])) {
        return sendError(res, `Invalid array parameter for ${field}`, 400, null, 'INVALID_EXPORT_QUERY');
      }
    }

    const reportType = rawQuery.reportType !== undefined ? String(rawQuery.reportType) : 'sales';
    if (!ALLOWED_EXPORT_REPORT_TYPES.includes(reportType)) {
      return sendError(res, 'Invalid report type requested', 400, null, 'INVALID_REPORT_TYPE');
    }

    const format = rawQuery.format !== undefined ? String(rawQuery.format).toLowerCase() : 'csv';
    if (!['csv', 'excel', 'xlsx'].includes(format)) {
      return sendError(res, 'Invalid export format requested', 400, null, 'INVALID_EXPORT_FORMAT');
    }

    if (!isAdmin && ADMIN_ONLY_EXPORT_TYPES.includes(reportType)) {
      return sendError(res, 'Access denied. Financial report exports require Company Admin privileges.', 403, null, 'FORBIDDEN');
    }

    const datePreset = rawQuery.datePreset ? String(rawQuery.datePreset) : undefined;
    const startDate = rawQuery.startDate ? String(rawQuery.startDate) : undefined;
    const endDate = rawQuery.endDate ? String(rawQuery.endDate) : undefined;
    const supplier = rawQuery.supplier ? String(rawQuery.supplier) : undefined;
    const category = rawQuery.category ? String(rawQuery.category) : undefined;
    const stockStatus = rawQuery.stockStatus ? String(rawQuery.stockStatus) : undefined;
    const paymentMethod = rawQuery.paymentMethod ? String(rawQuery.paymentMethod) : undefined;
    const paymentStatus = rawQuery.paymentStatus ? String(rawQuery.paymentStatus) : undefined;

    if (startDate || endDate) {
      const sParsed = startDate ? new Date(startDate) : null;
      const eParsed = endDate ? new Date(endDate) : null;
      if ((startDate && Number.isNaN(sParsed.getTime())) || (endDate && Number.isNaN(eParsed.getTime()))) {
        return sendError(res, 'Invalid startDate or endDate parameter', 400, null, 'INVALID_DATE_RANGE');
      }
      if (sParsed && eParsed) {
        if (sParsed > eParsed) {
          return sendError(res, 'startDate cannot be after endDate', 400, null, 'INVALID_DATE_RANGE');
        }
        const diffDays = (eParsed.getTime() - sParsed.getTime()) / (24 * 60 * 60 * 1000);
        if (diffDays > MAX_EXPORT_RANGE_DAYS) {
          return sendError(res, `Export date range cannot exceed ${MAX_EXPORT_RANGE_DAYS} days`, 400, null, 'DATE_RANGE_TOO_LARGE');
        }
      }
    }

    const timeZone = await resolveCompanyTimeZone(companyId);
    const safeType = reportType;

    let headers = [];
    let rows = [];

    if (safeType === 'sales') {
      const salesQuery = {
        companyId,
        ...getDateRangeFilter(datePreset, startDate, endDate, 'saleDate', timeZone),
        status: { $ne: 'cancelled' },
      };
      if (paymentMethod && paymentMethod !== 'all') salesQuery.paymentMethod = paymentMethod;
      if (paymentStatus && paymentStatus !== 'all') salesQuery.paymentStatus = paymentStatus;

      const sales = await Sale.find(salesQuery)
        .populate('soldBy', 'fullName')
        .sort({ saleDate: -1 })
        .lean();

      headers = ['Invoice Number', 'Sale Date', 'Cashier', 'Items Count', 'Total Payable', 'Payment Method', 'Payment Status'];
      rows = sales.map((s) => [
        s.invoiceNumber,
        formatDateInTimeZone(s.saleDate, timeZone),
        s.soldBy?.fullName || 'N/A',
        s.items?.length || 0,
        roundMoney(s.totalAmount || 0),
        s.paymentMethod || 'cash',
        s.paymentStatus || 'paid',
      ]);
    } else if (safeType === 'purchases') {
      const purchaseQuery = {
        companyId,
        ...getDateRangeFilter(datePreset, startDate, endDate, 'purchaseDate', timeZone),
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

      headers = ['Receipt Ref', 'Supplier', 'Receipt Date', 'Recorded By', 'Items Count', 'Total Payable', 'Payment Status'];
      rows = purchases.map((p) => [
        p.invoiceNumber,
        p.supplier?.supplierName || 'N/A',
        formatDateInTimeZone(p.purchaseDate, timeZone),
        p.purchasedBy?.fullName || 'N/A',
        p.items?.length || 0,
        roundMoney(p.totalAmount || 0),
        p.paymentStatus || 'paid',
      ]);
    } else if (safeType === 'inventory') {
      const invQuery = {
        companyId,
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

      const filtered = products.filter((p) => {
        const qty = Number(p.stockQuantity || 0);
        const min = Number(p.minimumStock || 0);
        const st = qty === 0 ? 'out_of_stock' : qty <= min ? 'low_stock' : 'in_stock';
        if (stockStatus && stockStatus !== 'all' && st !== stockStatus) return false;
        return true;
      });

      headers = isAdmin
        ? ['Product Name', 'SKU', 'Category', 'Supplier', 'Current Stock', 'Min Stock', 'Purchase Price', 'Selling Price', 'Stock Cost Value']
        : ['Product Name', 'SKU', 'Category', 'Supplier', 'Current Stock', 'Min Stock', 'Selling Price'];
      rows = filtered.map((p) =>
        isAdmin
          ? [
              p.productName,
              p.sku,
              p.category?.categoryName || 'N/A',
              p.supplier?.supplierName || 'N/A',
              p.stockQuantity || 0,
              p.minimumStock || 0,
              roundMoney(p.purchasePrice || 0),
              roundMoney(p.sellingPrice || 0),
              roundMoney(multiplyMoney(p.stockQuantity || 0, p.purchasePrice || 0)),
            ]
          : [
              p.productName,
              p.sku,
              p.category?.categoryName || 'N/A',
              p.supplier?.supplierName || 'N/A',
              p.stockQuantity || 0,
              p.minimumStock || 0,
              roundMoney(p.sellingPrice || 0),
            ]
      );
    } else if (safeType === 'profit') {
      const salesQuery = {
        companyId,
        ...getDateRangeFilter(datePreset, startDate, endDate, 'saleDate', timeZone),
        status: { $ne: 'cancelled' },
      };
      const sales = await Sale.find(salesQuery).populate('items.product', 'productName').lean();
      const map = new Map();
      for (const s of sales) {
        for (const item of s.items || []) {
          const name = item.productNameSnapshot || item.product?.productName || 'Product';
          const key = String(item.product?._id || name);
          const cur = map.get(key) || {
            name,
            units: 0,
            revenue: 0,
            cost: 0,
            profit: 0,
            hasUnverifiedCost: false,
          };
          const qty = Number(item.quantity || 0);
          const itemRevenue =
            item.subtotal !== undefined ? roundMoney(item.subtotal) : multiplyMoney(item.sellingPrice || 0, qty);
          cur.units += qty;
          cur.revenue = sumMoney([cur.revenue, itemRevenue]);

          const hasStoredCost =
            item.costStatus !== 'unavailable' &&
            item.costPrice !== null &&
            item.costPrice !== undefined &&
            Number.isFinite(Number(item.costPrice));

          if (hasStoredCost) {
            const itemCost =
              item.cogs !== null && item.cogs !== undefined
                ? roundMoney(item.cogs)
                : multiplyMoney(item.costPrice, qty);
            if (!cur.hasUnverifiedCost) {
              cur.cost = sumMoney([cur.cost, itemCost]);
              cur.profit = roundMoney(cur.revenue - cur.cost);
            }
          } else {
            cur.hasUnverifiedCost = true;
            cur.cost = null;
            cur.profit = null;
          }
          map.set(key, cur);
        }
      }
      headers = ['Product', 'Units Sold', 'Revenue (Pre-Disc)', 'COGS', 'Gross Profit (Pre-Disc)', 'Margin %', 'Cost Data Status'];
      rows = Array.from(map.values()).map((r) => [
        r.name,
        r.units,
        r.revenue,
        r.hasUnverifiedCost ? 'Unavailable' : r.cost,
        r.hasUnverifiedCost ? 'Unavailable' : r.profit,
        r.hasUnverifiedCost
          ? 'Unavailable'
          : r.revenue > 0
          ? calculateGrossMarginPct(r.profit, r.revenue)
          : 0,
        r.hasUnverifiedCost ? 'Unverified historical cost' : 'Verified',
      ]);
    } else if (safeType === 'product' || safeType === 'product-performance') {
      const salesQuery = {
        companyId,
        ...getDateRangeFilter(datePreset, startDate, endDate, 'saleDate', timeZone),
        status: { $ne: 'cancelled' },
      };
      const sales = await Sale.find(salesQuery).populate('items.product', 'productName sku stockQuantity').lean();
      const map = new Map();
      for (const s of sales) {
        for (const item of s.items || []) {
          const p = item.product || {};
          const key = String(p._id || item.productNameSnapshot || 'item');
          const cur = map.get(key) || {
            name: item.productNameSnapshot || p.productName || 'Product',
            sku: item.skuSnapshot || p.sku || '',
            units: 0,
            revenue: 0,
            profit: 0,
            hasUnverifiedCost: false,
            stock: p.stockQuantity ?? 0,
          };
          const qty = Number(item.quantity || 0);
          cur.units += qty;
          cur.revenue = sumMoney([cur.revenue, item.subtotal || 0]);

          const hasStoredCost =
            item.costStatus !== 'unavailable' &&
            item.costPrice !== null &&
            item.costPrice !== undefined &&
            Number.isFinite(Number(item.costPrice));
          if (hasStoredCost && !cur.hasUnverifiedCost) {
            cur.profit = sumMoney([cur.profit, item.grossProfit || 0]);
          } else {
            cur.hasUnverifiedCost = true;
            cur.profit = null;
          }
          map.set(key, cur);
        }
      }
      headers = isAdmin
        ? ['Product', 'SKU', 'Units Sold', 'Revenue (Pre-Disc)', 'Profit (Pre-Disc)', 'Remaining Stock']
        : ['Product', 'SKU', 'Units Sold', 'Revenue (Pre-Disc)', 'Remaining Stock'];
      rows = Array.from(map.values())
        .sort((a, b) => b.revenue - a.revenue)
        .map((r) =>
          isAdmin
            ? [r.name, r.sku, r.units, r.revenue, r.hasUnverifiedCost ? 'Unavailable' : r.profit, r.stock]
            : [r.name, r.sku, r.units, r.revenue, r.stock]
        );
    } else {
      const suppliers = await Supplier.find({ companyId }).lean();
      const purchases = await Purchase.find({ companyId, status: { $ne: 'cancelled' } }).lean();
      const spendMap = new Map();
      for (const pur of purchases) {
        const sid = String(pur.supplier || '');
        const cur = spendMap.get(sid) || { count: 0, total: 0 };
        cur.count += 1;
        cur.total = sumMoney([cur.total, pur.totalAmount || 0]);
        spendMap.set(sid, cur);
      }
      headers = ['Supplier', 'Contact', 'Phone', 'Email', 'Stock Receipts', 'Total Spend'];
      rows = suppliers.map((s) => {
        const stats = spendMap.get(String(s._id)) || { count: 0, total: 0 };
        return [s.supplierName, s.contactPerson || '', s.phone || '', s.email || '', stats.count, stats.total];
      });
    }

    const isTruncated = rows.length > MAX_EXPORT_ROWS;
    const boundedRows = rows.slice(0, MAX_EXPORT_ROWS);
    res.setHeader('X-Export-Limit', String(MAX_EXPORT_ROWS));
    res.setHeader('X-Export-Truncated', isTruncated ? 'true' : 'false');
    const isExcel = format === 'excel' || format === 'xlsx';
    if (isExcel) {
      const buffer = generateXlsxBuffer({
        sheetName: safeType,
        headers,
        rows: boundedRows,
      });
      const filename = `inventiq_${safeType}_report_${Date.now()}.xlsx`;
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      return res.status(200).send(buffer);
    }

    const csvLines = [
      headers.map((h) => escapeCsvCell(h)).join(','),
      ...boundedRows.map((r) => r.map((c) => escapeCsvCell(c)).join(',')),
    ];
    const filename = `inventiq_${safeType}_report_${Date.now()}.csv`;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.status(200).send(csvLines.join('\n') + '\n');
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
