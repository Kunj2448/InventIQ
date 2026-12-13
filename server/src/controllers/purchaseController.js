const Purchase = require('../models/Purchase');
const { sendSuccess, sendError } = require('../utils/apiResponse');
const { escapeRegex, parsePagination } = require('../middleware/securityMiddleware');
const { executeIdempotent, completeIdempotencyRecord } = require('../utils/idempotency');
const { buildSort, getStartOfDayInTimeZone } = require('../utils/queryHelpers');
const { roundMoney } = require('../utils/money');
const Setting = require('../models/Setting');
const { resolveLegacyCompanyId } = require('../utils/legacyTenantBridge');
const { toObjectId } = require('../utils/tenantRepository');
const {
  createPurchaseTransaction,
  updatePurchaseTransaction,
  cancelPurchaseTransaction,
  recordPurchasePaymentTransaction,
} = require('../services/purchaseService');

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

function buildPurchaseQuery(reqQuery = {}) {
  const { search, supplier, paymentStatus, status, startDate, endDate } = reqQuery;
  const query = {};

  if (search && String(search).trim() !== '') {
    const searchRegex = new RegExp(escapeRegex(search), 'i');
    query.$or = [
      { invoiceNumber: searchRegex },
      { supplierInvoiceNumber: searchRegex },
      { notes: searchRegex },
    ];
  }

  if (supplier && supplier !== 'all' && String(supplier).match(/^[0-9a-fA-F]{24}$/)) {
    query.supplier = supplier;
  }

  if (paymentStatus && ['paid', 'pending', 'partial'].includes(paymentStatus)) {
    query.paymentStatus = paymentStatus;
  }

  if (status && ['completed', 'cancelled'].includes(status)) {
    query.status = status;
  }

  if (startDate || endDate) {
    query.purchaseDate = {};
    if (startDate) {
      const sd = new Date(startDate);
      if (!Number.isNaN(sd.getTime())) query.purchaseDate.$gte = sd;
    }
    if (endDate) {
      const ed = new Date(endDate);
      if (!Number.isNaN(ed.getTime())) {
        ed.setUTCHours(23, 59, 59, 999);
        query.purchaseDate.$lte = ed;
      }
    }
    if (Object.keys(query.purchaseDate).length === 0) delete query.purchaseDate;
  }

  return query;
}

/**
 * @desc    Create a new Purchase Order (ACID transaction + stock-in + ledger)
 * @route   POST /api/purchases
 * @access  Protected (Admin)
 */
const createPurchase = async (req, res, next) => {
  try {
    const idempotencyKey = req.headers['idempotency-key'] || req.body.idempotencyKey;
    const payload = { ...req.body, idempotencyKey };
    const companyId = await resolveScopedCompanyId(req);

    const result = await executeIdempotent({
      userId: req.user._id,
      companyId,
      scope: 'purchase_create',
      idempotencyKey,
      payload,
      workFn: async () => {
        const purchase = await createPurchaseTransaction({
          payload,
          actor: req.user,
          ipAddress: req.ip || '',
          companyId,
          actorContext: {
            membershipId: req.tenantContext?.membershipId || null,
            requiredPermissions: ['purchases:write'],
          },
        });
        return { purchase };
      },
    });

    if (result.replayed) {
      return res.status(result.statusCode).json(result.body);
    }

    const responseBody = {
      success: true,
      message: 'Purchase order recorded and product stock updated successfully',
      data: result.data,
    };

    await completeIdempotencyRecord(result.recordKey, 201, responseBody);
    return res.status(201).json(responseBody);
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get all purchases with searching, filtering, and pagination
 * @route   GET /api/purchases
 * @access  Protected (Admin)
 */
const getPurchases = async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query, 10);
    const { sortBy, sortOrder } = req.query;
    const companyId = await resolveScopedCompanyId(req);
    const companyOid = toObjectId(companyId);
    const query = { ...buildPurchaseQuery(req.query), companyId: companyOid };

    const sort = buildSort(
      sortBy,
      sortOrder,
      ['purchaseDate', 'totalAmount', 'invoiceNumber', 'createdAt'],
      { purchaseDate: -1, _id: -1 }
    );

    const settings = await Setting.findOne({ companyId }).select('timeZone').lean();
    const todayStart = getStartOfDayInTimeZone(new Date(), settings?.timeZone || 'Asia/Kolkata');
    const summaryMatch = { ...query, status: { $ne: 'cancelled' } };

    const [purchases, total, periodAgg, todayAgg] = await Promise.all([
      Purchase.find(query)
        .populate('supplier', 'supplierName contactPerson phone')
        .populate('purchasedBy', 'fullName email role')
        .populate('items.product', 'productName sku unit status')
        .sort(sort)
        .skip(skip)
        .limit(limit)
        .lean(),
      Purchase.countDocuments(query),
      Purchase.aggregate([
        { $match: summaryMatch },
        {
          $group: {
            _id: null,
            completedCount: { $sum: 1 },
            periodPurchasesAmount: { $sum: '$totalAmount' },
            verifiedPaidAmount: {
              $sum: {
                $cond: [
                  { $ne: [{ $ifNull: ['$paidAmount', null] }, null] },
                  '$paidAmount',
                  { $cond: [{ $eq: ['$paymentStatus', 'paid'] }, '$totalAmount', 0] },
                ],
              },
            },
            verifiedOutstandingAmount: {
              $sum: {
                $cond: [
                  { $ne: [{ $ifNull: ['$paidAmount', null] }, null] },
                  { $max: [0, { $subtract: ['$totalAmount', '$paidAmount'] }] },
                  { $cond: [{ $eq: ['$paymentStatus', 'pending'] }, '$totalAmount', 0] },
                ],
              },
            },
            unverifiedPaymentCount: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: [{ $ifNull: ['$paidAmount', null] }, null] },
                      { $eq: ['$paymentStatus', 'partial'] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
            unverifiedPartialAmount: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: [{ $ifNull: ['$paidAmount', null] }, null] },
                      { $eq: ['$paymentStatus', 'partial'] },
                    ],
                  },
                  '$totalAmount',
                  0,
                ],
              },
            },
          },
        },
      ]),
      Purchase.aggregate([
        { $match: { companyId: companyOid, status: { $ne: 'cancelled' }, purchaseDate: { $gte: todayStart } } },
        {
          $group: {
            _id: null,
            todayPurchasesAmount: { $sum: '$totalAmount' },
            todayPurchasesCount: { $sum: 1 },
          },
        },
      ]),
    ]);

    const totalPages = Math.ceil(total / limit) || 1;
    const p = periodAgg[0] || {
      completedCount: 0,
      periodPurchasesAmount: 0,
      verifiedPaidAmount: 0,
      verifiedOutstandingAmount: 0,
      unverifiedPaymentCount: 0,
      unverifiedPartialAmount: 0,
    };
    const t = todayAgg[0] || { todayPurchasesAmount: 0, todayPurchasesCount: 0 };

    return sendSuccess(res, 'Purchase orders fetched successfully', {
      purchases,
      summary: {
        todayPurchasesCount: t.todayPurchasesCount,
        todayPurchasesAmount: roundMoney(t.todayPurchasesAmount),
        completedCount: p.completedCount,
        periodPurchasesAmount: roundMoney(p.periodPurchasesAmount),
        verifiedPaidAmount: roundMoney(p.verifiedPaidAmount),
        verifiedOutstandingAmount: roundMoney(p.verifiedOutstandingAmount),
        unverifiedPaymentCount: p.unverifiedPaymentCount,
        unverifiedPartialAmount: roundMoney(p.unverifiedPartialAmount || 0),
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
 * @desc    Get single purchase order by ID
 * @route   GET /api/purchases/:id
 * @access  Protected (Admin)
 */
const getPurchaseById = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!id.match(/^[0-9a-fA-F]{24}$/)) {
      return sendError(res, 'Invalid purchase ID format', 400);
    }

    const companyId = await resolveScopedCompanyId(req);
    const purchase = await Purchase.findOne({ _id: id, companyId })
      .populate('supplier', 'supplierName contactPerson phone email address gstNumber')
      .populate('purchasedBy', 'fullName email role')
      .populate('items.product', 'productName sku unit stockQuantity image status')
      .lean();

    if (!purchase) {
      return sendError(res, 'Purchase order not found', 404);
    }

    return sendSuccess(res, 'Purchase order details fetched successfully', { purchase });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Update a purchase order (Admin, transactional stock delta)
 * @route   PUT /api/purchases/:id
 * @access  Protected (Admin)
 */
const updatePurchase = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!id.match(/^[0-9a-fA-F]{24}$/)) {
      return sendError(res, 'Invalid purchase ID format', 400);
    }

    const companyId = await resolveScopedCompanyId(req);
    const updatedPurchase = await updatePurchaseTransaction({
      purchaseId: id,
      payload: req.body,
      actor: req.user,
      ipAddress: req.ip || '',
      companyId,
      actorContext: {
        membershipId: req.tenantContext?.membershipId || null,
        requiredPermissions: ['purchases:write'],
      },
    });

    return sendSuccess(res, 'Purchase order updated and stock synchronized successfully', {
      purchase: updatedPurchase,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Cancel a purchase order (preserves record, reverses stock safely)
 * @route   DELETE /api/purchases/:id | POST /api/purchases/:id/cancel
 * @access  Protected (Admin)
 */
const deletePurchase = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!id.match(/^[0-9a-fA-F]{24}$/)) {
      return sendError(res, 'Invalid purchase ID format', 400);
    }

    const reason = req.body?.reason || 'Purchase cancelled by administrator';
    const companyId = await resolveScopedCompanyId(req);
    const cancelledPurchase = await cancelPurchaseTransaction({
      purchaseId: id,
      reason,
      actor: req.user,
      ipAddress: req.ip || '',
      companyId,
      actorContext: {
        membershipId: req.tenantContext?.membershipId || null,
        requiredPermissions: ['purchases:write'],
      },
    });

    return sendSuccess(res, 'Purchase order cancelled and stock reversed successfully', {
      _id: id,
      purchase: cancelledPurchase,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Record subsequent supplier payment against a Purchase (Admin)
 * @route   POST /api/purchases/:id/payments
 * @access  Protected (Admin)
 */
const recordPurchasePayment = async (req, res, next) => {
  try {
    const { id } = req.params;
    const idempotencyKey = req.headers['idempotency-key'] || req.body.idempotencyKey;
    const companyId = await resolveScopedCompanyId(req);
    const result = await executeIdempotent({
      userId: req.user._id,
      companyId,
      scope: 'purchase_payment',
      idempotencyKey,
      payload: { id, ...req.body },
      workFn: async (recordKey) => {
        const updatedPurchase = await recordPurchasePaymentTransaction({
          purchaseId: id,
          payload: req.body,
          actor: req.user,
          ipAddress: req.ip || '',
          companyId,
          idempotencyRecordKey: recordKey,
          actorContext: {
            membershipId: req.tenantContext?.membershipId || null,
            requiredPermissions: ['purchases:write'],
          },
        });
        return { purchase: updatedPurchase };
      },
    });

    if (result.replayed) {
      return res.status(result.statusCode).json(result.body);
    }

    const responseBody = {
      success: true,
      message: 'Supplier payment recorded successfully',
      data: result.data,
    };
    await completeIdempotencyRecord(result.recordKey, 200, responseBody);
    return res.status(200).json(responseBody);
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Export purchases as CSV (Admin)
 * @route   GET /api/purchases/export
 * @access  Protected (Admin)
 */
const exportPurchasesCsv = async (req, res, next) => {
  try {
    const companyId = await resolveScopedCompanyId(req);
    const query = { ...buildPurchaseQuery(req.query), companyId };
    const sort = buildSort(
      req.query.sortBy,
      req.query.sortOrder,
      ['purchaseDate', 'totalAmount', 'invoiceNumber', 'createdAt'],
      { purchaseDate: -1, _id: -1 }
    );

    const purchases = await Purchase.find(query)
      .populate('supplier', 'supplierName')
      .populate('purchasedBy', 'fullName')
      .sort(sort)
      .limit(1000)
      .lean();

    const headers = [
      'Purchase Ref',
      'Supplier Invoice Ref',
      'Purchase Date',
      'Supplier',
      'Recorded By',
      'Items',
      'Total Value (INR)',
      'Paid Amount (INR)',
      'Payment Method',
      'Payment Status',
      'Status',
    ];

    const rows = purchases.map((p) => {
      const paid =
        p.paidAmount !== undefined && p.paidAmount !== null
          ? roundMoney(p.paidAmount).toFixed(2)
          : p.paymentStatus === 'paid'
            ? roundMoney(p.totalAmount).toFixed(2)
            : p.paymentStatus === 'pending'
              ? '0.00'
              : 'Unavailable';

      return [
        p.invoiceNumber,
        p.supplierInvoiceNumber || '',
        p.purchaseDate ? new Date(p.purchaseDate).toISOString() : '',
        p.supplier?.supplierName || '',
        p.purchasedBy?.fullName || '',
        Array.isArray(p.items) ? p.items.length : 0,
        roundMoney(p.totalAmount).toFixed(2),
        paid,
        p.paymentMethod || 'bank_transfer',
        p.paymentStatus || 'paid',
        p.status || 'completed',
      ]
        .map(escapeCsvCell)
        .join(',');
    });

    const csv = [headers.map(escapeCsvCell).join(','), ...rows].join('\r\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="inventiq-purchases.csv"');
    return res.status(200).send(csv);
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createPurchase,
  getPurchases,
  exportPurchasesCsv,
  getPurchaseById,
  updatePurchase,
  recordPurchasePayment,
  deletePurchase,
};
