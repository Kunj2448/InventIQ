/**
 * Monetary & Financial Calculation Utilities
 * Uses integer paise (1 INR = 100 paise) internally to eliminate IEEE-754 floating-point rounding drift,
 * while preserving Rupee Numbers in MongoDB and JSON API contracts.
 */

function toPaise(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num)) {
    throw new Error('Monetary value must be a finite number.');
  }
  return Math.round(num * 100);
}

function fromPaise(paise) {
  return Math.round(paise) / 100;
}

function roundMoney(amount) {
  return fromPaise(toPaise(amount));
}

function multiplyMoney(unitPrice, quantity) {
  const unitPaise = toPaise(unitPrice);
  const qty = Number(quantity);
  if (!Number.isFinite(qty) || qty < 0) {
    throw new Error('Quantity must be a finite non-negative number.');
  }
  return fromPaise(Math.round(unitPaise * qty));
}

function sumMoney(amounts = []) {
  const totalPaise = amounts.reduce((sum, val) => sum + toPaise(val || 0), 0);
  return fromPaise(totalPaise);
}

/**
 * Compute authoritative sale financials from normalized line items.
 * Policy:
 * - Gross sales = sum(line subtotal)
 * - Net sales (excl. tax) = Gross sales - Discount
 * - Total payable = Net sales (excl. tax) + Tax
 * - COGS = sum(quantity * costPrice) when all items have verified costPrice
 * - Gross profit = Net sales (excl. tax) - COGS
 */
function calculateSaleFinancials({ items = [], discountAmount = 0, taxAmount = 0 }) {
  let grossPaise = 0;
  let totalCogsPaise = 0;
  let hasUnverifiedCost = false;

  const computedItems = items.map((item) => {
    const qty = Number(item.quantity);
    const sellingPaise = toPaise(item.sellingPrice);
    const subtotalPaise = Math.round(sellingPaise * qty);
    grossPaise += subtotalPaise;

    let costPrice = null;
    let costStatus = 'unavailable';
    let cogs = null;
    let grossProfit = null;

    if (item.costPrice !== null && item.costPrice !== undefined && Number.isFinite(Number(item.costPrice))) {
      const costPaise = toPaise(item.costPrice);
      const itemCogsPaise = Math.round(costPaise * qty);
      costPrice = fromPaise(costPaise);
      costStatus = 'verified';
      cogs = fromPaise(itemCogsPaise);
      grossProfit = fromPaise(subtotalPaise - itemCogsPaise);
      totalCogsPaise += itemCogsPaise;
    } else {
      hasUnverifiedCost = true;
    }

    return {
      ...item,
      sellingPrice: fromPaise(sellingPaise),
      costPrice,
      costStatus,
      subtotal: fromPaise(subtotalPaise),
      cogs,
      grossProfit,
    };
  });

  const discountPaise = toPaise(discountAmount || 0);
  const taxPaise = toPaise(taxAmount || 0);
  const netSalesExclTaxPaise = Math.max(0, grossPaise - discountPaise);
  const totalAmountPaise = netSalesExclTaxPaise + taxPaise;

  const totalCogs = hasUnverifiedCost ? null : fromPaise(totalCogsPaise);
  const totalGrossProfit = hasUnverifiedCost
    ? null
    : fromPaise(netSalesExclTaxPaise - totalCogsPaise);

  return {
    items: computedItems,
    grossAmount: fromPaise(grossPaise),
    discountAmount: fromPaise(discountPaise),
    taxAmount: fromPaise(taxPaise),
    netSalesExclTax: fromPaise(netSalesExclTaxPaise),
    totalAmount: fromPaise(totalAmountPaise),
    totalCogs,
    totalGrossProfit,
    hasUnverifiedCost,
  };
}

/**
 * Calculate gross profit margin percentage safely (handles zero/negative revenue).
 */
function calculateGrossMarginPct(grossProfit, netSalesExclTax) {
  if (grossProfit === null || grossProfit === undefined) return null;
  const rev = Number(netSalesExclTax);
  if (!Number.isFinite(rev) || rev <= 0) return 0;
  return Number(((Number(grossProfit) / rev) * 100).toFixed(2));
}

module.exports = {
  toPaise,
  fromPaise,
  roundMoney,
  multiplyMoney,
  sumMoney,
  calculateSaleFinancials,
  calculateGrossMarginPct,
};
