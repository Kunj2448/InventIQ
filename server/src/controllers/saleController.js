const Sale = require('../models/Sale');
const { sendSuccess, sendError } = require('../utils/apiResponse');
const { escapeRegex, parsePagination } = require('../middleware/securityMiddleware');
const { executeIdempotent, completeIdempotencyRecord } = require('../utils/idempotency');
const {
  createSaleTransaction,
  updateSaleTransaction,
  cancelSaleTransaction,
} = require('../services/saleService');

/**
 * @desc    Create a new Customer Sale (ACID transaction + atomic stock deduction)
 * @route   POST /api/sales
 * @access  Protected (Admin / Staff)
 */
const createSale = async (req, res, next) => {
  try {
    const idempotencyKey = req.headers['idempotency-key'] || req.body.idempotencyKey;
    const payload = { ...req.body, idempotencyKey };

    const result = await executeIdempotent({
      userId: req.user._id,
      scope: 'sale_create',
      idempotencyKey,
      payload,
      workFn: async () => {
        const sale = await createSaleTransaction({
          payload,
          actor: req.user,
          ipAddress: req.ip || '',
        });
        return { sale };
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
    const { search, paymentMethod, paymentStatus, status, sortBy, sortOrder } = req.query;

    const query = {};

    if (req.user && req.user.role !== 'admin') {
      query.soldBy = req.user._id;
    }

    if (search && String(search).trim() !== '') {
      const searchRegex = new RegExp(escapeRegex(search), 'i');
      query.$or = [
        { invoiceNumber: searchRegex },
        { notes: searchRegex },
        { customerName: searchRegex },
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

    let sort = { saleDate: -1 };
    if (sortBy) {
      const order = sortOrder === 'asc' ? 1 : -1;
      if (['saleDate', 'totalAmount', 'invoiceNumber', 'createdAt'].includes(sortBy)) {
        sort = { [sortBy]: order };
      }
    }

    const [sales, total] = await Promise.all([
      Sale.find(query)
        .populate('soldBy', 'fullName email role')
        .populate('items.product', 'productName sku unit sellingPrice status')
        .sort(sort)
        .skip(skip)
        .limit(limit)
        .lean(),
      Sale.countDocuments(query),
    ]);

    const totalPages = Math.ceil(total / limit) || 1;

    return sendSuccess(res, 'Sales transactions fetched successfully', {
      sales,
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

    const sale = await Sale.findById(id)
      .populate('soldBy', 'fullName email role')
      .populate('items.product', 'productName sku unit sellingPrice purchasePrice stockQuantity image status')
      .lean();

    if (!sale) {
      return sendError(res, 'Sale transaction not found', 404);
    }

    if (
      req.user &&
      req.user.role !== 'admin' &&
      sale.soldBy?._id?.toString() !== req.user._id.toString()
    ) {
      return sendError(res, 'Access denied. You can only view your own sales.', 403);
    }

    return sendSuccess(res, 'Sale invoice details fetched successfully', { sale });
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

    const updatedSale = await updateSaleTransaction({
      saleId: id,
      payload: req.body,
      actor: req.user,
      ipAddress: req.ip || '',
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
    const cancelledSale = await cancelSaleTransaction({
      saleId: id,
      reason,
      actor: req.user,
      ipAddress: req.ip || '',
    });

    return sendSuccess(res, 'Sale transaction cancelled and stock restored successfully', {
      _id: id,
      sale: cancelledSale,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createSale,
  getSales,
  getSaleById,
  updateSale,
  deleteSale,
};
