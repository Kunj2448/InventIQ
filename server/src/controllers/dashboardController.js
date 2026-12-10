const Product = require('../models/Product');
const Sale = require('../models/Sale');
const Purchase = require('../models/Purchase');
const Category = require('../models/Category');
const Supplier = require('../models/Supplier');
const User = require('../models/User');
const Membership = require('../models/Membership');
const ActivityLog = require('../models/ActivityLog');
const Setting = require('../models/Setting');
const { sendSuccess } = require('../utils/apiResponse');
const { resolveLegacyCompanyId } = require('../utils/legacyTenantBridge');
const { getRequestTenantContext } = require('../utils/tenantAuthorization');
const { toObjectId } = require('../utils/tenantRepository');
const {
  getStartOfDayInTimeZone,
  getDatePartsInTimeZone,
  resolveDashboardDateRange,
} = require('../utils/queryHelpers');
const { roundMoney, calculateGrossMarginPct } = require('../utils/money');

function computeGrowthPct(currentValue, previousValue) {
  if (currentValue === null || currentValue === undefined) return null;
  if (previousValue === null || previousValue === undefined || previousValue <= 0) return null;
  return Number((((currentValue - previousValue) / previousValue) * 100).toFixed(2));
}

function buildTrendBuckets(startDate, endDate, granularity, timeZone) {
  const buckets = [];
  const seen = new Set();
  const cursor = new Date(startDate);

  while (cursor <= endDate) {
    const parts = getDatePartsInTimeZone(cursor, timeZone);
    const key =
      granularity === 'month'
        ? `${parts.year}-${String(parts.month).padStart(2, '0')}`
        : `${parts.year}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`;

    if (!seen.has(key)) {
      seen.add(key);
      const label =
        granularity === 'month'
          ? new Intl.DateTimeFormat('en-IN', { month: 'short', year: '2-digit', timeZone }).format(cursor)
          : new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', timeZone }).format(cursor);
      buckets.push({ date: key, label });
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return buckets;
}

/**
 * @desc    Get authoritative real-time Dashboard summary metrics
 * @route   GET /api/dashboard/summary
 * @access  Protected (Admin: full financial & operational; Staff: operational only)
 */
const getDashboardSummary = async (req, res, next) => {
  try {
    const { isCompanyAdmin: isAdmin } = getRequestTenantContext(req);
    const companyId =
      req.companyId ||
      req.tenantContext?.companyId ||
      (await resolveLegacyCompanyId({ allowAutoTestCompany: true }));
    const companyOid = toObjectId(companyId);

    const settings = await Setting.findOne({ companyId }).select('timeZone currency currencySymbol').lean();
    const timeZone = settings?.timeZone || 'Asia/Kolkata';

    const { datePreset = '7days', startDate, endDate } = req.query;
    const range = resolveDashboardDateRange({
      preset: datePreset,
      startDate,
      endDate,
      timeZone,
    });

    const todayStart = getStartOfDayInTimeZone(new Date(), timeZone);
    const activeProductFilter = { companyId: companyOid, isActive: true, status: { $ne: 'archived' } };
    const staffScope = isAdmin ? {} : { soldBy: req.user._id };

    const periodSaleMatch = {
      companyId: companyOid,
      status: { $ne: 'cancelled' },
      saleDate: { $gte: range.startDate, $lte: range.endDate },
      ...staffScope,
    };

    const prevSaleMatch = {
      companyId: companyOid,
      status: { $ne: 'cancelled' },
      saleDate: { $gte: range.prevStartDate, $lte: range.prevEndDate },
      ...staffScope,
    };

    const todaySaleMatch = {
      companyId: companyOid,
      status: { $ne: 'cancelled' },
      saleDate: { $gte: todayStart, $lte: new Date() },
      ...staffScope,
    };

    const dateFmt = range.granularity === 'month' ? '%Y-%m' : '%Y-%m-%d';

    const [
      productAgg,
      todaySalesAgg,
      periodSalesAgg,
      prevSalesAgg,
      recentSales,
      lowStockList,
      salesTrendAgg,
      categoryBreakdownAgg,
      topQtyAgg,
      topRevAgg,
      recentActivities,
    ] = await Promise.all([
      Product.aggregate([
        {
          $match: {
            companyId: companyOid,
            $or: [{ isActive: true, status: { $ne: 'archived' } }, { stockQuantity: { $gt: 0 } }],
          },
        },
        {
          $group: {
            _id: null,
            totalActiveProducts: {
              $sum: {
                $cond: [{ $and: [{ $eq: ['$isActive', true] }, { $ne: ['$status', 'archived'] }] }, 1, 0],
              },
            },
            inStockCount: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: ['$isActive', true] },
                      { $ne: ['$status', 'archived'] },
                      { $gt: ['$stockQuantity', '$minimumStock'] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
            lowStockCount: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: ['$isActive', true] },
                      { $ne: ['$status', 'archived'] },
                      { $gt: ['$stockQuantity', 0] },
                      { $lte: ['$stockQuantity', '$minimumStock'] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
            outOfStockCount: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: ['$isActive', true] },
                      { $ne: ['$status', 'archived'] },
                      { $eq: ['$stockQuantity', 0] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
            inventoryCostValue: { $sum: { $multiply: ['$stockQuantity', '$purchasePrice'] } },
            inventoryRetailValue: { $sum: { $multiply: ['$stockQuantity', '$sellingPrice'] } },
          },
        },
      ]),
      Sale.aggregate([
        { $match: todaySaleMatch },
        {
          $group: {
            _id: null,
            todaySalesCount: { $sum: 1 },
            todaySalesRevenue: { $sum: '$totalAmount' },
          },
        },
      ]),
      Sale.aggregate([
        { $match: periodSaleMatch },
        {
          $group: {
            _id: null,
            periodSalesCount: { $sum: 1 },
            periodTotalPayable: { $sum: '$totalAmount' },
            periodGrossSales: { $sum: { $ifNull: ['$grossAmount', '$totalAmount'] } },
            periodDiscounts: { $sum: { $ifNull: ['$discountAmount', 0] } },
            periodTaxCollected: { $sum: { $ifNull: ['$taxAmount', 0] } },
            periodCollectedAmount: {
              $sum: {
                $cond: [
                  { $ne: ['$paidAmount', null] },
                  { $ifNull: ['$paidAmount', { $cond: [{ $eq: ['$paymentStatus', 'paid'] }, '$totalAmount', 0] }] },
                  { $cond: [{ $eq: ['$paymentStatus', 'paid'] }, '$totalAmount', 0] },
                ],
              },
            },
            periodOutstandingAmount: {
              $sum: {
                $max: [
                  0,
                  {
                    $subtract: [
                      '$totalAmount',
                      {
                        $ifNull: [
                          '$paidAmount',
                          { $cond: [{ $eq: ['$paymentStatus', 'paid'] }, '$totalAmount', 0] },
                        ],
                      },
                    ],
                  },
                ],
              },
            },
            periodUnitsSold: { $sum: { $sum: '$items.quantity' } },
            periodVerifiedCogs: {
              $sum: { $cond: [{ $eq: ['$hasUnverifiedCost', false] }, { $ifNull: ['$totalCogs', 0] }, 0] },
            },
            periodVerifiedProfit: {
              $sum: {
                $cond: [{ $eq: ['$hasUnverifiedCost', false] }, { $ifNull: ['$totalGrossProfit', 0] }, 0],
              },
            },
            unverifiedSalesCount: { $sum: { $cond: ['$hasUnverifiedCost', 1, 0] } },
            paidCount: { $sum: { $cond: [{ $eq: ['$paymentStatus', 'paid'] }, 1, 0] } },
            partialCount: { $sum: { $cond: [{ $eq: ['$paymentStatus', 'partial'] }, 1, 0] } },
            pendingCount: { $sum: { $cond: [{ $eq: ['$paymentStatus', 'pending'] }, 1, 0] } },
            legacyWithoutPaidAmountCount: {
              $sum: { $cond: [{ $eq: [{ $ifNull: ['$paidAmount', null] }, null] }, 1, 0] },
            },
          },
        },
      ]),
      Sale.aggregate([
        { $match: prevSaleMatch },
        {
          $group: {
            _id: null,
            prevSalesRevenue: { $sum: '$totalAmount' },
            prevVerifiedProfit: {
              $sum: {
                $cond: [{ $eq: ['$hasUnverifiedCost', false] }, { $ifNull: ['$totalGrossProfit', 0] }, 0],
              },
            },
            prevUnverifiedCount: { $sum: { $cond: ['$hasUnverifiedCost', 1, 0] } },
          },
        },
      ]),
      Sale.find({ companyId: companyOid, status: { $ne: 'cancelled' }, ...staffScope })
        .select('invoiceNumber totalAmount paymentMethod paymentStatus saleDate soldBy status')
        .populate('soldBy', 'fullName')
        .sort({ saleDate: -1, _id: -1 })
        .limit(5)
        .lean(),
      Product.find({
        ...activeProductFilter,
        $expr: { $lte: ['$stockQuantity', '$minimumStock'] },
      })
        .select('productName sku stockQuantity minimumStock unit')
        .sort({ stockQuantity: 1, _id: 1 })
        .limit(10)
        .lean(),
      Sale.aggregate([
        { $match: periodSaleMatch },
        {
          $group: {
            _id: { $dateToString: { format: dateFmt, date: '$saleDate', timezone: timeZone } },
            revenue: { $sum: '$totalAmount' },
            netSalesExclTax: {
              $sum: {
                $max: [
                  0,
                  {
                    $subtract: [
                      { $ifNull: ['$grossAmount', '$totalAmount'] },
                      { $ifNull: ['$discountAmount', 0] },
                    ],
                  },
                ],
              },
            },
            orders: { $sum: 1 },
            verifiedProfit: {
              $sum: {
                $cond: [{ $eq: ['$hasUnverifiedCost', false] }, { $ifNull: ['$totalGrossProfit', 0] }, 0],
              },
            },
            unverifiedCount: { $sum: { $cond: ['$hasUnverifiedCost', 1, 0] } },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      Product.aggregate([
        { $match: activeProductFilter },
        {
          $group: {
            _id: '$category',
            productCount: { $sum: 1 },
            totalStock: { $sum: '$stockQuantity' },
            inventoryRetailValue: { $sum: { $multiply: ['$stockQuantity', '$sellingPrice'] } },
          },
        },
        {
          $lookup: {
            from: 'categories',
            localField: '_id',
            foreignField: '_id',
            as: 'categoryInfo',
          },
        },
        {
          $project: {
            _id: 1,
            categoryName: { $ifNull: [{ $arrayElemAt: ['$categoryInfo.categoryName', 0] }, 'Uncategorized'] },
            productCount: 1,
            totalStock: 1,
            inventoryRetailValue: 1,
          },
        },
        { $sort: { productCount: -1 } },
      ]),
      Sale.aggregate([
        { $match: periodSaleMatch },
        { $unwind: '$items' },
        {
          $group: {
            _id: '$items.product',
            productName: { $first: '$items.productNameSnapshot' },
            sku: { $first: '$items.skuSnapshot' },
            unitsSold: { $sum: '$items.quantity' },
            revenue: { $sum: '$items.subtotal' },
            verifiedProfit: {
              $sum: { $cond: [{ $ne: ['$items.grossProfit', null] }, '$items.grossProfit', 0] },
            },
            unverifiedCount: { $sum: { $cond: [{ $eq: ['$items.grossProfit', null] }, 1, 0] } },
          },
        },
        { $sort: { unitsSold: -1 } },
        { $limit: 5 },
        {
          $lookup: {
            from: 'products',
            localField: '_id',
            foreignField: '_id',
            as: 'productDoc',
          },
        },
        {
          $addFields: {
            unit: { $ifNull: [{ $arrayElemAt: ['$productDoc.unit', 0] }, 'pcs'] },
          },
        },
        { $project: { productDoc: 0 } },
      ]),
      Sale.aggregate([
        { $match: periodSaleMatch },
        { $unwind: '$items' },
        {
          $group: {
            _id: '$items.product',
            productName: { $first: '$items.productNameSnapshot' },
            sku: { $first: '$items.skuSnapshot' },
            unitsSold: { $sum: '$items.quantity' },
            revenue: { $sum: '$items.subtotal' },
            verifiedProfit: {
              $sum: { $cond: [{ $ne: ['$items.grossProfit', null] }, '$items.grossProfit', 0] },
            },
            unverifiedCount: { $sum: { $cond: [{ $eq: ['$items.grossProfit', null] }, 1, 0] } },
          },
        },
        { $sort: { revenue: -1 } },
        { $limit: 5 },
        {
          $lookup: {
            from: 'products',
            localField: '_id',
            foreignField: '_id',
            as: 'productDoc',
          },
        },
        {
          $addFields: {
            unit: { $ifNull: [{ $arrayElemAt: ['$productDoc.unit', 0] }, 'pcs'] },
          },
        },
        { $project: { productDoc: 0 } },
      ]),
      ActivityLog.find(
        isAdmin
          ? { companyId: companyOid }
          : { companyId: companyOid, user: req.user._id, module: { $in: ['sales', 'products'] } }
      )
        .select('action module description createdAt user')
        .populate('user', 'fullName role')
        .sort({ createdAt: -1, _id: -1 })
        .limit(8)
        .lean(),
    ]);

    const pStats = productAgg[0] || {
      totalActiveProducts: 0,
      inStockCount: 0,
      lowStockCount: 0,
      outOfStockCount: 0,
      inventoryCostValue: 0,
      inventoryRetailValue: 0,
    };
    const sToday = todaySalesAgg[0] || { todaySalesCount: 0, todaySalesRevenue: 0 };
    const sPeriod = periodSalesAgg[0] || {
      periodSalesCount: 0,
      periodTotalPayable: 0,
      periodGrossSales: 0,
      periodDiscounts: 0,
      periodTaxCollected: 0,
      periodCollectedAmount: 0,
      periodOutstandingAmount: 0,
      periodUnitsSold: 0,
      periodVerifiedCogs: 0,
      periodVerifiedProfit: 0,
      unverifiedSalesCount: 0,
      paidCount: 0,
      partialCount: 0,
      pendingCount: 0,
      legacyWithoutPaidAmountCount: 0,
    };
    const sPrev = prevSalesAgg[0] || {
      prevSalesRevenue: 0,
      prevVerifiedProfit: 0,
      prevUnverifiedCount: 0,
    };

    const periodRevenue = roundMoney(sPeriod.periodTotalPayable);
    const prevRevenue = roundMoney(sPrev.prevSalesRevenue);
    const hasUnverifiedCost = sPeriod.unverifiedSalesCount > 0;
    const avgOrderValue =
      sPeriod.periodSalesCount > 0 ? roundMoney(periodRevenue / sPeriod.periodSalesCount) : 0;

    const buckets = buildTrendBuckets(range.startDate, range.endDate, range.granularity, timeZone);
    const salesTrendMap = new Map(salesTrendAgg.map((d) => [d._id, d]));

    const mapPerf = (arr) =>
      arr.map((p) => ({
        _id: p._id,
        productName: p.productName || 'Catalog Product',
        sku: p.sku || '',
        unit: p.unit || 'pcs',
        unitsSold: p.unitsSold,
        revenue: roundMoney(p.revenue),
        ...(isAdmin
          ? { grossProfit: p.unverifiedCount > 0 ? null : roundMoney(p.verifiedProfit) }
          : {}),
      }));

    const payload = {
      metadata: {
        datePreset: range.preset,
        startDate: range.startDate.toISOString(),
        endDate: range.endDate.toISOString(),
        granularity: range.granularity,
        timeZone,
        currency: settings?.currency || 'INR',
        currencySymbol: settings?.currencySymbol || '₹',
        generatedAt: new Date().toISOString(),
        ...(isAdmin
          ? {
            hasUnverifiedCost,
            unverifiedSalesCount: sPeriod.unverifiedSalesCount,
          }
          : {}),
      },
      operational: {
        totalActiveProducts: pStats.totalActiveProducts,
        inStockCount: pStats.inStockCount,
        lowStockCount: pStats.lowStockCount,
        outOfStockCount: pStats.outOfStockCount,
        todaySalesCount: sToday.todaySalesCount,
        todaySalesRevenue: roundMoney(sToday.todaySalesRevenue),
        periodSalesCount: sPeriod.periodSalesCount,
        periodSalesRevenue: periodRevenue,
        periodUnitsSold: sPeriod.periodUnitsSold,
        averageOrderValue: avgOrderValue,
        salesGrowthPct: computeGrowthPct(periodRevenue, prevRevenue),
      },
      charts: {
        salesPurchaseTrend: buckets.map((b) => {
          const s = salesTrendMap.get(b.date);
          return {
            date: b.date,
            label: b.label,
            salesRevenue: roundMoney(s?.revenue || 0),
            netSalesExclTax: roundMoney(s?.netSalesExclTax || 0),
            orders: s?.orders || 0,
          };
        }),
        categoryBreakdown: categoryBreakdownAgg.map((c) => ({
          _id: c._id,
          categoryName: c.categoryName,
          productCount: c.productCount,
          totalStock: c.totalStock,
          ...(isAdmin ? { inventoryRetailValue: roundMoney(c.inventoryRetailValue) } : {}),
        })),
      },
      productPerformance: {
        topByQuantity: mapPerf(topQtyAgg),
        topByRevenue: mapPerf(topRevAgg),
      },
      lowStockProducts: lowStockList,
      recentSales,
      recentActivities,
    };

    if (isAdmin) {
      const [
        todayPurchaseAgg,
        periodPurchaseAgg,
        purchaseTrendAgg,
        activeCategories,
        activeSuppliers,
        activeStaff,
        recentPurchases,
        categorySalesAgg,
      ] = await Promise.all([
        Purchase.aggregate([
          { $match: { companyId: companyOid, status: { $ne: 'cancelled' }, purchaseDate: { $gte: todayStart } } },
          {
            $group: {
              _id: null,
              todayPurchasesCount: { $sum: 1 },
              todayPurchasesAmount: { $sum: '$totalAmount' },
            },
          },
        ]),
        Purchase.aggregate([
          {
            $match: {
              companyId: companyOid,
              status: { $ne: 'cancelled' },
              purchaseDate: { $gte: range.startDate, $lte: range.endDate },
            },
          },
          {
            $group: {
              _id: null,
              periodPurchasesCount: { $sum: 1 },
              periodPurchasesAmount: { $sum: '$totalAmount' },
              periodPurchasedUnits: { $sum: { $sum: '$items.quantity' } },
            },
          },
        ]),
        Purchase.aggregate([
          {
            $match: {
              companyId: companyOid,
              status: { $ne: 'cancelled' },
              purchaseDate: { $gte: range.startDate, $lte: range.endDate },
            },
          },
          {
            $group: {
              _id: { $dateToString: { format: dateFmt, date: '$purchaseDate', timezone: timeZone } },
              expenditure: { $sum: '$totalAmount' },
            },
          },
          { $sort: { _id: 1 } },
        ]),
        Category.countDocuments({ companyId: companyOid, isActive: true }),
        Supplier.countDocuments({ companyId: companyOid, isActive: true }),
        Membership.countDocuments({ companyId: companyOid, status: 'active' }),
        Purchase.find({ companyId: companyOid, status: { $ne: 'cancelled' } })
          .select('invoiceNumber totalAmount paymentStatus purchaseDate supplier status')
          .populate('supplier', 'supplierName')
          .sort({ purchaseDate: -1, _id: -1 })
          .limit(5)
          .lean(),
        Sale.aggregate([
          { $match: periodSaleMatch },
          { $unwind: '$items' },
          {
            $lookup: {
              from: 'products',
              localField: 'items.product',
              foreignField: '_id',
              as: 'productDoc',
            },
          },
          {
            $group: {
              _id: { $arrayElemAt: ['$productDoc.category', 0] },
              salesRevenue: { $sum: '$items.subtotal' },
              unitsSold: { $sum: '$items.quantity' },
            },
          },
        ]),
      ]);

      const purToday = todayPurchaseAgg[0] || { todayPurchasesCount: 0, todayPurchasesAmount: 0 };
      const purPeriod = periodPurchaseAgg[0] || {
        periodPurchasesCount: 0,
        periodPurchasesAmount: 0,
        periodPurchasedUnits: 0,
      };
      const purTrendMap = new Map(purchaseTrendAgg.map((d) => [d._id, d]));

      const netSalesExclTax = Math.max(
        0,
        roundMoney(sPeriod.periodGrossSales - sPeriod.periodDiscounts)
      );
      const periodCogs = hasUnverifiedCost ? null : roundMoney(sPeriod.periodVerifiedCogs);
      const periodGrossProfit = hasUnverifiedCost ? null : roundMoney(sPeriod.periodVerifiedProfit);
      const periodGrossMarginPct = hasUnverifiedCost
        ? null
        : calculateGrossMarginPct(periodGrossProfit, netSalesExclTax);
      const prevProfit =
        sPrev.prevUnverifiedCount > 0 ? null : roundMoney(sPrev.prevVerifiedProfit);

      payload.financial = {
        periodGrossSales: roundMoney(sPeriod.periodGrossSales),
        periodDiscounts: roundMoney(sPeriod.periodDiscounts),
        periodNetSalesExclTax: netSalesExclTax,
        periodTaxCollected: roundMoney(sPeriod.periodTaxCollected),
        periodTotalPayable: periodRevenue,
        periodCollectedAmount: roundMoney(sPeriod.periodCollectedAmount),
        periodOutstandingAmount: roundMoney(sPeriod.periodOutstandingAmount),
        periodCogs,
        periodGrossProfit,
        periodGrossMarginPct,
        profitGrowthPct: computeGrowthPct(periodGrossProfit, prevProfit),
        todayPurchasesCount: purToday.todayPurchasesCount,
        todayPurchasesAmount: roundMoney(purToday.todayPurchasesAmount),
        periodPurchasesCount: purPeriod.periodPurchasesCount,
        periodPurchasesAmount: roundMoney(purPeriod.periodPurchasesAmount),
        periodPurchasedUnits: purPeriod.periodPurchasedUnits,
        inventoryCostValue: roundMoney(pStats.inventoryCostValue),
        inventoryRetailValue: roundMoney(pStats.inventoryRetailValue),
        hasUnverifiedCost,
        unverifiedSalesCount: sPeriod.unverifiedSalesCount,
        paymentBreakdown: {
          paidCount: sPeriod.paidCount,
          partialCount: sPeriod.partialCount,
          pendingCount: sPeriod.pendingCount,
          legacyWithoutPaidAmountCount: sPeriod.legacyWithoutPaidAmountCount,
        },
      };

      const categorySalesMap = new Map(
        categorySalesAgg.map((cs) => [cs._id ? String(cs._id) : 'uncategorized', cs])
      );

      payload.charts.categoryBreakdown = payload.charts.categoryBreakdown.map((c) => {
        const key = c._id ? String(c._id) : 'uncategorized';
        const cs = categorySalesMap.get(key);
        return {
          ...c,
          salesRevenue: roundMoney(cs?.salesRevenue || 0),
          unitsSold: cs?.unitsSold || 0,
        };
      });

      payload.business = {
        activeCategories,
        activeSuppliers,
        activeStaff,
      };
      payload.recentPurchases = recentPurchases;

      payload.charts.salesPurchaseTrend = buckets.map((b) => {
        const s = salesTrendMap.get(b.date);
        const p = purTrendMap.get(b.date);
        return {
          date: b.date,
          label: b.label,
          salesRevenue: roundMoney(s?.revenue || 0),
          netSalesExclTax: roundMoney(s?.netSalesExclTax || 0),
          purchaseExpenditure: roundMoney(p?.expenditure || 0),
          grossProfit:
            s && s.unverifiedCount > 0 ? null : roundMoney(s?.verifiedProfit || 0),
          orders: s?.orders || 0,
        };
      });
    }

    return sendSuccess(res, 'Dashboard summary fetched successfully', payload);
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getDashboardSummary,
};
