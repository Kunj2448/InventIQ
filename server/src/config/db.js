const mongoose = require('mongoose');
const dns = require('dns');
const seedUsers = require('../utils/seedUsers');

// Optimize DNS resolution for Windows Node.js environments (fixes querySrv ECONNREFUSED)
if (dns.setDefaultResultOrder) {
  dns.setDefaultResultOrder('ipv4first');
}

/**
 * Reusable MongoDB Connection Function with Auto-fallback & Graceful Error Handling
 */
const connectDB = async () => {
  const primaryUri = process.env.MONGODB_URI;
  const localFallbackUri = 'mongodb://127.0.0.1:27017/inventiq';

  try {
    const conn = await mongoose.connect(primaryUri, {
      serverSelectionTimeoutMS: 5000, // Timeout after 5 seconds instead of hanging indefinitely
    });
    console.log(`✅ MongoDB Atlas Connected Successfully: ${conn.connection.host} / ${conn.connection.name}`);
    await seedUsers();
  } catch (error) {
    console.error(`⚠️ Primary MongoDB Atlas Connection Failed: ${error.message}`);

    // Fallback to local MongoDB instance if Atlas is unreachable
    try {
      console.log(`🔄 Attempting fallback to local MongoDB instance (${localFallbackUri})...`);
      const conn = await mongoose.connect(localFallbackUri, {
        serverSelectionTimeoutMS: 3000,
      });
      console.log(`✅ Local MongoDB Connected Successfully: ${conn.connection.host} / ${conn.connection.name}`);
      await seedUsers();
    } catch (localError) {
      console.error(`❌ Local MongoDB Fallback Failed: ${localError.message}`);
      console.log(`\n📌 Troubleshooting Steps for MongoDB Atlas:`);
      console.log(`1. Ensure Network Access in MongoDB Atlas allows IP address 0.0.0.0/0 (Allow Access From Anywhere).`);
      console.log(`2. Check your internet connection or firewall/VPN settings.`);
      console.log(`3. Or start local MongoDB service on mongodb://127.0.0.1:27017/inventiq.\n`);
    }
  }
};

module.exports = connectDB;
