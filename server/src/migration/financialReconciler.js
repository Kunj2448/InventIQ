const { roundMoney } = require('../utils/money');

async function computeFinancialSnapshot(db) {
  const [
    users,
    categories,
    suppliers,
    products,
    purchases,
    sales,
    inventorylogs,
    notifications,
    activitylogs,
    settings,
    sessions,
  ] = await Promise.all([
    db.collection('users').find({}).toArray(),
    db.collection('categories').find({}).toArray(),
    db.collection('suppliers').find({}).toArray(),
    db.collection('products').find({}).toArray(),
    db.collection('purchases').find({}).toArray(),
    db.collection('sales').find({}).toArray(),
    db.collection('inventorylogs').find({}).toArray(),
    db.collection('notifications').find({}).toArray(),
    db.collection('activitylogs').find({}).toArray(),
    db.collection('settings').find({}).toArray(),
    db.collection('sessions').find({}).toArray(),
  ]);

  let totalStockUnits = 0;
  let inventoryCostValue = 0;
  let inventoryRetailValue = 0;

  for (const p of products) {
    const qty = Number(p.stockQuantity || 0);
    totalStockUnits += qty;
    inventoryCostValue = roundMoney(inventoryCostValue + qty * Number(p.purchasePrice || 0));
    inventoryRetailValue = roundMoney(inventoryRetailValue + qty * Number(p.sellingPrice || 0));
  }

  let grossSales = 0;
  let netSales = 0;
  let taxCollected = 0;
  let totalCogs = 0;
  let grossProfit = 0;
  let hasUnverifiedSaleCost = false;

  for (const s of sales) {
    if (s.status === 'cancelled') continue;
    const net = Number(s.totalAmount || 0);
    const tax = Number(s.taxAmount || 0);
    const gross =
      typeof s.grossAmount === 'number' && s.grossAmount > 0
        ? s.grossAmount
        : roundMoney(net + Number(s.discountAmount || 0) - tax);
    grossSales = roundMoney(grossSales + gross);
    netSales = roundMoney(netSales + net);
    taxCollected = roundMoney(taxCollected + tax);

    if (s.hasUnverifiedCost || s.totalCogs === null || s.totalCogs === undefined) {
      hasUnverifiedSaleCost = true;
    } else {
      totalCogs = roundMoney(totalCogs + Number(s.totalCogs));
    }

    if (s.hasUnverifiedCost || s.totalGrossProfit === null || s.totalGrossProfit === undefined) {
      hasUnverifiedSaleCost = true;
    } else {
      grossProfit = roundMoney(grossProfit + Number(s.totalGrossProfit));
    }
  }

  let totalPurchases = 0;
  let verifiedPaidPurchases = 0;
  let verifiedOutstandingPurchases = 0;
  let unverifiedPartialPurchases = 0;

  for (const pur of purchases) {
    if (pur.status === 'cancelled') continue;
    const total = Number(pur.totalAmount || 0);
    totalPurchases = roundMoney(totalPurchases + total);

    if (pur.paymentStatus === 'paid') {
      verifiedPaidPurchases = roundMoney(verifiedPaidPurchases + total);
    } else if (pur.paymentStatus === 'pending') {
      verifiedOutstandingPurchases = roundMoney(verifiedOutstandingPurchases + total);
    } else if (pur.paymentStatus === 'partial') {
      if (typeof pur.paidAmount === 'number' && Number.isFinite(pur.paidAmount)) {
        verifiedPaidPurchases = roundMoney(verifiedPaidPurchases + pur.paidAmount);
        verifiedOutstandingPurchases = roundMoney(
          verifiedOutstandingPurchases + Math.max(0, total - pur.paidAmount)
        );
      } else {
        unverifiedPartialPurchases = roundMoney(unverifiedPartialPurchases + total);
      }
    }
  }

  return {
    counts: {
      users: users.length,
      categories: categories.length,
      suppliers: suppliers.length,
      products: products.length,
      purchases: purchases.length,
      sales: sales.length,
      inventorylogs: inventorylogs.length,
      notifications: notifications.length,
      activitylogs: activitylogs.length,
      settings: settings.length,
      sessions: sessions.length,
    },
    financials: {
      totalStockUnits: roundMoney(totalStockUnits),
      inventoryCostValue,
      inventoryRetailValue,
      grossSales,
      netSales,
      taxCollected,
      totalCogs: hasUnverifiedSaleCost ? null : totalCogs,
      grossProfit: hasUnverifiedSaleCost ? null : grossProfit,
      hasUnverifiedSaleCost,
      totalPurchases,
      verifiedPaidPurchases,
      verifiedOutstandingPurchases,
      unverifiedPartialPurchases,
    },
  };
}

async function reconcileSourceAndTarget(sourceDb, targetDb) {
  const [sourceSnap, targetSnap] = await Promise.all([
    computeFinancialSnapshot(sourceDb),
    computeFinancialSnapshot(targetDb),
  ]);

  const mismatches = [];

  const comparedCollections = [
    'users',
    'categories',
    'suppliers',
    'products',
    'purchases',
    'sales',
    'inventorylogs',
    'notifications',
    'activitylogs',
    'settings',
  ];

  for (const col of comparedCollections) {
    if (sourceSnap.counts[col] !== targetSnap.counts[col]) {
      mismatches.push({
        field: `counts.${col}`,
        source: sourceSnap.counts[col],
        target: targetSnap.counts[col],
      });
    }
  }

  if (targetSnap.counts.sessions !== 0) {
    mismatches.push({
      field: 'counts.sessions',
      source: sourceSnap.counts.sessions,
      target: targetSnap.counts.sessions,
      note: 'Legacy sessions must be excluded (expected 0 in target).',
    });
  }

  const financialKeys = [
    'totalStockUnits',
    'inventoryCostValue',
    'inventoryRetailValue',
    'grossSales',
    'netSales',
    'taxCollected',
    'totalCogs',
    'grossProfit',
    'totalPurchases',
    'verifiedPaidPurchases',
    'verifiedOutstandingPurchases',
    'unverifiedPartialPurchases',
  ];

  for (const key of financialKeys) {
    if (sourceSnap.financials[key] !== targetSnap.financials[key]) {
      mismatches.push({
        field: `financials.${key}`,
        source: sourceSnap.financials[key],
        target: targetSnap.financials[key],
      });
    }
  }

  return {
    matched: mismatches.length === 0,
    mismatches,
    source: sourceSnap,
    target: targetSnap,
  };
}

async function verifyTargetIntegrity(sourceDb, targetDb, legacyCompanyId) {
  const errors = [];
  const companyIdStr = String(legacyCompanyId);

  const companyScopedCols = [
    'categories',
    'suppliers',
    'products',
    'purchases',
    'sales',
    'inventorylogs',
    'notifications',
    'activitylogs',
    'settings',
    'memberships',
    'counters',
  ];

  for (const colName of companyScopedCols) {
    const docs = await targetDb.collection(colName).find({}).toArray();
    for (const d of docs) {
      if (!d.companyId || String(d.companyId) !== companyIdStr) {
        errors.push(`Document ${colName}:${d._id} has missing or mismatched companyId.`);
      }
    }
  }

  // Verify users password hash & ObjectId preservation + no super_admin
  const srcUsers = await sourceDb.collection('users').find({}).toArray();
  const tgtUsers = await targetDb.collection('users').find({}).toArray();
  const tgtUserMap = new Map(tgtUsers.map((u) => [String(u._id), u]));

  for (const su of srcUsers) {
    const tu = tgtUserMap.get(String(su._id));
    if (!tu) {
      errors.push(`Missing migrated user ${su._id}.`);
      continue;
    }
    if (tu.password !== su.password) {
      errors.push(`Password hash mismatch for user ${su._id}.`);
    }
    if (tu.platformRole !== 'user') {
      errors.push(`User ${su._id} must have platformRole="user" (found "${tu.platformRole}").`);
    }
  }

  // Verify memberships 1:1 and owner consistency
  const companies = await targetDb.collection('companies').find({}).toArray();
  if (companies.length !== 1) {
    errors.push(`Expected 1 company in target, found ${companies.length}.`);
  } else {
    const company = companies[0];
    const memberships = await targetDb.collection('memberships').find({ companyId: company._id }).toArray();
    if (memberships.length !== srcUsers.length) {
      errors.push(`Membership count (${memberships.length}) != source user count (${srcUsers.length}).`);
    }
    const ownerMembership = memberships.find((m) => String(m.userId) === String(company.ownerUserId));
    if (!ownerMembership || ownerMembership.companyRole !== 'company_admin' || ownerMembership.status !== 'active') {
      errors.push('Company ownerUserId does not hold an active company_admin membership.');
    }
  }

  // Verify no negative stock
  const negStock = await targetDb.collection('products').countDocuments({ stockQuantity: { $lt: 0 } });
  if (negStock > 0) {
    errors.push(`Found ${negStock} products with negative stockQuantity.`);
  }

  // Verify required company-scoped indexes
  const indexedCollections = ['categories', 'suppliers', 'products', 'purchases', 'sales', 'inventorylogs', 'settings', 'counters', 'memberships'];
  for (const colName of indexedCollections) {
    const idxList = await targetDb.collection(colName).indexes();
    const hasCompanyIdx = idxList.some((idx) => idx.key && Object.keys(idx.key)[0] === 'companyId');
    if (!hasCompanyIdx) {
      errors.push(`Collection "${colName}" is missing a companyId-prefixed index.`);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

module.exports = {
  computeFinancialSnapshot,
  reconcileSourceAndTarget,
  verifyTargetIntegrity,
};
