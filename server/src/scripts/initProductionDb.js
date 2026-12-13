const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');
const { connectDB, disconnectDB } = require('../config/db');
const models = require('../models');

dotenv.config();
if (!process.env.MONGODB_URI) {
  const serverEnv = path.resolve(__dirname, '../../.env');
  if (fs.existsSync(serverEnv)) {
    dotenv.config({ path: serverEnv });
  }
}

function getRegisteredModels() {
  return Object.values(models).filter((m) => m && m.modelName && typeof m.createIndexes === 'function');
}

/**
 * Idempotent V3 database initialization script.
 * Creates all Mongoose indexes across the current V3 model registry without dropping existing production indexes,
 * and ensures the singleton PlatformSetting document exists. Never seeds demo users or unscoped company settings.
 *
 * Usage:
 *   node server/src/scripts/initProductionDb.js [--dry-run]
 */
async function initProductionDb({ dryRun = process.argv.includes('--dry-run'), connect = true } = {}) {
  if (connect) {
    await connectDB();
  }

  const registeredModels = getRegisteredModels();
  const { PlatformSetting } = models;

  if (dryRun) {
    const existingPlatformSettings = await PlatformSetting.countDocuments({ singletonKey: 'platform' });
    const summary = {
      dryRun: true,
      modelsCount: registeredModels.length,
      modelNames: registeredModels.map((m) => m.modelName),
      platformSettingsCount: existingPlatformSettings,
    };
    console.log(
      `[DRY-RUN] Connected. V3 models verified: ${summary.modelsCount}. PlatformSetting singleton count: ${existingPlatformSettings}.`
    );
    if (connect) {
      await disconnectDB();
    }
    return summary;
  }

  const indexInventory = [];
  for (const Model of registeredModels) {
    await Model.createIndexes();
    const schemaIndexes = Model.schema.indexes();
    indexInventory.push({
      model: Model.modelName,
      collection: Model.collection.collectionName,
      schemaIndexCount: schemaIndexes.length,
    });
  }

  await PlatformSetting.findOneAndUpdate(
    { singletonKey: 'platform' },
    { $setOnInsert: { singletonKey: 'platform' } },
    { upsert: true, returnDocument: 'after' }
  );

  console.log(`Initialized indexes across ${registeredModels.length} V3 collections without dropping existing indexes.`);
  if (connect) {
    await disconnectDB();
  }

  return {
    dryRun: false,
    modelsCount: registeredModels.length,
    indexInventory,
  };
}

if (require.main === module) {
  initProductionDb()
    .then(() => process.exit(0))
    .catch(async (err) => {
      console.error('Production DB initialization failed:', err.message);
      await disconnectDB().catch(() => {});
      process.exit(1);
    });
}

module.exports = {
  getRegisteredModels,
  initProductionDb,
};
