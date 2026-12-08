const crypto = require('crypto');
const Purchase = require('../models/Purchase');
const Product = require('../models/Product');
const Supplier = require('../models/Supplier');
const AppError = require('../utils/appError');
const { runInTransaction } = require('../utils/transaction');
const { roundMoney, multiplyMoney, sumMoney } = require('../utils/money');
const { resolveLegacyCompanyId } = require('../utils/legacyTenantBridge');
const {
  validateQuantityForUnit,
  adjustProductStock,
  syncLowStockNotification,
  recordActivity,
} = require('./inventoryService');

function generatePurchaseInvoiceNumber() {
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `PO-${Date.now()}-${rand}`;
}

/**
 * Aggregate duplicate product rows in a purchase order.
 */
function aggregatePurchaseItems(rawItems) {
  const map = new Map();
  for (const item of rawItems) {
    const productId = String(item.product);
    const qty = Number(item.quantity);
    const price = roundMoney(item.purchasePrice);
    const lineSubtotal = multiplyMoney(price, qty);

    if (!map.has(productId)) {
      map.set(productId, {
        product: productId,
        quantity: qty,
        subtotal: lineSubtotal,
        purchasePrice: price,
      });
    } else {
      const existing = map.get(productId);
      existing.quantity += qty;
      existing.subtotal = sumMoney([existing.subtotal, lineSubtotal]);
      existing.purchasePrice = roundMoney(existing.subtotal / existing.quantity);
    }
  }
  return Array.from(map.values());
}

/**
 * Create a Purchase Order inside an ACID MongoDB transaction.
 */
async function createPurchaseTransaction({ payload, actor, ipAddress = '' }) {
  const aggregatedItems = aggregatePurchaseItems(payload.items);
  const operationId = payload.idempotencyKey
    ? `purchase_create:${payload.idempotencyKey}`
    : `purchase_create:${crypto.randomUUID()}`;

  const createdPurchaseId = await runInTransaction(async (session) => {
    const supplier = await Supplier.findById(payload.supplier).session(session).lean();
    if (!supplier) {
      throw new AppError('Referenced supplier does not exist', 404);
    }
    if (!supplier.isActive) {
      throw new AppError(`Supplier '${supplier.supplierName}' is inactive.`, 400);
    }

    const productIds = aggregatedItems.map((i) => i.product);
    const products = await Product.find({ _id: { $in: productIds } }).session(session);
    const productMap = new Map(products.map((p) => [p._id.toString(), p]));

    const finalItems = [];
    for (const item of aggregatedItems) {
      const prod = productMap.get(item.product);
      if (!prod) {
        throw new AppError(`Product not found (${item.product}).`, 404);
      }
      if (prod.status === 'archived' || !prod.isActive) {
        throw new AppError(
          `Product '${prod.productName}' is archived/inactive and cannot be purchased.`,
          400
        );
      }
      validateQuantityForUnit(item.quantity, prod.unit, prod.productName);

      finalItems.push({
        product: prod._id,
        productNameSnapshot: prod.productName,
        skuSnapshot: prod.sku,
        unitSnapshot: prod.unit || 'pcs',
        quantity: item.quantity,
        purchasePrice: item.purchasePrice,
        subtotal: item.subtotal,
      });
    }

    const grossTotal = sumMoney(finalItems.map((i) => i.subtotal));
    const discountAmount = roundMoney(payload.discountAmount || 0);
    const taxAmount = roundMoney(payload.taxAmount || 0);
    if (discountAmount > grossTotal) {
      throw new AppError('Discount amount cannot exceed purchase subtotal.', 400);
    }
    const totalAmount = roundMoney(grossTotal - discountAmount + taxAmount);

    const paymentMethod = payload.paymentMethod || 'bank_transfer';
    const paymentStatus = payload.paymentStatus || 'paid';
    let paidAmount = totalAmount;
    if (paymentStatus === 'pending') {
      if (payload.paidAmount !== undefined && roundMoney(payload.paidAmount) !== 0) {
        throw new AppError('Pending supplier payment must have paid amount of 0.', 400);
      }
      paidAmount = 0;
    } else if (paymentStatus === 'partial') {
      paidAmount = payload.paidAmount !== undefined ? roundMoney(payload.paidAmount) : 0;
      if (paidAmount <= 0 || paidAmount >= totalAmount) {
        throw new AppError(
          'Partial supplier payment must be greater than 0 and less than total purchase amount.',
          400
        );
      }
    } else if (paymentStatus === 'paid') {
      if (payload.paidAmount !== undefined && roundMoney(payload.paidAmount) !== totalAmount) {
        throw new AppError('Paid status requires paid amount to equal total purchase amount.', 400);
      }
      paidAmount = totalAmount;
    }

    const paymentHistory =
      paidAmount > 0
        ? [
            {
              amount: paidAmount,
              paymentMethod,
              paidAt: payload.purchaseDate || new Date(),
              recordedBy: actor._id,
              note: 'Initial purchase payment',
            },
          ]
        : [];

    const companyId =
      payload.companyId || (await resolveLegacyCompanyId({ session, allowAutoTestCompany: true }));
    const invoiceNumber = generatePurchaseInvoiceNumber();

    const [purchase] = await Purchase.create(
      [
        {
          companyId,
          invoiceNumber,
          supplierInvoiceNumber: payload.supplierInvoiceNumber || '',
          supplier: payload.supplier,
          purchasedBy: actor._id,
          purchaseDate: payload.purchaseDate || new Date(),
          items: finalItems,
          discountAmount,
          taxAmount,
          totalAmount,
          paymentMethod,
          paymentStatus,
          paidAmount,
          paymentHistory,
          status: 'completed',
          notes: payload.notes || '',
        },
      ],
      { session }
    );

    for (const item of finalItems) {
      const { product: updatedProd } = await adjustProductStock({
        productId: item.product,
        delta: item.quantity,
        movementType: 'purchase_in',
        referenceType: 'Purchase',
        referenceId: purchase.invoiceNumber,
        referenceObjectId: purchase._id,
        operationId,
        reason: `Purchase ${purchase.invoiceNumber}`,
        performedBy: actor._id,
        session,
      });
      await syncLowStockNotification({ product: updatedProd, session });
    }

    await recordActivity({
      userId: actor._id,
      action: 'purchase_created',
      module: 'purchases',
      description: `Recorded purchase ${purchase.invoiceNumber} from ${supplier.supplierName} for ${totalAmount}`,
      ipAddress,
      session,
    });

    return purchase._id;
  });

  return Purchase.findById(createdPurchaseId)
    .populate('supplier', 'supplierName contactPerson phone email')
    .populate('purchasedBy', 'fullName email role')
    .populate('items.product', 'productName sku unit stockQuantity');
}

/**
 * Update a completed Purchase inside an ACID transaction.
 * Computes net stock delta per product; never deducts old stock before validating new items.
 */
async function updatePurchaseTransaction({ purchaseId, payload, actor, ipAddress = '' }) {
  const operationId = `purchase_update:${purchaseId}:${crypto.randomUUID()}`;

  await runInTransaction(async (session) => {
    const existingPurchase = await Purchase.findById(purchaseId).session(session);
    if (!existingPurchase) {
      throw new AppError('Purchase order not found', 404);
    }
    if (existingPurchase.status === 'cancelled') {
      throw new AppError('Cancelled purchases cannot be edited.', 400);
    }

    if (payload.supplier) {
      const supplier = await Supplier.findById(payload.supplier).session(session).lean();
      if (!supplier) {
        throw new AppError('Referenced supplier does not exist', 404);
      }
      existingPurchase.supplier = payload.supplier;
    }

    if (payload.items && payload.items.length > 0) {
      const aggregatedNew = aggregatePurchaseItems(payload.items);
      const oldQtyMap = new Map(
        existingPurchase.items.map((i) => [i.product.toString(), Number(i.quantity)])
      );

      const allProductIds = Array.from(
        new Set([
          ...aggregatedNew.map((i) => i.product),
          ...existingPurchase.items.map((i) => i.product.toString()),
        ])
      );
      const products = await Product.find({ _id: { $in: allProductIds } }).session(session);
      const productMap = new Map(products.map((p) => [p._id.toString(), p]));

      const finalItems = [];
      const newQtyMap = new Map();

      for (const item of aggregatedNew) {
        const prod = productMap.get(item.product);
        if (!prod) {
          throw new AppError(`Product not found (${item.product}).`, 404);
        }
        validateQuantityForUnit(item.quantity, prod.unit, prod.productName);
        newQtyMap.set(item.product, item.quantity);

        finalItems.push({
          product: prod._id,
          productNameSnapshot: prod.productName,
          skuSnapshot: prod.sku,
          quantity: item.quantity,
          purchasePrice: item.purchasePrice,
          subtotal: item.subtotal,
        });
      }

      // Apply net delta (newQty - oldQty) atomically
      for (const prodId of allProductIds) {
        const oldQty = oldQtyMap.get(prodId) || 0;
        const newQty = newQtyMap.get(prodId) || 0;
        const stockDelta = newQty - oldQty;

        if (stockDelta !== 0) {
          const { product: updatedProd } = await adjustProductStock({
            productId: prodId,
            delta: stockDelta,
            movementType: 'purchase_adjustment',
            referenceType: 'Purchase',
            referenceId: existingPurchase.invoiceNumber,
            referenceObjectId: existingPurchase._id,
            operationId,
            reason: `Purchase ${existingPurchase.invoiceNumber} updated`,
            performedBy: actor._id,
            session,
          });
          await syncLowStockNotification({ product: updatedProd, session });
        }
      }

      existingPurchase.items = finalItems;
      const subtotal = sumMoney(finalItems.map((i) => i.subtotal));
      existingPurchase.totalAmount = roundMoney(
        Math.max(
          0,
          subtotal - (existingPurchase.discountAmount || 0) + (existingPurchase.taxAmount || 0)
        )
      );
    }

    if (payload.paymentStatus) existingPurchase.paymentStatus = payload.paymentStatus;
    if (existingPurchase.paymentStatus === 'paid') {
      existingPurchase.paidAmount = existingPurchase.totalAmount;
    } else if (existingPurchase.paymentStatus === 'pending') {
      existingPurchase.paidAmount = 0;
    } else if (
      existingPurchase.paymentStatus === 'partial' &&
      existingPurchase.paidAmount !== undefined &&
      existingPurchase.paidAmount !== null
    ) {
      existingPurchase.paidAmount = Math.min(
        roundMoney(existingPurchase.paidAmount),
        existingPurchase.totalAmount
      );
      if (existingPurchase.paidAmount >= existingPurchase.totalAmount && existingPurchase.totalAmount > 0) {
        existingPurchase.paymentStatus = 'paid';
      }
    }
    if (payload.purchaseDate) existingPurchase.purchaseDate = payload.purchaseDate;
    if (payload.notes !== undefined) existingPurchase.notes = payload.notes;

    await existingPurchase.save({ session });

    await recordActivity({
      userId: actor._id,
      action: 'purchase_updated',
      module: 'purchases',
      description: `Updated purchase ${existingPurchase.invoiceNumber}`,
      ipAddress,
      session,
    });
  });

  return Purchase.findById(purchaseId)
    .populate('supplier', 'supplierName contactPerson phone email')
    .populate('purchasedBy', 'fullName email role')
    .populate('items.product', 'productName sku unit stockQuantity');
}

/**
 * Cancel a Purchase Order (preserves record; rejects if purchased stock was already sold).
 */
async function cancelPurchaseTransaction({ purchaseId, reason = '', actor, ipAddress = '' }) {
  const operationId = `purchase_cancel:${purchaseId}:${crypto.randomUUID()}`;

  await runInTransaction(async (session) => {
    const purchase = await Purchase.findById(purchaseId).session(session);
    if (!purchase) {
      throw new AppError('Purchase order not found', 404);
    }
    if (purchase.status === 'cancelled') {
      throw new AppError('Purchase order is already cancelled.', 400);
    }

    for (const item of purchase.items) {
      const { product: updatedProd } = await adjustProductStock({
        productId: item.product,
        delta: -item.quantity,
        movementType: 'purchase_cancellation',
        referenceType: 'Purchase',
        referenceId: purchase.invoiceNumber,
        referenceObjectId: purchase._id,
        operationId,
        reason: reason || `Purchase ${purchase.invoiceNumber} cancelled`,
        performedBy: actor._id,
        session,
      });
      await syncLowStockNotification({ product: updatedProd, session });
    }

    purchase.status = 'cancelled';
    purchase.cancelledAt = new Date();
    purchase.cancelledBy = actor._id;
    purchase.cancellationReason = reason || 'Purchase cancelled by administrator';
    await purchase.save({ session });

    await recordActivity({
      userId: actor._id,
      action: 'purchase_cancelled',
      module: 'purchases',
      description: `Cancelled purchase ${purchase.invoiceNumber}: ${purchase.cancellationReason}`,
      ipAddress,
      session,
    });
  });

  return Purchase.findById(purchaseId)
    .populate('supplier', 'supplierName contactPerson phone email')
    .populate('purchasedBy', 'fullName email role')
    .populate('items.product', 'productName sku unit stockQuantity');
}

/**
 * Record an additional supplier payment against a Purchase inside an ACID transaction.
 */
async function recordPurchasePaymentTransaction({ purchaseId, payload, actor, ipAddress = '' }) {
  await runInTransaction(async (session) => {
    const purchase = await Purchase.findById(purchaseId).session(session);
    if (!purchase) {
      throw new AppError('Purchase order not found', 404);
    }
    if (purchase.status === 'cancelled') {
      throw new AppError('Cannot record payment for a cancelled purchase.', 400);
    }
    if (purchase.paymentStatus === 'partial' && (purchase.paidAmount === undefined || purchase.paidAmount === null)) {
      throw new AppError(
        'Cannot append payment: legacy partial purchase lacks a recorded baseline paidAmount.',
        409
      );
    }

    const currentPaid =
      purchase.paidAmount !== undefined && purchase.paidAmount !== null
        ? roundMoney(purchase.paidAmount)
        : purchase.paymentStatus === 'paid'
        ? roundMoney(purchase.totalAmount)
        : 0;

    const addAmount = roundMoney(payload.amount);
    if (addAmount <= 0) {
      throw new AppError('Payment amount must be greater than 0.', 400);
    }

    const nextPaid = roundMoney(currentPaid + addAmount);
    if (nextPaid > roundMoney(purchase.totalAmount)) {
      throw new AppError(
        `Payment exceeds remaining balance (${roundMoney(purchase.totalAmount - currentPaid)}).`,
        400
      );
    }

    const method = payload.paymentMethod || purchase.paymentMethod || 'bank_transfer';
    purchase.paidAmount = nextPaid;
    purchase.paymentMethod = method;
    purchase.paymentStatus = nextPaid >= roundMoney(purchase.totalAmount) ? 'paid' : 'partial';
    purchase.paymentHistory.push({
      amount: addAmount,
      paymentMethod: method,
      paidAt: new Date(),
      recordedBy: actor._id,
      note: payload.note || 'Supplier payment recorded',
    });

    await purchase.save({ session });

    await recordActivity({
      userId: actor._id,
      action: 'purchase_payment_recorded',
      module: 'purchases',
      description: `Recorded supplier payment of ${addAmount} on purchase ${purchase.invoiceNumber} (status: ${purchase.paymentStatus})`,
      ipAddress,
      session,
    });
  });

  return Purchase.findById(purchaseId)
    .populate('supplier', 'supplierName contactPerson phone email')
    .populate('purchasedBy', 'fullName email role')
    .populate('items.product', 'productName sku unit stockQuantity');
}

module.exports = {
  createPurchaseTransaction,
  updatePurchaseTransaction,
  cancelPurchaseTransaction,
  recordPurchasePaymentTransaction,
};
