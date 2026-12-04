const dotenv = require('dotenv');
const mongoose = require('mongoose');
const { connectDB, disconnectDB } = require('../config/db');
const Sale = require('../models/Sale');
const Product = require('../models/Product');
const InventoryLog = require('../models/InventoryLog');

dotenv.config();

/**
 * Historical Financial & Inventory Migration Script
 *
 * Policy:
 * - NEVER invents historical purchase costs from current product.purchasePrice.
 * - Legacy sales without stored costPrice are explicitly marked as costStatus='unavailable',
 *   costPrice=null, cogs=null, grossProfit=null, hasUnverifiedCost=true.
 * - Syncs Product.status ('active' | 'archived') from Product.isActive if missing.
 * - Reports InventoryLog opening-balance gaps (products with stock > 0 and no ledger entries).
 *
 * Usage:
 *   node src/scripts/migrateHistoricalFinancials.js           (dry-run, no writes)
 *   node src/scripts/migrateHistoricalFinancials.js --execute (applies safe classifications)
 */
async function runMigration() {
  const isExecute = process.argv.includes('--execute');
  console.log(`=== InventIQ Historical Financial Migration (${isExecute ? 'EXECUTE' : 'DRY-RUN'}) ===`);

  await connectDB();

  // 1. Classify Sale records
  const sales = await Sale.find({}).lean();
  let completeSales = 0;
  let unverifiedSales = 0;
  let salesNeedingClassification = 0;

  for (const sale of sales) {
    const items = sale.items || [];
    const hasAllCosts = items.every(
      (i) => i.costPrice !== null && i.costPrice !== undefined && i.costStatus !== 'unavailable'
    );

    if (hasAllCosts) {
      completeSales += 1;
      continue;
    }

    unverifiedSales += 1;
    const needsUpdate =
      !sale.hasUnverifiedCost ||
      items.some((i) => i.costStatus !== 'unavailable' || i.costPrice !== null);

    if (needsUpdate) {
      salesNeedingClassification += 1;
      if (isExecute) {
        const updatedItems = items.map((i) => ({
          ...i,
          costPrice: i.costPrice !== undefined && i.costPrice !== null ? i.costPrice : null,
          costStatus:
            i.costPrice !== undefined && i.costPrice !== null ? 'verified' : 'unavailable',
          cogs: i.costPrice !== undefined && i.costPrice !== null ? i.cogs : null,
          grossProfit: i.costPrice !== undefined && i.costPrice !== null ? i.grossProfit : null,
        }));

        await Sale.updateOne(
          { _id: sale._id },
          {
            $set: {
              items: updatedItems,
              hasUnverifiedCost: true,
              totalCogs: null,
              totalGrossProfit: null,
              grossAmount: sale.grossAmount || sale.totalAmount || 0,
            },
          }
        );
      }
    }
  }

  // 2. Classify Products missing status field
  const productsMissingStatus = await Product.countDocuments({
    status: { $exists: false },
  });

  if (isExecute && productsMissingStatus > 0) {
    await Product.updateMany(
      { status: { $exists: false }, isActive: true },
      { $set: { status: 'active' } }
    );
    await Product.updateMany(
      { status: { $exists: false }, isActive: false },
      { $set: { status: 'archived' } }
    );
  }

  // 3. Report InventoryLog opening-balance gaps (read-only)
  const productsWithStock = await Product.find({ stockQuantity: { $gt: 0 } })
    .select('_id sku stockQuantity')
    .lean();

  let productsWithoutLedger = 0;
  for (const prod of productsWithStock) {
    const hasLog = await InventoryLog.exists({ product: prod._id });
    if (!hasLog) productsWithoutLedger += 1;
  }

  console.log('--- Migration Summary ---');
  console.log(`Total Sales Inspected:           ${sales.length}`);
  console.log(`Sales with Complete Cost Data:   ${completeSales}`);
  console.log(`Sales with Unverified Cost Data: ${unverifiedSales}`);
  console.log(`Sales Requiring Classification:  ${salesNeedingClassification}`);
  console.log(`Products Missing Status Field:   ${productsMissingStatus}`);
  console.log(`Stocked Products Without Ledger: ${productsWithoutLedger}`);
  console.log(
    isExecute
      ? '✅ Migration executed safely without fabricating historical costs.'
      : 'ℹ️ Dry-run complete. Re-run with --execute after backing up MongoDB to apply.'
  );

  await disconnectDB();
}

runMigration()
  .then(() => process.exit(0))
  .catch(async (err) => {
    console.error('❌ Migration failed:', err.message);
    await mongoose.disconnect().catch(() => {});
    process.exit(1);
  });
