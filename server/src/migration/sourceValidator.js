const { ObjectId } = require('mongodb');

function isValidOid(val) {
  if (!val) return false;
  if (val instanceof ObjectId) return true;
  return typeof val === 'string' && ObjectId.isValid(val);
}

function toIdStr(val) {
  return val ? String(val) : '';
}

function isFiniteNonNegative(val) {
  return typeof val === 'number' && Number.isFinite(val) && val >= 0;
}

/**
 * Comprehensive read-only pre-migration validator for InventIQ 2.0 source databases.
 * Never mutates, repairs, or fabricates source records.
 */
async function validateSourceDatabase(sourceDb) {
  const blockingErrors = [];
  const warnings = [];
  const historicalLimitations = [];

  const [
    users,
    categories,
    suppliers,
    products,
    purchases,
    sales,
    inventoryLogs,
    notifications,
    activityLogs,
    settings,
    sessions,
    idempotencyRecords,
  ] = await Promise.all([
    sourceDb.collection('users').find({}).toArray(),
    sourceDb.collection('categories').find({}).toArray(),
    sourceDb.collection('suppliers').find({}).toArray(),
    sourceDb.collection('products').find({}).toArray(),
    sourceDb.collection('purchases').find({}).toArray(),
    sourceDb.collection('sales').find({}).toArray(),
    sourceDb.collection('inventorylogs').find({}).toArray(),
    sourceDb.collection('notifications').find({}).toArray(),
    sourceDb.collection('activitylogs').find({}).toArray(),
    sourceDb.collection('settings').find({}).toArray(),
    sourceDb.collection('sessions').find({}).toArray(),
    sourceDb.collection('idempotencyrecords').find({}).toArray(),
  ]);

  const userIds = new Set(users.map((u) => toIdStr(u._id)));
  const categoryIds = new Set(categories.map((c) => toIdStr(c._id)));
  const supplierIds = new Set(suppliers.map((s) => toIdStr(s._id)));
  const productIds = new Set(products.map((p) => toIdStr(p._id)));

  // 1. Settings check
  if (settings.length === 0) {
    blockingErrors.push({ code: 'MISSING_SETTINGS', message: 'Source database has no settings document.' });
  } else if (settings.length > 1) {
    blockingErrors.push({
      code: 'MULTIPLE_SETTINGS',
      message: `Source database has ${settings.length} settings documents; expected exactly 1.`,
    });
  }

  // 2. Users validation
  const seenEmails = new Set();
  const seenEmpIds = new Set();
  const activeAdmins = [];
  for (const u of users) {
    if (!u.fullName || !u.email || !u.password) {
      blockingErrors.push({
        code: 'USER_MISSING_REQUIRED',
        id: toIdStr(u._id),
        message: 'User missing required fullName, email, or password hash.',
      });
    }
    const normEmail = String(u.email || '').trim().toLowerCase();
    if (normEmail) {
      if (seenEmails.has(normEmail)) {
        blockingErrors.push({ code: 'DUPLICATE_EMAIL', id: toIdStr(u._id), message: 'Duplicate normalized email detected.' });
      }
      seenEmails.add(normEmail);
    }
    const empId = String(u.employeeId || '').trim().toUpperCase();
    if (empId) {
      if (seenEmpIds.has(empId)) {
        blockingErrors.push({ code: 'DUPLICATE_EMPLOYEE_ID', id: toIdStr(u._id), message: `Duplicate employeeId "${empId}".` });
      }
      seenEmpIds.add(empId);
    }
    if (!['admin', 'staff'].includes(u.role)) {
      blockingErrors.push({ code: 'INVALID_USER_ROLE', id: toIdStr(u._id), message: `Invalid legacy role "${u.role}".` });
    }
    if (u.role === 'admin' && u.isActive !== false) {
      activeAdmins.push(u);
    }
  }
  if (activeAdmins.length === 0) {
    blockingErrors.push({ code: 'NO_ACTIVE_ADMIN', message: 'No active legacy admin user found to own the migrated company.' });
  } else if (activeAdmins.length > 1) {
    warnings.push({
      code: 'MULTIPLE_ADMINS',
      count: activeAdmins.length,
      message: 'Multiple active legacy admins found; explicit --owner-user-id is recommended.',
    });
  }

  // 3. Categories validation
  const seenCatNames = new Set();
  for (const c of categories) {
    const name = String(c.categoryName || '').trim();
    if (!name) {
      blockingErrors.push({ code: 'CATEGORY_MISSING_NAME', id: toIdStr(c._id), message: 'Category missing categoryName.' });
    } else if (seenCatNames.has(name.toLowerCase())) {
      blockingErrors.push({ code: 'DUPLICATE_CATEGORY', id: toIdStr(c._id), message: `Duplicate category "${name}".` });
    } else {
      seenCatNames.add(name.toLowerCase());
    }
  }

  // 4. Suppliers validation
  for (const s of suppliers) {
    if (!s.supplierName || !s.email || !s.phone || !s.address) {
      blockingErrors.push({
        code: 'SUPPLIER_MISSING_REQUIRED',
        id: toIdStr(s._id),
        message: 'Supplier missing required supplierName, email, phone, or address.',
      });
    }
  }

  // 5. Products validation
  const seenSkus = new Set();
  const seenBarcodes = new Set();
  for (const p of products) {
    const sku = String(p.sku || '').trim().toUpperCase();
    if (!p.productName || !sku) {
      blockingErrors.push({ code: 'PRODUCT_MISSING_REQUIRED', id: toIdStr(p._id), message: 'Product missing name or SKU.' });
    } else if (seenSkus.has(sku)) {
      blockingErrors.push({ code: 'DUPLICATE_SKU', id: toIdStr(p._id), message: `Duplicate SKU "${sku}".` });
    } else {
      seenSkus.add(sku);
    }

    const barcode = String(p.barcode || '').trim();
    if (barcode) {
      if (seenBarcodes.has(barcode)) {
        blockingErrors.push({ code: 'DUPLICATE_BARCODE', id: toIdStr(p._id), message: `Duplicate barcode "${barcode}".` });
      }
      seenBarcodes.add(barcode);
    }

    if (!isValidOid(p.category) || !categoryIds.has(toIdStr(p.category))) {
      blockingErrors.push({ code: 'MISSING_CATEGORY_REF', id: toIdStr(p._id), message: 'Product references missing category.' });
    }
    if (!isValidOid(p.supplier) || !supplierIds.has(toIdStr(p.supplier))) {
      blockingErrors.push({ code: 'MISSING_SUPPLIER_REF', id: toIdStr(p._id), message: 'Product references missing supplier.' });
    }
    if (!isFiniteNonNegative(p.purchasePrice) || !isFiniteNonNegative(p.sellingPrice)) {
      blockingErrors.push({ code: 'INVALID_PRODUCT_PRICE', id: toIdStr(p._id), message: 'Product has invalid purchasePrice or sellingPrice.' });
    }
    if (!isFiniteNonNegative(p.stockQuantity)) {
      blockingErrors.push({ code: 'NEGATIVE_OR_INVALID_STOCK', id: toIdStr(p._id), message: 'Product has negative or invalid stockQuantity.' });
    }
  }

  // 6. Purchases validation
  const seenPurchaseInvoices = new Set();
  let unverifiedPartialPurchaseCount = 0;
  for (const pur of purchases) {
    const inv = String(pur.invoiceNumber || '').trim().toUpperCase();
    if (!inv) {
      blockingErrors.push({ code: 'PURCHASE_MISSING_INVOICE', id: toIdStr(pur._id), message: 'Purchase missing invoiceNumber.' });
    } else if (seenPurchaseInvoices.has(inv)) {
      blockingErrors.push({ code: 'DUPLICATE_PURCHASE_INVOICE', id: toIdStr(pur._id), message: `Duplicate purchase invoice "${inv}".` });
    } else {
      seenPurchaseInvoices.add(inv);
    }
    if (!isValidOid(pur.supplier) || !supplierIds.has(toIdStr(pur.supplier))) {
      blockingErrors.push({ code: 'PURCHASE_MISSING_SUPPLIER', id: toIdStr(pur._id), message: 'Purchase references missing supplier.' });
    }
    if (!isValidOid(pur.purchasedBy) || !userIds.has(toIdStr(pur.purchasedBy))) {
      blockingErrors.push({ code: 'PURCHASE_MISSING_ACTOR', id: toIdStr(pur._id), message: 'Purchase references missing user.' });
    }
    if (!isFiniteNonNegative(pur.totalAmount)) {
      blockingErrors.push({ code: 'INVALID_PURCHASE_TOTAL', id: toIdStr(pur._id), message: 'Purchase has invalid totalAmount.' });
    }
    if (!Array.isArray(pur.items) || pur.items.length === 0) {
      blockingErrors.push({ code: 'PURCHASE_NO_ITEMS', id: toIdStr(pur._id), message: 'Purchase has no line items.' });
    } else {
      for (const item of pur.items) {
        if (!isValidOid(item.product) || !productIds.has(toIdStr(item.product))) {
          blockingErrors.push({ code: 'PURCHASE_MISSING_PRODUCT', id: toIdStr(pur._id), message: 'Purchase item references missing product.' });
        }
        if (typeof item.quantity !== 'number' || !Number.isFinite(item.quantity) || item.quantity <= 0) {
          blockingErrors.push({ code: 'INVALID_PURCHASE_QTY', id: toIdStr(pur._id), message: 'Purchase item has invalid quantity.' });
        }
        if (!isFiniteNonNegative(item.purchasePrice) || !isFiniteNonNegative(item.subtotal)) {
          blockingErrors.push({ code: 'INVALID_PURCHASE_ITEM_MONEY', id: toIdStr(pur._id), message: 'Purchase item has invalid monetary value.' });
        }
      }
    }
    if (pur.paymentStatus === 'partial' && (pur.paidAmount === undefined || pur.paidAmount === null)) {
      unverifiedPartialPurchaseCount += 1;
    } else if (pur.paidAmount !== undefined && pur.paidAmount !== null && !isFiniteNonNegative(pur.paidAmount)) {
      blockingErrors.push({ code: 'INVALID_PURCHASE_PAID_AMOUNT', id: toIdStr(pur._id), message: 'Purchase has negative paidAmount.' });
    }
  }
  if (unverifiedPartialPurchaseCount > 0) {
    historicalLimitations.push({
      code: 'HISTORICAL_UNVERIFIED_PARTIAL_PURCHASES',
      count: unverifiedPartialPurchaseCount,
      message: 'Historical partial purchases without paidAmount will be preserved as-is without fabrication.',
    });
  }

  // 7. Sales validation
  const seenSaleInvoices = new Set();
  let unverifiedCostSaleCount = 0;
  for (const s of sales) {
    const inv = String(s.invoiceNumber || '').trim().toUpperCase();
    if (!inv) {
      blockingErrors.push({ code: 'SALE_MISSING_INVOICE', id: toIdStr(s._id), message: 'Sale missing invoiceNumber.' });
    } else if (seenSaleInvoices.has(inv)) {
      blockingErrors.push({ code: 'DUPLICATE_SALE_INVOICE', id: toIdStr(s._id), message: `Duplicate sale invoice "${inv}".` });
    } else {
      seenSaleInvoices.add(inv);
    }
    if (!isValidOid(s.soldBy) || !userIds.has(toIdStr(s.soldBy))) {
      blockingErrors.push({ code: 'SALE_MISSING_ACTOR', id: toIdStr(s._id), message: 'Sale references missing user.' });
    }
    if (!isFiniteNonNegative(s.totalAmount)) {
      blockingErrors.push({ code: 'INVALID_SALE_TOTAL', id: toIdStr(s._id), message: 'Sale has invalid totalAmount.' });
    }
    if (!Array.isArray(s.items) || s.items.length === 0) {
      blockingErrors.push({ code: 'SALE_NO_ITEMS', id: toIdStr(s._id), message: 'Sale has no line items.' });
    } else {
      for (const item of s.items) {
        if (!isValidOid(item.product) || !productIds.has(toIdStr(item.product))) {
          blockingErrors.push({ code: 'SALE_MISSING_PRODUCT', id: toIdStr(s._id), message: 'Sale item references missing product.' });
        }
        if (typeof item.quantity !== 'number' || !Number.isFinite(item.quantity) || item.quantity <= 0) {
          blockingErrors.push({ code: 'INVALID_SALE_QTY', id: toIdStr(s._id), message: 'Sale item has invalid quantity.' });
        }
        if (!isFiniteNonNegative(item.sellingPrice) || !isFiniteNonNegative(item.subtotal)) {
          blockingErrors.push({ code: 'INVALID_SALE_ITEM_MONEY', id: toIdStr(s._id), message: 'Sale item has invalid monetary value.' });
        }
      }
    }
    if (s.hasUnverifiedCost) {
      unverifiedCostSaleCount += 1;
    }
  }
  if (unverifiedCostSaleCount > 0) {
    historicalLimitations.push({
      code: 'HISTORICAL_UNVERIFIED_SALE_COST',
      count: unverifiedCostSaleCount,
      message: 'Historical sales with unverified cost will be preserved without recalculation.',
    });
  }

  // 8. InventoryLogs validation
  for (const log of inventoryLogs) {
    if (!isValidOid(log.product) || !productIds.has(toIdStr(log.product))) {
      blockingErrors.push({ code: 'LOG_MISSING_PRODUCT', id: toIdStr(log._id), message: 'InventoryLog references missing product.' });
    }
    if (!isValidOid(log.performedBy) || !userIds.has(toIdStr(log.performedBy))) {
      blockingErrors.push({ code: 'LOG_MISSING_ACTOR', id: toIdStr(log._id), message: 'InventoryLog references missing user.' });
    }
  }

  return {
    valid: blockingErrors.length === 0,
    counts: {
      users: users.length,
      categories: categories.length,
      suppliers: suppliers.length,
      products: products.length,
      purchases: purchases.length,
      sales: sales.length,
      inventorylogs: inventoryLogs.length,
      notifications: notifications.length,
      activitylogs: activityLogs.length,
      settings: settings.length,
      sessions: sessions.length,
      idempotencyrecords: idempotencyRecords.length,
    },
    blockingErrors,
    warnings,
    historicalLimitations,
  };
}

module.exports = {
  validateSourceDatabase,
};
