const mongoose = require('mongoose');
const dns = require('dns');

// Optimize DNS resolution for Windows Node.js environments (fixes querySrv ECONNREFUSED)
if (dns.setDefaultResultOrder) {
  dns.setDefaultResultOrder('ipv4first');
}
if (
  process.env.NODE_ENV !== 'test' &&
  typeof dns.getServers === 'function' &&
  typeof dns.setServers === 'function' &&
  dns.getServers().every((s) => s === '127.0.0.1' || s === '::1')
) {
  dns.setServers(['8.8.8.8', '1.1.1.1']);
}

/**
 * Connect to MongoDB with explicit configuration and fail-fast error handling.
 * Does NOT auto-seed users on startup.
 */
const connectDB = async (uriOverride) => {
  const mongoUri = uriOverride || process.env.MONGODB_URI;

  if (!mongoUri || !mongoUri.trim()) {
    throw new Error('MONGODB_URI is not configured. Cannot connect to database.');
  }

  const conn = await mongoose.connect(mongoUri.trim(), {
    serverSelectionTimeoutMS: 5000,
    socketTimeoutMS: 45000,
  });

  if (process.env.NODE_ENV !== 'test') {
    console.log(`✅ MongoDB Connected: ${conn.connection.host} / ${conn.connection.name}`);
  }

  return conn;
};

/**
 * Gracefully close MongoDB connection during shutdown or test teardown.
 */
const disconnectDB = async () => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
};

module.exports = connectDB;
module.exports.connectDB = connectDB;
module.exports.disconnectDB = disconnectDB;
