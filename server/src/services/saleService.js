const crypto = require('crypto');
const Sale = require('../models/Sale');
const Product = require('../models/Product');
const Counter = require('../models/Counter');
const Setting = require('../models/Setting');
const AppError = require('../utils/appError');
const { runInTransaction } = require('../utils/transaction');
const { calculateSaleFinancials, roundMoney } = require('../utils/money');
const { resolveLegacyCompanyId } = require('../utils/legacyTenantBridge');
const { assertActiveTenantAuthorization } = require('../utils/tenantAuthorization');
const { completeIdempotencyRecord } = require('../utils/idempotency');
const {
  validateQuantityForUnit,
  adjustProductStock,
  syncLowStockNotification,
  recordActivity,
} = require('./inventoryService');

async function generateScopedSaleInvoiceNumber(companyId, session) {
  const setting = await Setting.findOne({ companyId }).select('invoicePrefix').session(session).lean();
  const prefix = (setting?.invoicePrefix || 'INV').trim().replace(/-+$/, '') || 'INV';
  const seq = await Counter.nextSequence(companyId, 'sale_invoice', session);
  const candidate = `${prefix}-${String(seq).padStart(5, '0')}`;
  const exists = await Sale.exists({ companyId, invoiceNumber: candidate }).session(session);
  if (exists) {
    return `${candidate}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  }
  return candidate;
}

/**
 * Aggregate duplicate product rows into unique product lines.
 */
function aggregateSaleItems(rawItems) {
  const map = new Map();
  for (const item of rawItems) {
    const productId = String(item.product);
    const qty = Number(item.quantity);
    if (!map.has(productId)) {
      map.set(productId, {
        product: productId,
        quantity: qty,
        requestedSellingPrice: item.sellingPrice,
      });
    } else {
      const existing = map.get(productId);
      existing.quantity += qty;
    }
  }
  return Array.from(map.values());
}

/**
 * Create a Sale inside an ACID MongoDB transaction.
 */
async function createSaleTransaction({
  payload,
  actor,
  ipAddress = '',
  companyId: explicitCompanyId = null,
  actorContext = null,
}) {
  const aggregatedItems = aggregateSaleItems(payload.items);
  const operationId = payload.idempotencyKey
    ? `sale_create:${payload.idempotencyKey}`
    : `sale_create:${crypto.randomUUID()}`;

  let resolvedCompanyId = explicitCompanyId || payload.companyId || null;

  const createdSaleId = await runInTransaction(async (session) => {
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

    const productIds = aggregatedItems.map((i) => i.product);
    const products = await Product.find({ _id: { $in: productIds }, companyId }).session(session);
    const productMap = new Map(products.map((p) => [p._id.toString(), p]));

    const canOverridePrice =
      actorContext?.isCompanyAdmin === true ||
      actor?.companyRole === 'company_admin' ||
      (!actor?.companyRole && actor?.role === 'admin');

    const normalizedForPricing = [];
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
          `Product '${prod.productName}' is archived/inactive and cannot be sold.`,
          400
        );
      }
      validateQuantityForUnit(item.quantity, prod.unit, prod.productName);

      // Staff always uses authoritative catalog sellingPrice; Company Admin may override if explicitly provided
      const authoritativeSellingPrice =
        canOverridePrice &&
        item.requestedSellingPrice !== undefined &&
        item.requestedSellingPrice !== null
          ? Number(item.requestedSellingPrice)
          : prod.sellingPrice;

      normalizedForPricing.push({
        product: prod._id,
        productNameSnapshot: prod.productName,
        skuSnapshot: prod.sku,
        unitSnapshot: prod.unit || 'pcs',
        quantity: item.quantity,
        sellingPrice: authoritativeSellingPrice,
        costPrice: prod.purchasePrice,
      });
    }

    const financials = calculateSaleFinancials({
      items: normalizedForPricing,
      discountAmount: payload.discountAmount || 0,
      taxAmount: payload.taxAmount || 0,
    });

    if (financials.discountAmount > financials.grossAmount) {
      throw new AppError('Discount amount cannot exceed gross sale amount.', 400);
    }

    const paymentStatus = payload.paymentStatus || 'paid';
    const paymentMethod = payload.paymentMethod || 'cash';
    let paidAmount = financials.totalAmount;

    if (paymentStatus === 'pending') {
      if (payload.paidAmount !== undefined && roundMoney(payload.paidAmount) !== 0) {
        throw new AppError('Pending payment must have a paid amount of 0.', 400);
      }
      paidAmount = 0;
    } else if (paymentStatus === 'partial') {
      paidAmount = payload.paidAmount !== undefined ? roundMoney(payload.paidAmount) : 0;
      if (paidAmount <= 0 || paidAmount >= financials.totalAmount) {
        throw new AppError(
          'Partial payment amount must be greater than 0 and less than total payable.',
          400
        );
      }
    } else if (paymentStatus === 'paid') {
      if (
        payload.paidAmount !== undefined &&
        roundMoney(payload.paidAmount) !== financials.totalAmount
      ) {
        throw new AppError('Paid status requires paid amount to equal total payable.', 400);
      }
      paidAmount = financials.totalAmount;
    }

    let cashTendered = null;
    let changeDue = 0;
    if (paymentMethod === 'cash' && payload.cashTendered !== undefined && payload.cashTendered !== null) {
      cashTendered = roundMoney(payload.cashTendered);
      if (cashTendered < paidAmount) {
        throw new AppError('Cash tendered cannot be less than the paid amount.', 400);
      }
      changeDue = roundMoney(cashTendered - paidAmount);
    }

    const paymentHistory =
      paidAmount > 0
        ? [
            {
              amount: paidAmount,
              paymentMethod,
              paidAt: payload.saleDate || new Date(),
              recordedBy: actor._id,
              note: 'Initial checkout payment',
            },
          ]
        : [];

    const invoiceNumber = await generateScopedSaleInvoiceNumber(companyId, session);

    const [sale] = await Sale.create(
      [
        {
          companyId,
          invoiceNumber,
          soldBy: actor._id,
          saleDate: payload.saleDate || new Date(),
          customerName: payload.customerName || '',
          customerPhone: payload.customerPhone || '',
          items: financials.items,
          grossAmount: financials.grossAmount,
          discountAmount: financials.discountAmount,
          taxAmount: financials.taxAmount,
          totalAmount: financials.totalAmount,
          totalCogs: financials.totalCogs,
          totalGrossProfit: financials.totalGrossProfit,
          hasUnverifiedCost: financials.hasUnverifiedCost,
          paymentMethod,
          paymentStatus,
          paidAmount,
          cashTendered,
          changeDue,
          paymentHistory,
          status: 'completed',
          notes: payload.notes || '',
        },
      ],
      { session }
    );

    // Deduct stock atomically and record ledger entries + low-stock alerts
    for (const item of financials.items) {
      const { product: updatedProduct } = await adjustProductStock({
        companyId,
        productId: item.product,
        delta: -item.quantity,
        movementType: 'sale_out',
        referenceType: 'Sale',
        referenceId: sale.invoiceNumber,
        referenceObjectId: sale._id,
        operationId,
        reason: `Sale ${sale.invoiceNumber}`,
        performedBy: actor._id,
        session,
        requireActive: true,
      });

      await syncLowStockNotification({
        product: updatedProduct,
        performedBy: actor._id,
        session,
      });
    }

    await recordActivity({
      companyId,
      userId: actor._id,
      action: 'sale_created',
      module: 'sales',
      description: `Completed sale ${sale.invoiceNumber} for ${financials.totalAmount} (${financials.items.length} items)`,
      ipAddress,
      session,
    });

    return sale._id;
  });

  return Sale.findOne({ _id: createdSaleId, companyId: resolvedCompanyId })
    .populate('soldBy', 'fullName email role')
    .populate('items.product', 'productName sku unit stockQuantity image');
}

/**
 * Update a completed Sale inside an ACID transaction (Admin only).
 * Computes net stock differences and validates before applying any mutation.
 */
async function updateSaleTransaction({
  saleId,
  payload,
  actor,
  ipAddress = '',
  companyId: explicitCompanyId = null,
  actorContext = null,
}) {
  const operationId = `sale_update:${saleId}:${crypto.randomUUID()}`;
  let resolvedCompanyId = explicitCompanyId || null;

  await runInTransaction(async (session) => {
    const saleFilter = explicitCompanyId
      ? { _id: saleId, companyId: explicitCompanyId }
      : { _id: saleId };
    const existingSale = await Sale.findOne(saleFilter).session(session);
    if (!existingSale) {
      throw new AppError('Sale transaction not found', 404);
    }
    const companyId = explicitCompanyId || existingSale.companyId;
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

    if (existingSale.status === 'cancelled') {
      throw new AppError('Cancelled sales cannot be edited.', 400);
    }

    const prevPaidAmount =
      existingSale.paidAmount !== undefined && existingSale.paidAmount !== null
        ? roundMoney(existingSale.paidAmount)
        : existingSale.paymentStatus === 'paid'
        ? roundMoney(existingSale.totalAmount)
        : 0;
    const hasSubsequentPayments = (existingSale.paymentHistory?.length || 0) > 1;
    const wasImplicitPaid =
      existingSale.paymentStatus === 'paid' &&
      !hasSubsequentPayments &&
      payload.paymentStatus === undefined &&
      payload.paidAmount === undefined;

    if (payload.items && payload.items.length > 0) {
      const aggregatedNew = aggregateSaleItems(payload.items);
      const oldQtyMap = new Map(
        existingSale.items.map((i) => [i.product.toString(), Number(i.quantity)])
      );
      const oldCostMap = new Map(
        existingSale.items.map((i) => [i.product.toString(), i.costPrice])
      );
      const oldUnitMap = new Map(
        existingSale.items.map((i) => [i.product.toString(), i.unitSnapshot])
      );

      const allProductIds = Array.from(
        new Set([
          ...aggregatedNew.map((i) => i.product),
          ...existingSale.items.map((i) => i.product.toString()),
        ])
      );
      const products = await Product.find({ _id: { $in: allProductIds }, companyId }).session(session);
      const productMap = new Map(products.map((p) => [p._id.toString(), p]));

      const normalizedForPricing = [];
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

        const hasOldCost = oldCostMap.has(item.product);
        const prevCost = oldCostMap.get(item.product);
        normalizedForPricing.push({
          product: prod._id,
          productNameSnapshot: prod.productName,
          skuSnapshot: prod.sku,
          unitSnapshot: oldUnitMap.get(item.product) || prod.unit,
          quantity: item.quantity,
          sellingPrice:
            item.requestedSellingPrice !== undefined
              ? Number(item.requestedSellingPrice)
              : prod.sellingPrice,
          costPrice: hasOldCost ? prevCost : prod.purchasePrice,
        });
      }

      // Compute net stock delta per product (oldQty - newQty)
      for (const prodId of allProductIds) {
        const oldQty = oldQtyMap.get(prodId) || 0;
        const newQty = newQtyMap.get(prodId) || 0;
        const stockDelta = oldQty - newQty; // positive restores stock, negative deducts additional stock

        if (stockDelta !== 0) {
          const { product: updatedProduct } = await adjustProductStock({
            companyId,
            productId: prodId,
            delta: stockDelta,
            movementType: 'sale_adjustment',
            referenceType: 'Sale',
            referenceId: existingSale.invoiceNumber,
            referenceObjectId: existingSale._id,
            operationId,
            reason: `Sale ${existingSale.invoiceNumber} updated`,
            performedBy: actor._id,
            session,
            requireActive: stockDelta < 0,
          });

          await syncLowStockNotification({
            product: updatedProduct,
            performedBy: actor._id,
            session,
          });
        }
      }

      const financials = calculateSaleFinancials({
        items: normalizedForPricing,
        discountAmount:
          payload.discountAmount !== undefined
            ? payload.discountAmount
            : existingSale.discountAmount || 0,
        taxAmount:
          payload.taxAmount !== undefined ? payload.taxAmount : existingSale.taxAmount || 0,
      });

      if (financials.discountAmount > financials.grossAmount) {
        throw new AppError('Discount amount cannot exceed gross sale amount.', 400);
      }

      existingSale.items = financials.items;
      existingSale.grossAmount = financials.grossAmount;
      existingSale.discountAmount = financials.discountAmount;
      existingSale.taxAmount = financials.taxAmount;
      existingSale.totalAmount = financials.totalAmount;
      existingSale.totalCogs = financials.totalCogs;
      existingSale.totalGrossProfit = financials.totalGrossProfit;
      existingSale.hasUnverifiedCost = financials.hasUnverifiedCost;
    } else if (payload.discountAmount !== undefined || payload.taxAmount !== undefined) {
      const existingNormalized = existingSale.items.map((item) => ({
        product: item.product,
        productNameSnapshot: item.productNameSnapshot,
        skuSnapshot: item.skuSnapshot,
        unitSnapshot: item.unitSnapshot,
        quantity: item.quantity,
        sellingPrice: item.sellingPrice,
        costPrice: item.costPrice,
      }));

      const financials = calculateSaleFinancials({
        items: existingNormalized,
        discountAmount:
          payload.discountAmount !== undefined
            ? payload.discountAmount
            : existingSale.discountAmount || 0,
        taxAmount:
          payload.taxAmount !== undefined ? payload.taxAmount : existingSale.taxAmount || 0,
      });

      if (financials.discountAmount > financials.grossAmount) {
        throw new AppError('Discount amount cannot exceed gross sale amount.', 400);
      }

      existingSale.discountAmount = financials.discountAmount;
      existingSale.taxAmount = financials.taxAmount;
      existingSale.totalAmount = financials.totalAmount;
      existingSale.totalGrossProfit = financials.totalGrossProfit;
    }

    if (payload.paymentMethod) existingSale.paymentMethod = payload.paymentMethod;
    if (payload.paymentStatus) existingSale.paymentStatus = payload.paymentStatus;

    const effectiveStatus = existingSale.paymentStatus;
    const totalSaleAmount = roundMoney(existingSale.totalAmount);
    if (payload.paymentStatus === 'paid' || wasImplicitPaid) {
      existingSale.paidAmount = totalSaleAmount;
    } else if (payload.paymentStatus === 'pending') {
      if ((existingSale.paymentHistory?.length || 0) > 0 || prevPaidAmount > 0) {
        throw new AppError('Cannot reset a sale with recorded payments to pending.', 400);
      }
      existingSale.paidAmount = 0;
    } else {
      const nextPaid =
        payload.paidAmount !== undefined ? roundMoney(payload.paidAmount) : prevPaidAmount;
      if (nextPaid < 0) {
        throw new AppError('Paid amount cannot be negative.', 400);
      }
      if (nextPaid > totalSaleAmount) {
        throw new AppError(
          `Updated sale total (${totalSaleAmount}) cannot be less than the amount already paid (${nextPaid}).`,
          400
        );
      }
      existingSale.paidAmount = nextPaid;
      if (effectiveStatus === 'partial' && nextPaid >= totalSaleAmount && totalSaleAmount > 0) {
        existingSale.paymentStatus = 'paid';
      } else if (effectiveStatus === 'paid' && nextPaid < totalSaleAmount) {
        existingSale.paymentStatus = nextPaid > 0 ? 'partial' : 'pending';
      }
    }

    if (payload.saleDate) existingSale.saleDate = payload.saleDate;
    if (payload.customerName !== undefined) existingSale.customerName = payload.customerName;
    if (payload.customerPhone !== undefined) existingSale.customerPhone = payload.customerPhone;
    if (payload.notes !== undefined) existingSale.notes = payload.notes;

    await existingSale.save({ session });

    await recordActivity({
      companyId,
      userId: actor._id,
      action: 'sale_updated',
      module: 'sales',
      description: `Updated sale ${existingSale.invoiceNumber}`,
      ipAddress,
      session,
    });
  });

  return Sale.findOne({ _id: saleId, companyId: resolvedCompanyId })
    .populate('soldBy', 'fullName email role')
    .populate('items.product', 'productName sku unit stockQuantity image');
}

/**
 * Cancel a Sale transaction (preserves historical record, restores stock, records ledger reversal).
 */
async function cancelSaleTransaction({
  saleId,
  reason = '',
  actor,
  ipAddress = '',
  companyId: explicitCompanyId = null,
  actorContext = null,
}) {
  const operationId = `sale_cancel:${saleId}:${crypto.randomUUID()}`;
  let resolvedCompanyId = explicitCompanyId || null;

  await runInTransaction(async (session) => {
    const saleFilter = explicitCompanyId
      ? { _id: saleId, companyId: explicitCompanyId }
      : { _id: saleId };
    const sale = await Sale.findOne(saleFilter).session(session);
    if (!sale) {
      throw new AppError('Sale transaction not found', 404);
    }
    const companyId = explicitCompanyId || sale.companyId;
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

    if (sale.status === 'cancelled') {
      throw new AppError('Sale transaction is already cancelled.', 400);
    }

    for (const item of sale.items) {
      const { product: updatedProduct } = await adjustProductStock({
        companyId,
        productId: item.product,
        delta: item.quantity,
        movementType: 'sale_cancellation',
        referenceType: 'Sale',
        referenceId: sale.invoiceNumber,
        referenceObjectId: sale._id,
        operationId,
        reason: reason || `Sale ${sale.invoiceNumber} cancelled`,
        performedBy: actor._id,
        session,
      });
      await syncLowStockNotification({
        product: updatedProduct,
        performedBy: actor._id,
        session,
      });
    }

    sale.status = 'cancelled';
    sale.cancelledAt = new Date();
    sale.cancelledBy = actor._id;
    sale.cancellationReason = reason || 'Sale cancelled by administrator';
    await sale.save({ session });

    await recordActivity({
      companyId,
      userId: actor._id,
      action: 'sale_cancelled',
      module: 'sales',
      description: `Cancelled sale ${sale.invoiceNumber}: ${sale.cancellationReason}`,
      ipAddress,
      session,
    });
  });

  return Sale.findOne({ _id: saleId, companyId: resolvedCompanyId })
    .populate('soldBy', 'fullName email role')
    .populate('items.product', 'productName sku unit stockQuantity image');
}

/**
 * Record an additional customer payment against a Sale inside an ACID transaction.
 */
async function recordSalePaymentTransaction({
  saleId,
  payload,
  actor,
  ipAddress = '',
  companyId: explicitCompanyId = null,
  idempotencyRecordKey = null,
  actorContext = null,
}) {
  let resolvedCompanyId = explicitCompanyId || null;

  await runInTransaction(async (session) => {
    const saleFilter = explicitCompanyId
      ? { _id: saleId, companyId: explicitCompanyId }
      : { _id: saleId };
    const sale = await Sale.findOne(saleFilter).session(session);
    if (!sale) {
      throw new AppError('Sale transaction not found', 404);
    }
    const companyId = explicitCompanyId || sale.companyId;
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

    if (sale.status === 'cancelled') {
      throw new AppError('Cannot record payment for a cancelled sale.', 400);
    }
    if (sale.paymentStatus === 'partial' && (sale.paidAmount === undefined || sale.paidAmount === null)) {
      throw new AppError(
        'Cannot append payment: legacy partial sale lacks a recorded baseline paidAmount.',
        409
      );
    }

    const currentPaid =
      sale.paidAmount !== undefined && sale.paidAmount !== null
        ? roundMoney(sale.paidAmount)
        : sale.paymentStatus === 'paid'
        ? roundMoney(sale.totalAmount)
        : 0;

    const addAmount = roundMoney(payload.amount);
    if (addAmount <= 0) {
      throw new AppError('Payment amount must be greater than 0.', 400);
    }

    const nextPaid = roundMoney(currentPaid + addAmount);
    if (nextPaid > roundMoney(sale.totalAmount)) {
      throw new AppError(
        `Payment exceeds remaining balance (${roundMoney(sale.totalAmount - currentPaid)}).`,
        400
      );
    }

    const method = payload.paymentMethod || sale.paymentMethod || 'cash';
    if (method === 'cash' && payload.cashTendered !== undefined && payload.cashTendered !== null) {
      const tendered = roundMoney(payload.cashTendered);
      if (tendered < addAmount) {
        throw new AppError('Cash tendered cannot be less than payment amount.', 400);
      }
    }

    sale.paidAmount = nextPaid;
    sale.paymentMethod = method;
    sale.paymentStatus = nextPaid >= roundMoney(sale.totalAmount) ? 'paid' : 'partial';
    sale.paymentHistory.push({
      amount: addAmount,
      paymentMethod: method,
      paidAt: new Date(),
      recordedBy: actor._id,
      note: payload.note || 'Subsequent payment recorded',
    });

    await sale.save({ session });

    if (idempotencyRecordKey) {
      await completeIdempotencyRecord(
        idempotencyRecordKey,
        200,
        {
          success: true,
          message: 'Payment recorded successfully',
          data: { sale: sale.toObject() },
        },
        session
      );
    }

    await recordActivity({
      companyId,
      userId: actor._id,
      action: 'sale_payment_recorded',
      module: 'sales',
      description: `Recorded payment of ${addAmount} on sale ${sale.invoiceNumber} (status: ${sale.paymentStatus})`,
      ipAddress,
      session,
    });
  });

  return Sale.findOne({ _id: saleId, companyId: resolvedCompanyId })
    .populate('soldBy', 'fullName email role')
    .populate('items.product', 'productName sku unit stockQuantity image');
}

module.exports = {
  createSaleTransaction,
  updateSaleTransaction,
  cancelSaleTransaction,
  recordSalePaymentTransaction,
};
