const Purchase = require('../models/Purchase');
const { sendSuccess, sendError } = require('../utils/apiResponse');
const { escapeRegex, parsePagination } = require('../middleware/securityMiddleware');
const { executeIdempotent, completeIdempotencyRecord } = require('../utils/idempotency');
const {
  createPurchaseTransaction,
  updatePurchaseTransaction,
  cancelPurchaseTransaction,
} = require('../services/purchaseService');

/**
 * @desc    Create a new Purchase Order (ACID transaction + stock-in + ledger)
 * @route   POST /api/purchases
 * @access  Protected (Admin)
 */
const createPurchase = async (req, res, next) => {
  try {
    const idempotencyKey = req.headers['idempotency-key'] || req.body.idempotencyKey;
    const payload = { ...req.body, idempotencyKey };

    const result = await executeIdempotent({
      userId: req.user._id,
      scope: 'purchase_create',
      idempotencyKey,
      payload,
      workFn: async () => {
        const purchase = await createPurchaseTransaction({
          payload,
          actor: req.user,
          ipAddress: req.ip || '',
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
    const { search, supplier, paymentStatus, status, sortBy, sortOrder } = req.query;

    const query = {};

    if (search && String(search).trim() !== '') {
      const searchRegex = new RegExp(escapeRegex(search), 'i');
      query.$or = [{ invoiceNumber: searchRegex }, { notes: searchRegex }];
    }

    if (supplier && supplier !== 'all' && supplier.match(/^[0-9a-fA-F]{24}$/)) {
      query.supplier = supplier;
    }

    if (paymentStatus && ['paid', 'pending', 'partial'].includes(paymentStatus)) {
      query.paymentStatus = paymentStatus;
    }

    if (status && ['completed', 'cancelled'].includes(status)) {
      query.status = status;
    }

    let sort = { purchaseDate: -1 };
    if (sortBy) {
      const order = sortOrder === 'asc' ? 1 : -1;
      if (['purchaseDate', 'totalAmount', 'invoiceNumber', 'createdAt'].includes(sortBy)) {
        sort = { [sortBy]: order };
      }
    }

    const [purchases, total] = await Promise.all([
      Purchase.find(query)
        .populate('supplier', 'supplierName contactPerson phone')
        .populate('purchasedBy', 'fullName email role')
        .populate('items.product', 'productName sku unit status')
        .sort(sort)
        .skip(skip)
        .limit(limit)
        .lean(),
      Purchase.countDocuments(query),
    ]);

    const totalPages = Math.ceil(total / limit) || 1;

    return sendSuccess(res, 'Purchase orders fetched successfully', {
      purchases,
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

    const purchase = await Purchase.findById(id)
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

    const updatedPurchase = await updatePurchaseTransaction({
      purchaseId: id,
      payload: req.body,
      actor: req.user,
      ipAddress: req.ip || '',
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
    const cancelledPurchase = await cancelPurchaseTransaction({
      purchaseId: id,
      reason,
      actor: req.user,
      ipAddress: req.ip || '',
    });

    return sendSuccess(res, 'Purchase order cancelled and stock reversed successfully', {
      _id: id,
      purchase: cancelledPurchase,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createPurchase,
  getPurchases,
  getPurchaseById,
  updatePurchase,
  deletePurchase,
};
