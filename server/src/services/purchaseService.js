const crypto = require('crypto');
const Purchase = require('../models/Purchase');
const Product = require('../models/Product');
const Supplier = require('../models/Supplier');
const Counter = require('../models/Counter');
const Setting = require('../models/Setting');
const AppError = require('../utils/appError');
const { runInTransaction } = require('../utils/transaction');
const { roundMoney, multiplyMoney, sumMoney } = require('../utils/money');
const { resolveLegacyCompanyId } = require('../utils/legacyTenantBridge');
const { assertActiveTenantAuthorization } = require('../utils/tenantAuthorization');
const { completeIdempotencyRecord } = require('../utils/idempotency');
const {
  validateQuantityForUnit,
  adjustProductStock,
  syncLowStockNotification,
  recordActivity,
} = require('./inventoryService');

async function generateScopedPurchaseInvoiceNumber(companyId, session) {
  const setting = await Setting.findOne({ companyId }).select('purchasePrefix').session(session).lean();
  const prefix = (setting?.purchasePrefix || 'PO').trim().replace(/-+$/, '') || 'PO';
  const seq = await Counter.nextSequence(companyId, 'purchase_order', session);
  const candidate = `${prefix}-${String(seq).padStart(5, '0')}`;
  const exists = await Purchase.exists({ companyId, invoiceNumber: candidate }).session(session);
  if (exists) {
    return `${candidate}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  }
  return candidate;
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
async function createPurchaseTransaction({
  payload,
  actor,
  ipAddress = '',
  companyId: explicitCompanyId = null,
  actorContext = null,
}) {
  const aggregatedItems = aggregatePurchaseItems(payload.items);
  const operationId = payload.idempotencyKey
    ? `purchase_create:${payload.idempotencyKey}`
    : `purchase_create:${crypto.randomUUID()}`;

  let resolvedCompanyId = explicitCompanyId || payload.companyId || null;

  const createdPurchaseId = await runInTransaction(async (session) => {
    const companyId =
      resolvedCompanyId || (await resolveLegacyCompanyId({ session, allowAutoTestCompany: true }));
    resolvedCompanyId = companyId;

    if (actorContext?.membershipId) {
      await assertActiveTenantAuthorization({
        companyId,
        userId: actor._id,
        membershipId: actorContext.membershipId,
        requiredPermissions: actorContext.requiredPermissions || [],
        session,
      });
    }

    const supplier = await Supplier.findOne({ _id: payload.supplier, companyId })
      .session(session)
      .lean();
    if (!supplier) {
      const existsElsewhere = await Supplier.exists({ _id: payload.supplier }).session(session);
      if (existsElsewhere) {
        throw new AppError('Referenced supplier belongs to another company.', 403);
      }
      throw new AppError('Referenced supplier does not exist', 404);
    }
    if (!supplier.isActive) {
      throw new AppError(`Supplier '${supplier.supplierName}' is inactive.`, 400);
    }

    const productIds = aggregatedItems.map((i) => i.product);
    const products = await Product.find({ _id: { $in: productIds }, companyId }).session(session);
    const productMap = new Map(products.map((p) => [p._id.toString(), p]));

    const finalItems = [];
    for (const item of aggregatedItems) {
      const prod = productMap.get(item.product);
      if (!prod) {
        const existsElsewhere = await Product.exists({ _id: item.product }).session(session);
        if (existsElsewhere) {
          throw new AppError(`Product (${item.product}) belongs to another company.`, 403);
        }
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

    const invoiceNumber =
      payload.invoiceNumber || (await generateScopedPurchaseInvoiceNumber(companyId, session));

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
        companyId,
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
      companyId,
      userId: actor._id,
      action: 'purchase_created',
      module: 'purchases',
      description: `Recorded purchase ${purchase.invoiceNumber} from ${supplier.supplierName} for ${totalAmount}`,
      ipAddress,
      session,
    });

    return purchase._id;
  });

  return Purchase.findOne({ _id: createdPurchaseId, companyId: resolvedCompanyId })
    .populate('supplier', 'supplierName contactPerson phone email')
    .populate('purchasedBy', 'fullName email role')
    .populate('items.product', 'productName sku unit stockQuantity');
}

/**
 * Update a completed Purchase inside an ACID transaction.
 * Computes net stock delta per product; never deducts old stock before validating new items.
 */
async function updatePurchaseTransaction({
  purchaseId,
  payload,
  actor,
  ipAddress = '',
  companyId: explicitCompanyId = null,
  actorContext = null,
}) {
  const operationId = `purchase_update:${purchaseId}:${crypto.randomUUID()}`;
  let resolvedCompanyId = explicitCompanyId || null;

  await runInTransaction(async (session) => {
    const purchaseFilter = explicitCompanyId
      ? { _id: purchaseId, companyId: explicitCompanyId }
      : { _id: purchaseId };
    const existingPurchase = await Purchase.findOne(purchaseFilter).session(session);
    if (!existingPurchase) {
      throw new AppError('Purchase order not found', 404);
    }
    const companyId = explicitCompanyId || existingPurchase.companyId;
    resolvedCompanyId = companyId;

    if (actorContext?.membershipId) {
      await assertActiveTenantAuthorization({
        companyId,
        userId: actor._id,
        membershipId: actorContext.membershipId,
        requiredPermissions: actorContext.requiredPermissions || [],
        session,
      });
    }

    if (existingPurchase.status === 'cancelled') {
      throw new AppError('Cancelled purchases cannot be edited.', 400);
    }

    if (payload.supplier) {
      const supplier = await Supplier.findOne({ _id: payload.supplier, companyId })
        .session(session)
        .lean();
      if (!supplier) {
        const existsElsewhere = await Supplier.exists({ _id: payload.supplier }).session(session);
        if (existsElsewhere) {
          throw new AppError('Referenced supplier belongs to another company.', 403);
        }
        throw new AppError('Referenced supplier does not exist', 404);
      }
      existingPurchase.supplier = payload.supplier;
    }

    const prevPaidAmount =
      existingPurchase.paidAmount !== undefined && existingPurchase.paidAmount !== null
        ? roundMoney(existingPurchase.paidAmount)
        : existingPurchase.paymentStatus === 'paid'
        ? roundMoney(existingPurchase.totalAmount)
        : 0;
    const hasSubsequentPayments = (existingPurchase.paymentHistory?.length || 0) > 1;
    const wasImplicitPaid =
      existingPurchase.paymentStatus === 'paid' &&
      !hasSubsequentPayments &&
      payload.paymentStatus === undefined &&
      payload.paidAmount === undefined;

    if (payload.items && payload.items.length > 0) {
      const aggregatedNew = aggregatePurchaseItems(payload.items);
      const oldQtyMap = new Map(
        existingPurchase.items.map((i) => [i.product.toString(), Number(i.quantity)])
      );
      const oldUnitMap = new Map(
        existingPurchase.items.map((i) => [i.product.toString(), i.unitSnapshot])
      );

      const allProductIds = Array.from(
        new Set([
          ...aggregatedNew.map((i) => i.product),
          ...existingPurchase.items.map((i) => i.product.toString()),
        ])
      );
      const products = await Product.find({ _id: { $in: allProductIds }, companyId }).session(session);
      const productMap = new Map(products.map((p) => [p._id.toString(), p]));

      const finalItems = [];
      const newQtyMap = new Map();

      for (const item of aggregatedNew) {
        const prod = productMap.get(item.product);
        if (!prod) {
          const existsElsewhere = await Product.exists({ _id: item.product }).session(session);
          if (existsElsewhere) {
            throw new AppError(`Product (${item.product}) belongs to another company.`, 403);
          }
          throw new AppError(`Product not found (${item.product}).`, 404);
        }
        validateQuantityForUnit(item.quantity, prod.unit, prod.productName);
        newQtyMap.set(item.product, item.quantity);

        finalItems.push({
          product: prod._id,
          productNameSnapshot: prod.productName,
          skuSnapshot: prod.sku,
          unitSnapshot: oldUnitMap.get(item.product) || prod.unit,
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
            companyId,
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
    }

    const subtotal = sumMoney(existingPurchase.items.map((i) => i.subtotal));
    const nextDiscount =
      payload.discountAmount !== undefined
        ? roundMoney(payload.discountAmount)
        : roundMoney(existingPurchase.discountAmount || 0);
    const nextTax =
      payload.taxAmount !== undefined
        ? roundMoney(payload.taxAmount)
        : roundMoney(existingPurchase.taxAmount || 0);

    if (nextDiscount > subtotal) {
      throw new AppError('Discount amount cannot exceed purchase subtotal.', 400);
    }

    existingPurchase.discountAmount = nextDiscount;
    existingPurchase.taxAmount = nextTax;
    existingPurchase.totalAmount = roundMoney(Math.max(0, subtotal - nextDiscount + nextTax));

    if (payload.supplierInvoiceNumber !== undefined) {
      existingPurchase.supplierInvoiceNumber = payload.supplierInvoiceNumber;
    }
    if (payload.paymentMethod) existingPurchase.paymentMethod = payload.paymentMethod;
    if (payload.paymentStatus) existingPurchase.paymentStatus = payload.paymentStatus;

    const totalPurchaseAmount = roundMoney(existingPurchase.totalAmount);
    if (payload.paymentStatus === 'paid' || wasImplicitPaid) {
      existingPurchase.paidAmount = totalPurchaseAmount;
    } else if (payload.paymentStatus === 'pending') {
      if ((existingPurchase.paymentHistory?.length || 0) > 0 || prevPaidAmount > 0) {
        throw new AppError('Cannot reset a purchase with recorded payments to pending.', 400);
      }
      existingPurchase.paidAmount = 0;
    } else {
      const candidatePaid =
        payload.paidAmount !== undefined ? roundMoney(payload.paidAmount) : prevPaidAmount;
      if (candidatePaid < 0) {
        throw new AppError('Paid amount cannot be negative.', 400);
      }
      if (candidatePaid > totalPurchaseAmount) {
        throw new AppError(
          `Updated purchase total (${totalPurchaseAmount}) cannot be less than the amount already paid (${candidatePaid}).`,
          400
        );
      }
      existingPurchase.paidAmount = candidatePaid;
      if (
        existingPurchase.paymentStatus === 'partial' &&
        candidatePaid >= totalPurchaseAmount &&
        totalPurchaseAmount > 0
      ) {
        existingPurchase.paymentStatus = 'paid';
      } else if (existingPurchase.paymentStatus === 'paid' && candidatePaid < totalPurchaseAmount) {
        existingPurchase.paymentStatus = candidatePaid > 0 ? 'partial' : 'pending';
      }
    }
    if (payload.purchaseDate) existingPurchase.purchaseDate = payload.purchaseDate;
    if (payload.notes !== undefined) existingPurchase.notes = payload.notes;

    await existingPurchase.save({ session });

    await recordActivity({
      companyId,
      userId: actor._id,
      action: 'purchase_updated',
      module: 'purchases',
      description: `Updated purchase ${existingPurchase.invoiceNumber}`,
      ipAddress,
      session,
    });
  });

  return Purchase.findOne({ _id: purchaseId, companyId: resolvedCompanyId })
    .populate('supplier', 'supplierName contactPerson phone email')
    .populate('purchasedBy', 'fullName email role')
    .populate('items.product', 'productName sku unit stockQuantity');
}

/**
 * Cancel a Purchase Order (preserves record; rejects if purchased stock was already sold).
 */
async function cancelPurchaseTransaction({
  purchaseId,
  reason = '',
  actor,
  ipAddress = '',
  companyId: explicitCompanyId = null,
  actorContext = null,
}) {
  const operationId = `purchase_cancel:${purchaseId}:${crypto.randomUUID()}`;
  let resolvedCompanyId = explicitCompanyId || null;

  await runInTransaction(async (session) => {
    const purchaseFilter = explicitCompanyId
      ? { _id: purchaseId, companyId: explicitCompanyId }
      : { _id: purchaseId };
    const purchase = await Purchase.findOne(purchaseFilter).session(session);
    if (!purchase) {
      throw new AppError('Purchase order not found', 404);
    }
    const companyId = explicitCompanyId || purchase.companyId;
    resolvedCompanyId = companyId;

    if (actorContext?.membershipId) {
      await assertActiveTenantAuthorization({
        companyId,
        userId: actor._id,
        membershipId: actorContext.membershipId,
        requiredPermissions: actorContext.requiredPermissions || [],
        session,
      });
    }

    if (purchase.status === 'cancelled') {
      throw new AppError('Purchase order is already cancelled.', 400);
    }

    for (const item of purchase.items) {
      const { product: updatedProd } = await adjustProductStock({
        companyId,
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
      companyId,
      userId: actor._id,
      action: 'purchase_cancelled',
      module: 'purchases',
      description: `Cancelled purchase ${purchase.invoiceNumber}: ${purchase.cancellationReason}`,
      ipAddress,
      session,
    });
  });

  return Purchase.findOne({ _id: purchaseId, companyId: resolvedCompanyId })
    .populate('supplier', 'supplierName contactPerson phone email')
    .populate('purchasedBy', 'fullName email role')
    .populate('items.product', 'productName sku unit stockQuantity');
}

/**
 * Record an additional supplier payment against a Purchase inside an ACID transaction.
 */
async function recordPurchasePaymentTransaction({
  purchaseId,
  payload,
  actor,
  ipAddress = '',
  companyId: explicitCompanyId = null,
  idempotencyRecordKey = null,
  actorContext = null,
}) {
  let resolvedCompanyId = explicitCompanyId || null;

  await runInTransaction(async (session) => {
    const purchaseFilter = explicitCompanyId
      ? { _id: purchaseId, companyId: explicitCompanyId }
      : { _id: purchaseId };
    const purchase = await Purchase.findOne(purchaseFilter).session(session);
    if (!purchase) {
      throw new AppError('Purchase order not found', 404);
    }
    const companyId = explicitCompanyId || purchase.companyId;
    resolvedCompanyId = companyId;

    if (actorContext?.membershipId) {
      await assertActiveTenantAuthorization({
        companyId,
        userId: actor._id,
        membershipId: actorContext.membershipId,
        requiredPermissions: actorContext.requiredPermissions || [],
        session,
      });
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

    if (idempotencyRecordKey) {
      await completeIdempotencyRecord(
        idempotencyRecordKey,
        200,
        {
          success: true,
          message: 'Supplier payment recorded successfully',
          data: { purchase: purchase.toObject() },
        },
        session
      );
    }

    await recordActivity({
      companyId,
      userId: actor._id,
      action: 'purchase_payment_recorded',
      module: 'purchases',
      description: `Recorded supplier payment of ${addAmount} on purchase ${purchase.invoiceNumber} (status: ${purchase.paymentStatus})`,
      ipAddress,
      session,
    });
  });

  return Purchase.findOne({ _id: purchaseId, companyId: resolvedCompanyId })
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
