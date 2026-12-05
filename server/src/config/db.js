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

function extractDbNameFromUri(uri) {
  const withoutProto = uri.replace(/^mongodb(\+srv)?:\/\//, '');
  const atIdx = withoutProto.lastIndexOf('@');
  const hostAndPath = atIdx >= 0 ? withoutProto.slice(atIdx + 1) : withoutProto;
  const slashIdx = hostAndPath.indexOf('/');
  if (slashIdx === -1) return '';
  return hostAndPath.slice(slashIdx + 1).split('?')[0].trim();
}

function sanitizeDbError(err) {
  const msg = String(err?.message || 'Database connection failed');
  return msg.replace(/mongodb(\+srv)?:\/\/[^\s'"]+/gi, 'mongodb***://[REDACTED]');
}

/**
 * Connect to MongoDB with explicit configuration, TLS, connection pooling, and fail-fast error handling.
 * Never logs credentials or full connection URIs. Does NOT auto-seed users on startup.
 */
const connectDB = async (uriOverride) => {
  const mongoUri = uriOverride || process.env.MONGODB_URI;

  if (!mongoUri || !mongoUri.trim()) {
    throw new Error('MONGODB_URI is not configured. Cannot connect to database.');
  }

  const trimmedUri = mongoUri.trim();
  const uriDbName = extractDbNameFromUri(trimmedUri);
  const options = {
    maxPoolSize: 20,
    minPoolSize: 2,
    connectTimeoutMS: 10000,
    serverSelectionTimeoutMS: 5000,
    socketTimeoutMS: 45000,
    retryWrites: true,
  };

  // Ensure non-test connections never silently fall back to MongoDB's default 'test' database
  if (process.env.NODE_ENV !== 'test' && !uriDbName) {
    options.dbName = (process.env.MONGODB_DB_NAME || 'inventiq').trim();
  }

  try {
    const conn = await mongoose.connect(trimmedUri, options);

    if (process.env.NODE_ENV !== 'test') {
      console.log(`✅ MongoDB Connected: ${conn.connection.host} / ${conn.connection.name}`);
    }

    return conn;
  } catch (err) {
    throw new Error(`MongoDB connection error: ${sanitizeDbError(err)}`);
  }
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
module.exports.sanitizeDbError = sanitizeDbError;
module.exports.extractDbNameFromUri = extractDbNameFromUri;
