const Product = require('../models/Product');
const InventoryLog = require('../models/InventoryLog');
const Notification = require('../models/Notification');
const ActivityLog = require('../models/ActivityLog');
const AppError = require('../utils/appError');
const { escapeRegex, parsePagination } = require('../middleware/securityMiddleware');
const { isValidObjectId, parseDateRangeFilter } = require('../utils/queryHelpers');
const { resolveLegacyCompanyId } = require('../utils/legacyTenantBridge');

const DISCRETE_UNITS = new Set(['pcs', 'box', 'pack', 'unit']);

/**
 * Validate quantity against the product's unit rules.
 */
function validateQuantityForUnit(quantity, unit = 'pcs', productName = 'Product') {
  const num = Number(quantity);
  if (!Number.isFinite(num) || num <= 0) {
    throw new AppError(`Invalid quantity for '${productName}'. Quantity must be greater than 0.`, 400);
  }
  if (DISCRETE_UNITS.has(String(unit).toLowerCase()) && !Number.isInteger(num)) {
    throw new AppError(
      `Invalid quantity for '${productName}'. Unit '${unit}' requires a whole number quantity.`,
      400
    );
  }
}

/**
 * Atomically adjust product stock inside a MongoDB transaction and append an InventoryLog entry.
 */
async function adjustProductStock({
  companyId = null,
  productId,
  delta,
  movementType,
  referenceType,
  referenceId = '',
  referenceObjectId = null,
  operationId,
  reason = '',
  performedBy,
  session,
  requireActive = false,
}) {
  if (!session) {
    throw new AppError('Database transaction session is required for stock mutations.', 500);
  }
  if (!companyId && process.env.NODE_ENV !== 'test') {
    throw new AppError('Active company context is required for stock mutations.', 403);
  }

  const numericDelta = Number(delta);
  if (!Number.isFinite(numericDelta) || numericDelta === 0) {
    throw new AppError('Stock adjustment delta must be a finite non-zero number.', 400);
  }

  let updatedProduct;
  if (numericDelta < 0) {
    const requiredQty = Math.abs(numericDelta);
    const filter = {
      _id: productId,
      ...(companyId ? { companyId } : {}),
      stockQuantity: { $gte: requiredQty },
    };
    if (requireActive) {
      filter.status = 'active';
      filter.isActive = true;
    }

    updatedProduct = await Product.findOneAndUpdate(
      filter,
      { $inc: { stockQuantity: numericDelta } },
      { returnDocument: 'after', session, runValidators: true }
    );

    if (!updatedProduct) {
      const existing = await Product.findOne({
        _id: productId,
        ...(companyId ? { companyId } : {}),
      })
        .session(session)
        .lean();
      if (!existing) {
        throw new AppError(`Product not found (${productId}).`, 404);
      }
      if (requireActive && (existing.status === 'archived' || !existing.isActive)) {
        throw new AppError(
          `Product '${existing.productName}' is archived/inactive and cannot be sold.`,
          400
        );
      }
      throw new AppError(
        `Insufficient stock for '${existing.productName}'. Available: ${existing.stockQuantity}, Required: ${requiredQty}.`,
        409
      );
    }
  } else {
    updatedProduct = await Product.findOneAndUpdate(
      { _id: productId, ...(companyId ? { companyId } : {}) },
      { $inc: { stockQuantity: numericDelta } },
      { returnDocument: 'after', session, runValidators: true }
    );

    if (!updatedProduct) {
      throw new AppError(`Product not found (${productId}).`, 404);
    }
  }

  const newStock = updatedProduct.stockQuantity;
  const previousStock = newStock - numericDelta;

  await InventoryLog.create(
    [
      {
        companyId: updatedProduct.companyId,
        product: updatedProduct._id,
        productNameSnapshot: updatedProduct.productName,
        skuSnapshot: updatedProduct.sku,
        type: movementType,
        quantityChange: numericDelta,
        previousStock,
        newStock,
        referenceType,
        referenceId,
        referenceObjectId,
        operationId,
        reason,
        performedBy,
      },
    ],
    { session }
  );

  return {
    product: updatedProduct,
    previousStock,
    newStock,
  };
}

/**
 * Create a low-stock or out-of-stock notification inside the transaction if none is unread.
 */
async function syncLowStockNotification({ product, performedBy, session }) {
  if (!product || product.status === 'archived' || !product.isActive) return;

  // Auto-resolve stale low-stock/out-of-stock notifications when stock is replenished
  if (product.stockQuantity > product.minimumStock) {
    await Notification.updateMany(
      {
        companyId: product.companyId,
        module: 'products',
        isRead: false,
        title: { $in: [`Out of Stock: ${product.productName}`, `Low Stock Alert: ${product.productName}`] },
      },
      { $set: { isRead: true } },
      { session }
    );
    return;
  }

  const isOut = product.stockQuantity === 0;
  const title = isOut
    ? `Out of Stock: ${product.productName}`
    : `Low Stock Alert: ${product.productName}`;
  const message = isOut
    ? `${product.productName} (${product.sku}) has reached 0 ${product.unit}.`
    : `${product.productName} (${product.sku}) is low on stock (${product.stockQuantity} / min ${product.minimumStock} ${product.unit}).`;

  const existingUnread = await Notification.findOne({
    companyId: product.companyId,
    module: 'products',
    isRead: false,
    title: { $in: [`Out of Stock: ${product.productName}`, `Low Stock Alert: ${product.productName}`] },
  }).session(session);

  if (existingUnread) {
    if (existingUnread.title !== title || existingUnread.message !== message) {
      existingUnread.title = title;
      existingUnread.message = message;
      existingUnread.type = isOut ? 'error' : 'warning';
      existingUnread.priority = isOut ? 'high' : 'medium';
      await existingUnread.save({ session });
    }
    return;
  }

  await Notification.create(
    [
      {
        companyId: product.companyId,
        scope: 'company',
        title,
        message,
        type: isOut ? 'error' : 'warning',
        priority: isOut ? 'high' : 'medium',
        module: 'products',
        createdBy: performedBy,
      },
    ],
    { session }
  );
}

/**
 * Record an ActivityLog entry inside a transaction session.
 */
async function recordActivity({ userId, companyId = null, action, module, description, ipAddress = '', session }) {
  const resolvedCompanyId =
    companyId || (await resolveLegacyCompanyId({ session, allowAutoTestCompany: true }).catch(() => null));
  await ActivityLog.create(
    [
      {
        companyId: resolvedCompanyId,
        user: userId,
        action,
        module,
        description,
        ipAddress,
      },
    ],
    { session }
  );
}

/**
 * Paginated read-only InventoryLog query.
 */
async function getInventoryLedger(queryParams = {}, { companyId = null } = {}) {
  const { page, limit, skip } = parsePagination(queryParams, 20);
  const { product, type, referenceType, referenceId, performedBy, datePreset, startDate, endDate } =
    queryParams;

  const resolvedCompanyId =
    companyId || (process.env.NODE_ENV === 'test' ? await resolveLegacyCompanyId({ allowAutoTestCompany: true }).catch(() => null) : null);
  if (!resolvedCompanyId) {
    throw new AppError('Active company context is required for inventory ledger.', 403);
  }

  const filter = {
    companyId: resolvedCompanyId,
    ...parseDateRangeFilter(datePreset, startDate, endDate, 'createdAt'),
  };
  if (isValidObjectId(product)) {
    filter.product = product;
  }
  if (isValidObjectId(performedBy)) {
    filter.performedBy = performedBy;
  }
  if (type && type !== 'all') {
    filter.type = type;
  }
  if (referenceType && referenceType !== 'all') {
    filter.referenceType = referenceType;
  }
  if (referenceId && String(referenceId).trim() !== '') {
    filter.referenceId = new RegExp(escapeRegex(referenceId), 'i');
  }

  const [logs, total] = await Promise.all([
    InventoryLog.find(filter)
      .populate({ path: 'product', select: 'productName sku unit status', match: { companyId: resolvedCompanyId } })
      .populate('performedBy', 'fullName email')
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    InventoryLog.countDocuments(filter),
  ]);

  const totalPages = Math.ceil(total / limit) || 1;
  return {
    logs,
    pagination: {
      total,
      page,
      pages: totalPages,
      limit,
      hasNextPage: page < totalPages,
      hasPrevPage: page > 1,
    },
  };
}

module.exports = {
  validateQuantityForUnit,
  adjustProductStock,
  syncLowStockNotification,
  recordActivity,
  getInventoryLedger,
};
