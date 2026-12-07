const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');
const { connectDB, disconnectDB } = require('../config/db');

const User = require('../models/User');
const Session = require('../models/Session');
const Category = require('../models/Category');
const Supplier = require('../models/Supplier');
const Product = require('../models/Product');
const Purchase = require('../models/Purchase');
const Sale = require('../models/Sale');
const InventoryLog = require('../models/InventoryLog');
const Notification = require('../models/Notification');
const ActivityLog = require('../models/ActivityLog');
const IdempotencyRecord = require('../models/IdempotencyRecord');
const Setting = require('../models/Setting');

dotenv.config();
if (!process.env.MONGODB_URI) {
  const serverEnv = path.resolve(__dirname, '../../.env');
  if (fs.existsSync(serverEnv)) {
    dotenv.config({ path: serverEnv });
  }
}

const MODELS = [
  User,
  Session,
  Category,
  Supplier,
  Product,
  Purchase,
  Sale,
  InventoryLog,
  Notification,
  ActivityLog,
  IdempotencyRecord,
  Setting,
];

/**
 * Idempotent production database initialization script.
 * Synchronizes all Mongoose indexes (including TTL & unique constraints) and ensures
 * the singleton Setting document exists. Never seeds demo users or business data.
 *
 * Usage:
 *   node server/src/scripts/initProductionDb.js [--dry-run]
 */
async function initProductionDb() {
  const isDryRun = process.argv.includes('--dry-run');
  await connectDB();

  if (isDryRun) {
    const existingSettings = await Setting.countDocuments();
    console.log(`[DRY-RUN] Connected. Models verified: ${MODELS.length}. Singleton Setting count: ${existingSettings}.`);
    await disconnectDB();
    process.exit(0);
  }

  for (const Model of MODELS) {
    await Model.syncIndexes();
  }

  const settingsCount = await Setting.countDocuments();
  if (settingsCount === 0) {
    await Setting.create({
      businessName: 'InventIQ Retail',
      currency: 'INR',
      currencySymbol: '₹',
      timeZone: 'Asia/Kolkata',
    });
    console.log('✅ Created default singleton Setting document.');
  } else {
    console.log('ℹ️ Singleton Setting document already exists.');
  }

  console.log(`✅ Synchronized indexes across ${MODELS.length} collections.`);
  await disconnectDB();
  process.exit(0);
}

initProductionDb().catch(async (err) => {
  console.error('❌ Production DB initialization failed:', err.message);
  await disconnectDB().catch(() => {});
  process.exit(1);
});
