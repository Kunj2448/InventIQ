require('dotenv').config();
const mongoose = require('mongoose');
const { verifyDatabaseIntegrity } = require('../utils/databaseIntegrity');

async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error('MONGODB_URI is required.');
    process.exit(1);
  }
  const dbName = uri.split('/').pop()?.split('?')[0] || '';
  if (dbName === 'inventiq' && process.env.ALLOW_PROD_READ_CHECK !== 'true') {
    console.error('Refusing to run against production inventiq database without explicit ALLOW_PROD_READ_CHECK=true.');
    process.exit(1);
  }

  await mongoose.connect(uri);
  try {
    const result = await verifyDatabaseIntegrity();
    console.log(JSON.stringify(result, null, 2));
    if (!result.passed) {
      process.exitCode = 1;
    }
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
