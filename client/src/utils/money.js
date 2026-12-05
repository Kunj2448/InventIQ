/**
 * Client-side monetary helpers using integer paise to match server-authoritative arithmetic.
 */
export function toPaise(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100);
}

export function fromPaise(paise) {
  return Math.round(paise) / 100;
}

export function roundMoney(amount) {
  return fromPaise(toPaise(amount));
}

export function createIdempotencyKey() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `iq-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function calculateCartTotals(items = [], discountAmount = 0, taxAmount = 0) {
  const grossPaise = items.reduce((sum, item) => {
    const unitPaise = toPaise(item.unitPrice ?? item.sellingPrice ?? item.purchasePrice ?? 0);
    const qty = Number(item.quantity || 0);
    return sum + Math.round(unitPaise * qty);
  }, 0);
  const discountPaise = Math.max(0, toPaise(discountAmount || 0));
  const taxPaise = Math.max(0, toPaise(taxAmount || 0));
  const netPaise = Math.max(0, grossPaise - discountPaise);
  const totalPaise = netPaise + taxPaise;

  return {
    grossAmount: fromPaise(grossPaise),
    subtotal: fromPaise(grossPaise),
    discountAmount: fromPaise(discountPaise),
    netSales: fromPaise(netPaise),
    taxAmount: fromPaise(taxPaise),
    totalPayable: fromPaise(totalPaise),
    totalAmount: fromPaise(totalPaise),
  };
}
