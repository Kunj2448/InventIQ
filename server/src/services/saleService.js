const crypto = require('crypto');
const Sale = require('../models/Sale');
const Product = require('../models/Product');
const AppError = require('../utils/appError');
const { runInTransaction } = require('../utils/transaction');
const { calculateSaleFinancials } = require('../utils/money');
const {
  validateQuantityForUnit,
  adjustProductStock,
  syncLowStockNotification,
  recordActivity,
} = require('./inventoryService');

function generateSaleInvoiceNumber() {
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `INV-${Date.now()}-${rand}`;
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
}) {
  const aggregatedItems = aggregateSaleItems(payload.items);
  const operationId = payload.idempotencyKey
    ? `sale_create:${payload.idempotencyKey}`
    : `sale_create:${crypto.randomUUID()}`;

  const createdSaleId = await runInTransaction(async (session) => {
    const productIds = aggregatedItems.map((i) => i.product);
    const products = await Product.find({ _id: { $in: productIds } }).session(session);
    const productMap = new Map(products.map((p) => [p._id.toString(), p]));

    const normalizedForPricing = [];
    for (const item of aggregatedItems) {
      const prod = productMap.get(item.product);
      if (!prod) {
        throw new AppError(`Product not found (${item.product}).`, 404);
      }
      if (prod.status === 'archived' || !prod.isActive) {
        throw new AppError(
          `Product '${prod.productName}' is archived/inactive and cannot be sold.`,
          400
        );
      }
      validateQuantityForUnit(item.quantity, prod.unit, prod.productName);

      // Staff always uses authoritative catalog sellingPrice; Admin may override if explicitly provided
      const authoritativeSellingPrice =
        actor.role === 'admin' &&
        item.requestedSellingPrice !== undefined &&
        item.requestedSellingPrice !== null
          ? Number(item.requestedSellingPrice)
          : prod.sellingPrice;

      normalizedForPricing.push({
        product: prod._id,
        productNameSnapshot: prod.productName,
        skuSnapshot: prod.sku,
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

    const invoiceNumber = generateSaleInvoiceNumber();

    const [sale] = await Sale.create(
      [
        {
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
          paymentMethod: payload.paymentMethod || 'cash',
          paymentStatus: payload.paymentStatus || 'paid',
          status: 'completed',
          notes: payload.notes || '',
        },
      ],
      { session }
    );

    // Deduct stock atomically and record ledger entries + low-stock alerts
    for (const item of financials.items) {
      const { product: updatedProduct } = await adjustProductStock({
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
      userId: actor._id,
      action: 'sale_created',
      module: 'sales',
      description: `Completed sale ${sale.invoiceNumber} for ${financials.totalAmount} (${financials.items.length} items)`,
      ipAddress,
      session,
    });

    return sale._id;
  });

  return Sale.findById(createdSaleId)
    .populate('soldBy', 'fullName email role')
    .populate('items.product', 'productName sku unit stockQuantity image');
}

/**
 * Update a completed Sale inside an ACID transaction (Admin only).
 * Computes net stock differences and validates before applying any mutation.
 */
async function updateSaleTransaction({ saleId, payload, actor, ipAddress = '' }) {
  const operationId = `sale_update:${saleId}:${crypto.randomUUID()}`;

  await runInTransaction(async (session) => {
    const existingSale = await Sale.findById(saleId).session(session);
    if (!existingSale) {
      throw new AppError('Sale transaction not found', 404);
    }
    if (existingSale.status === 'cancelled') {
      throw new AppError('Cancelled sales cannot be edited.', 400);
    }

    if (payload.items && payload.items.length > 0) {
      const aggregatedNew = aggregateSaleItems(payload.items);
      const oldQtyMap = new Map(
        existingSale.items.map((i) => [i.product.toString(), Number(i.quantity)])
      );
      const oldCostMap = new Map(
        existingSale.items.map((i) => [i.product.toString(), i.costPrice])
      );

      const allProductIds = Array.from(
        new Set([
          ...aggregatedNew.map((i) => i.product),
          ...existingSale.items.map((i) => i.product.toString()),
        ])
      );
      const products = await Product.find({ _id: { $in: allProductIds } }).session(session);
      const productMap = new Map(products.map((p) => [p._id.toString(), p]));

      const normalizedForPricing = [];
      const newQtyMap = new Map();

      for (const item of aggregatedNew) {
        const prod = productMap.get(item.product);
        if (!prod) {
          throw new AppError(`Product not found (${item.product}).`, 404);
        }
        validateQuantityForUnit(item.quantity, prod.unit, prod.productName);
        newQtyMap.set(item.product, item.quantity);

        const prevCost = oldCostMap.get(item.product);
        normalizedForPricing.push({
          product: prod._id,
          productNameSnapshot: prod.productName,
          skuSnapshot: prod.sku,
          quantity: item.quantity,
          sellingPrice:
            item.requestedSellingPrice !== undefined
              ? Number(item.requestedSellingPrice)
              : prod.sellingPrice,
          costPrice: prevCost !== undefined && prevCost !== null ? prevCost : prod.purchasePrice,
        });
      }

      // Compute net stock delta per product (oldQty - newQty)
      for (const prodId of allProductIds) {
        const oldQty = oldQtyMap.get(prodId) || 0;
        const newQty = newQtyMap.get(prodId) || 0;
        const stockDelta = oldQty - newQty; // positive restores stock, negative deducts additional stock

        if (stockDelta !== 0) {
          const { product: updatedProduct } = await adjustProductStock({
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

          if (stockDelta < 0) {
            await syncLowStockNotification({
              product: updatedProduct,
              performedBy: actor._id,
              session,
            });
          }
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
    }

    if (payload.paymentMethod) existingSale.paymentMethod = payload.paymentMethod;
    if (payload.paymentStatus) existingSale.paymentStatus = payload.paymentStatus;
    if (payload.saleDate) existingSale.saleDate = payload.saleDate;
    if (payload.customerName !== undefined) existingSale.customerName = payload.customerName;
    if (payload.customerPhone !== undefined) existingSale.customerPhone = payload.customerPhone;
    if (payload.notes !== undefined) existingSale.notes = payload.notes;

    await existingSale.save({ session });

    await recordActivity({
      userId: actor._id,
      action: 'sale_updated',
      module: 'sales',
      description: `Updated sale ${existingSale.invoiceNumber}`,
      ipAddress,
      session,
    });
  });

  return Sale.findById(saleId)
    .populate('soldBy', 'fullName email role')
    .populate('items.product', 'productName sku unit stockQuantity image');
}

/**
 * Cancel a Sale transaction (preserves historical record, restores stock, records ledger reversal).
 */
async function cancelSaleTransaction({ saleId, reason = '', actor, ipAddress = '' }) {
  const operationId = `sale_cancel:${saleId}:${crypto.randomUUID()}`;

  await runInTransaction(async (session) => {
    const sale = await Sale.findById(saleId).session(session);
    if (!sale) {
      throw new AppError('Sale transaction not found', 404);
    }
    if (sale.status === 'cancelled') {
      throw new AppError('Sale transaction is already cancelled.', 400);
    }

    for (const item of sale.items) {
      await adjustProductStock({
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
    }

    sale.status = 'cancelled';
    sale.cancelledAt = new Date();
    sale.cancelledBy = actor._id;
    sale.cancellationReason = reason || 'Sale cancelled by administrator';
    await sale.save({ session });

    await recordActivity({
      userId: actor._id,
      action: 'sale_cancelled',
      module: 'sales',
      description: `Cancelled sale ${sale.invoiceNumber}: ${sale.cancellationReason}`,
      ipAddress,
      session,
    });
  });

  return Sale.findById(saleId)
    .populate('soldBy', 'fullName email role')
    .populate('items.product', 'productName sku unit stockQuantity image');
}

module.exports = {
  createSaleTransaction,
  updateSaleTransaction,
  cancelSaleTransaction,
};
