const Sale = require('../models/Sale');
const { sendSuccess, sendError } = require('../utils/apiResponse');
const { escapeRegex, parsePagination } = require('../middleware/securityMiddleware');
const { executeIdempotent, completeIdempotencyRecord } = require('../utils/idempotency');
const { buildSort, getStartOfDayInTimeZone } = require('../utils/queryHelpers');
const { roundMoney } = require('../utils/money');
const Setting = require('../models/Setting');
const { resolveLegacyCompanyId } = require('../utils/legacyTenantBridge');
const { getRequestTenantContext } = require('../utils/tenantAuthorization');
const { toObjectId } = require('../utils/tenantRepository');
const {
  createSaleTransaction,
  updateSaleTransaction,
  cancelSaleTransaction,
  recordSalePaymentTransaction,
} = require('../services/saleService');

async function resolveScopedCompanyId(req) {
  return (
    req.companyId ||
    req.tenantContext?.companyId ||
    (await resolveLegacyCompanyId({ allowAutoTestCompany: true }))
  );
}

function escapeCsvCell(value) {
  const str = value === null || value === undefined ? '' : String(value);
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

function sanitizeSaleForRole(saleObj, isAdmin) {
  if (!saleObj || isAdmin) return saleObj;
  const plain = typeof saleObj.toObject === 'function' ? saleObj.toObject() : { ...saleObj };
  delete plain.totalCogs;
  delete plain.totalGrossProfit;
  delete plain.hasUnverifiedCost;
  if (Array.isArray(plain.items)) {
    plain.items = plain.items.map((item) => {
      const next = { ...item };
      delete next.costPrice;
      delete next.cogs;
      delete next.grossProfit;
      delete next.costStatus;
      if (next.product && typeof next.product === 'object') {
        const p = { ...next.product };
        delete p.purchasePrice;
        next.product = p;
      }
      return next;
    });
  }
  return plain;
}

function buildSaleQuery(reqQuery = {}, user = null, isAdmin = false) {
  const { search, paymentMethod, paymentStatus, status, startDate, endDate, soldBy } = reqQuery;
  const query = {};

  if (user && !isAdmin) {
    query.soldBy = user._id;
  } else if (isAdmin && soldBy && soldBy !== 'all' && String(soldBy).match(/^[0-9a-fA-F]{24}$/)) {
    query.soldBy = soldBy;
  }

  if (search && String(search).trim() !== '') {
    const searchRegex = new RegExp(escapeRegex(search), 'i');
    query.$or = [
      { invoiceNumber: searchRegex },
      { customerName: searchRegex },
      { customerPhone: searchRegex },
      { notes: searchRegex },
    ];
  }

  if (paymentMethod && ['cash', 'card', 'upi', 'bank_transfer', 'other'].includes(paymentMethod)) {
    query.paymentMethod = paymentMethod;
  }

  if (paymentStatus && ['paid', 'pending', 'partial'].includes(paymentStatus)) {
    query.paymentStatus = paymentStatus;
  }

  if (status && ['completed', 'cancelled'].includes(status)) {
    query.status = status;
  }

  if (startDate || endDate) {
    query.saleDate = {};
    if (startDate) {
      const sd = new Date(startDate);
      if (!Number.isNaN(sd.getTime())) query.saleDate.$gte = sd;
    }
    if (endDate) {
      const ed = new Date(endDate);
      if (!Number.isNaN(ed.getTime())) {
        ed.setUTCHours(23, 59, 59, 999);
        query.saleDate.$lte = ed;
      }
    }
    if (Object.keys(query.saleDate).length === 0) delete query.saleDate;
  }

  return query;
}

/**
 * @desc    Create a new Customer Sale (ACID transaction + atomic stock deduction)
 * @route   POST /api/sales
 * @access  Protected (Admin / Staff)
 */
const createSale = async (req, res, next) => {
  try {
    const idempotencyKey = req.headers['idempotency-key'] || req.body.idempotencyKey;
    const payload = { ...req.body, idempotencyKey };
    const { isCompanyAdmin: isAdmin } = getRequestTenantContext(req);
    const companyId = await resolveScopedCompanyId(req);

    const result = await executeIdempotent({
      userId: req.user._id,
      companyId,
      scope: 'sale_create',
      idempotencyKey,
      payload,
      workFn: async () => {
        const sale = await createSaleTransaction({
          payload,
          actor: req.user,
          ipAddress: req.ip || '',
          companyId,
          actorContext: {
            membershipId: req.tenantContext?.membershipId || null,
            isCompanyAdmin: isAdmin,
            requiredPermissions: ['pos:operate'],
          },
        });
        return { sale: sanitizeSaleForRole(sale, isAdmin) };
      },
    });

    if (result.replayed) {
      return res.status(result.statusCode).json(result.body);
    }

    const responseBody = {
      success: true,
      message: 'Sale completed and product stock reduced successfully',
      data: result.data,
    };

    await completeIdempotencyRecord(result.recordKey, 201, responseBody);
    return res.status(201).json(responseBody);
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get all sales with searching, filtering, and pagination
 * @route   GET /api/sales
 * @access  Protected
 */
const getSales = async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query, 10);
    const { sortBy, sortOrder } = req.query;
    const { isCompanyAdmin: isAdmin } = getRequestTenantContext(req);
    const companyId = await resolveScopedCompanyId(req);
    const companyOid = toObjectId(companyId);
    const query = { ...buildSaleQuery(req.query, req.user, isAdmin), companyId: companyOid };

    const sort = buildSort(
      sortBy,
      sortOrder,
      ['saleDate', 'totalAmount', 'invoiceNumber', 'createdAt'],
      { saleDate: -1, _id: -1 }
    );

    const settings = await Setting.findOne({ companyId }).select('timeZone').lean();
    const todayStart = getStartOfDayInTimeZone(new Date(), settings?.timeZone || 'Asia/Kolkata');
    const summaryMatch = { ...query, status: { $ne: 'cancelled' } };
    const todayMatch = {
      companyId: companyOid,
      ...(isAdmin ? {} : { soldBy: req.user._id }),
      status: { $ne: 'cancelled' },
      saleDate: { $gte: todayStart },
    };

    const [salesRaw, total, periodAgg, todayAgg] = await Promise.all([
      Sale.find(query)
        .select(isAdmin ? '' : '-totalCogs -totalGrossProfit -hasUnverifiedCost')
        .populate('soldBy', 'fullName email role')
        .populate('items.product', 'productName sku unit sellingPrice status')
        .sort(sort)
        .skip(skip)
        .limit(limit)
        .lean(),
      Sale.countDocuments(query),
      Sale.aggregate([
        { $match: summaryMatch },
        {
          $group: {
            _id: null,
            completedCount: { $sum: 1 },
            periodTotalPayable: { $sum: '$totalAmount' },
            periodGrossSales: { $sum: { $ifNull: ['$grossAmount', '$totalAmount'] } },
            periodDiscounts: { $sum: { $ifNull: ['$discountAmount', 0] } },
            collectedAmount: {
              $sum: {
                $cond: [
                  { $ne: [{ $ifNull: ['$paidAmount', null] }, null] },
                  '$paidAmount',
                  { $cond: [{ $eq: ['$paymentStatus', 'paid'] }, '$totalAmount', 0] },
                ],
              },
            },
            outstandingAmount: {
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
          },
        },
      ]),
      Sale.aggregate([
        { $match: todayMatch },
        {
          $group: {
            _id: null,
            todaySalesCount: { $sum: 1 },
            todaySalesAmount: { $sum: '$totalAmount' },
          },
        },
      ]),
    ]);

    const sales = salesRaw.map((s) => sanitizeSaleForRole(s, isAdmin));
    const totalPages = Math.ceil(total / limit) || 1;
    const p = periodAgg[0] || {
      completedCount: 0,
      periodTotalPayable: 0,
      periodGrossSales: 0,
      periodDiscounts: 0,
      collectedAmount: 0,
      outstandingAmount: 0,
    };
    const t = todayAgg[0] || { todaySalesCount: 0, todaySalesAmount: 0 };

    return sendSuccess(res, 'Sales transactions fetched successfully', {
      sales,
      summary: {
        todaySalesCount: t.todaySalesCount,
        todaySalesAmount: roundMoney(t.todaySalesAmount),
        completedCount: p.completedCount,
        periodNetSales: Math.max(0, roundMoney(p.periodGrossSales - p.periodDiscounts)),
        periodTotalPayable: roundMoney(p.periodTotalPayable),
        collectedAmount: roundMoney(p.collectedAmount),
        outstandingAmount: roundMoney(p.outstandingAmount),
      },
      pagination: {
        total,
        page,
        pages: totalPages,
        limit,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get single sale transaction by ID
 * @route   GET /api/sales/:id
 * @access  Protected
 */
const getSaleById = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!id.match(/^[0-9a-fA-F]{24}$/)) {
      return sendError(res, 'Invalid sale ID format', 400);
    }

    const { isCompanyAdmin: isAdmin } = getRequestTenantContext(req);
    const companyId = await resolveScopedCompanyId(req);
    const sale = await Sale.findOne({ _id: id, companyId })
      .select(isAdmin ? '' : '-totalCogs -totalGrossProfit -hasUnverifiedCost')
      .populate('soldBy', 'fullName email role')
      .populate('cancelledBy', 'fullName')
      .populate('paymentHistory.recordedBy', 'fullName')
      .populate(
        'items.product',
        isAdmin
          ? 'productName sku unit sellingPrice purchasePrice stockQuantity image status'
          : 'productName sku unit sellingPrice stockQuantity status'
      )
      .lean();

    if (!sale) {
      return sendError(res, 'Sale transaction not found', 404);
    }

    if (
      req.user &&
      !isAdmin &&
      sale.soldBy?._id?.toString() !== req.user._id.toString()
    ) {
      return sendError(res, 'Access denied. You can only view your own sales.', 403);
    }

    return sendSuccess(res, 'Sale invoice details fetched successfully', {
      sale: sanitizeSaleForRole(sale, isAdmin),
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Update a completed sale transaction (Admin only, transactional delta adjustment)
 * @route   PUT /api/sales/:id
 * @access  Protected (Admin)
 */
const updateSale = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!id.match(/^[0-9a-fA-F]{24}$/)) {
      return sendError(res, 'Invalid sale ID format', 400);
    }

    const companyId = await resolveScopedCompanyId(req);
    const updatedSale = await updateSaleTransaction({
      saleId: id,
      payload: req.body,
      actor: req.user,
      ipAddress: req.ip || '',
      companyId,
      actorContext: {
        membershipId: req.tenantContext?.membershipId || null,
        requiredPermissions: ['sales:manage'],
      },
    });

    return sendSuccess(res, 'Sale transaction updated and stock reconciled successfully', {
      sale: updatedSale,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Cancel a sale transaction (preserves historical record & restores stock)
 * @route   DELETE /api/sales/:id | POST /api/sales/:id/cancel
 * @access  Protected (Admin)
 */
const deleteSale = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!id.match(/^[0-9a-fA-F]{24}$/)) {
      return sendError(res, 'Invalid sale ID format', 400);
    }

    const reason = req.body?.reason || 'Sale cancelled by administrator';
    const companyId = await resolveScopedCompanyId(req);
    const cancelledSale = await cancelSaleTransaction({
      saleId: id,
      reason,
      actor: req.user,
      ipAddress: req.ip || '',
      companyId,
      actorContext: {
        membershipId: req.tenantContext?.membershipId || null,
        requiredPermissions: ['sales:manage'],
      },
    });

    return sendSuccess(res, 'Sale transaction cancelled and stock restored successfully', {
      _id: id,
      sale: cancelledSale,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Record subsequent payment against a Sale (Admin)
 * @route   POST /api/sales/:id/payments
 * @access  Protected (Admin)
 */
const recordSalePayment = async (req, res, next) => {
  try {
    const { id } = req.params;
    const idempotencyKey = req.headers['idempotency-key'] || req.body.idempotencyKey;
    const companyId = await resolveScopedCompanyId(req);
    const result = await executeIdempotent({
      userId: req.user._id,
      companyId,
      scope: 'sale_payment',
      idempotencyKey,
      payload: { id, ...req.body },
      workFn: async (recordKey) => {
        const updatedSale = await recordSalePaymentTransaction({
          saleId: id,
          payload: req.body,
          actor: req.user,
          ipAddress: req.ip || '',
          companyId,
          idempotencyRecordKey: recordKey,
          actorContext: {
            membershipId: req.tenantContext?.membershipId || null,
            requiredPermissions: ['sales:manage'],
          },
        });
        return { sale: updatedSale };
      },
    });

    if (result.replayed) {
      return res.status(result.statusCode).json(result.body);
    }

    const responseBody = {
      success: true,
      message: 'Payment recorded successfully',
      data: result.data,
    };
    await completeIdempotencyRecord(result.recordKey, 200, responseBody);
    return res.status(200).json(responseBody);
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Export authorized sales transactions as CSV
 * @route   GET /api/sales/export
 * @access  Protected
 */
const exportSalesCsv = async (req, res, next) => {
  try {
    const { isCompanyAdmin: isAdmin } = getRequestTenantContext(req);
    const companyId = await resolveScopedCompanyId(req);
    const query = { ...buildSaleQuery(req.query, req.user, isAdmin), companyId };
    const sort = buildSort(
      req.query.sortBy,
      req.query.sortOrder,
      ['saleDate', 'totalAmount', 'invoiceNumber', 'createdAt'],
      { saleDate: -1, _id: -1 }
    );

    const sales = await Sale.find(query)
      .select(isAdmin ? '' : '-totalCogs -totalGrossProfit -hasUnverifiedCost')
      .populate('soldBy', 'fullName')
      .sort(sort)
      .limit(1000)
      .lean();

    const headers = isAdmin
      ? [
        'Invoice Number',
        'Sale Date',
        'Customer Name',
        'Customer Phone',
        'Staff',
        'Items',
        'Net Sales (INR)',
        'Tax (INR)',
        'Total Payable (INR)',
        'Paid Amount (INR)',
        'Gross Profit (INR)',
        'Payment Method',
        'Payment Status',
        'Status',
      ]
      : [
        'Invoice Number',
        'Sale Date',
        'Customer Name',
        'Customer Phone',
        'Items',
        'Net Sales (INR)',
        'Tax (INR)',
        'Total Payable (INR)',
        'Paid Amount (INR)',
        'Payment Method',
        'Payment Status',
        'Status',
      ];

    const rows = sales.map((s) => {
      const netSales = Math.max(0, roundMoney((s.grossAmount ?? s.totalAmount) - (s.discountAmount || 0)));
      const paid =
        s.paidAmount !== undefined && s.paidAmount !== null
          ? roundMoney(s.paidAmount).toFixed(2)
          : s.paymentStatus === 'paid'
            ? roundMoney(s.totalAmount).toFixed(2)
            : s.paymentStatus === 'pending'
              ? '0.00'
              : 'Unavailable';

      const base = [
        s.invoiceNumber,
        s.saleDate ? new Date(s.saleDate).toISOString() : '',
        s.customerName || 'Walk-in',
        s.customerPhone || '',
      ];
      if (isAdmin) base.push(s.soldBy?.fullName || '');
      base.push(
        Array.isArray(s.items) ? s.items.length : 0,
        netSales.toFixed(2),
        roundMoney(s.taxAmount || 0).toFixed(2),
        roundMoney(s.totalAmount).toFixed(2),
        paid
      );
      if (isAdmin) {
        base.push(
          s.totalGrossProfit !== null && s.totalGrossProfit !== undefined
            ? roundMoney(s.totalGrossProfit).toFixed(2)
            : 'Unavailable'
        );
      }
      base.push(s.paymentMethod || 'cash', s.paymentStatus || 'paid', s.status || 'completed');
      return base.map(escapeCsvCell).join(',');
    });

    const csv = [headers.map(escapeCsvCell).join(','), ...rows].join('\r\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="inventiq-sales.csv"');
    return res.status(200).send(csv);
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createSale,
  getSales,
  exportSalesCsv,
  getSaleById,
  updateSale,
  recordSalePayment,
  deleteSale,
};
