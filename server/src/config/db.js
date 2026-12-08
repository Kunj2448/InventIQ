const mongoose = require('mongoose');
const dns = require('dns');

const VALID_APP_ENVS = new Set(['development', 'test', 'staging', 'production']);

const DEFAULT_DB_BY_ENV = {
  development: 'inventiq_v3_dev',
  test: 'inventiq_v3_test',
  staging: 'inventiq_v3_staging',
  production: 'inventiq',
};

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

function resolveAppEnv(nodeEnv = process.env.NODE_ENV || 'development', rawAppEnv = process.env.APP_ENV) {
  const normalizedNodeEnv = String(nodeEnv || 'development').trim().toLowerCase();
  if (!rawAppEnv || !String(rawAppEnv).trim()) {
    if (normalizedNodeEnv === 'test') return 'test';
    if (normalizedNodeEnv === 'production') return 'production';
    return 'development';
  }

  const appEnv = String(rawAppEnv).trim().toLowerCase();
  if (!VALID_APP_ENVS.has(appEnv)) {
    throw new Error(`Invalid APP_ENV "${rawAppEnv}". Expected one of: development, test, staging, production.`);
  }
  if (normalizedNodeEnv === 'test' && appEnv !== 'test') {
    throw new Error(`Conflicting environment: NODE_ENV="test" cannot be combined with APP_ENV="${appEnv}".`);
  }
  if (appEnv === 'test' && normalizedNodeEnv !== 'test') {
    throw new Error(`Conflicting environment: APP_ENV="test" requires NODE_ENV="test".`);
  }
  if (appEnv === 'production' && normalizedNodeEnv !== 'production') {
    throw new Error(`Conflicting environment: APP_ENV="production" requires NODE_ENV="production".`);
  }
  return appEnv;
}

function extractDbNameFromUri(uri) {
  const withoutProto = uri.replace(/^mongodb(\+srv)?:\/\//, '');
  const atIdx = withoutProto.lastIndexOf('@');
  const hostAndPath = atIdx >= 0 ? withoutProto.slice(atIdx + 1) : withoutProto;
  const slashIdx = hostAndPath.indexOf('/');
  if (slashIdx === -1) return '';
  return hostAndPath.slice(slashIdx + 1).split('?')[0].trim();
}

function resolveEffectiveDbName({ uri, dbNameOverride, appEnv }) {
  const uriDbName = extractDbNameFromUri(uri);
  const override = dbNameOverride ? String(dbNameOverride).trim() : '';

  if (uriDbName && override && uriDbName !== override) {
    throw new Error(
      `Conflicting database configuration: MONGODB_URI specifies "${uriDbName}" while MONGODB_DB_NAME specifies "${override}".`
    );
  }

  const dbName = override || uriDbName || DEFAULT_DB_BY_ENV[appEnv] || 'inventiq_v3_dev';
  return { uriDbName, override, dbName };
}

function sanitizeDbError(err) {
  const msg = String(err?.message || 'Database connection failed');
  return msg.replace(/mongodb(\+srv)?:\/\/[^\s'"]+/gi, 'mongodb***://[REDACTED]');
}

/**
 * Connect to MongoDB with explicit environment isolation, TLS, connection pooling, and fail-fast checks.
 * Never logs credentials or full connection URIs. Does NOT auto-seed users on startup.
 */
const connectDB = async (uriOverride) => {
  const mongoUri = uriOverride || process.env.MONGODB_URI;

  if (!mongoUri || !mongoUri.trim()) {
    throw new Error('MONGODB_URI is not configured. Cannot connect to database.');
  }

  const trimmedUri = mongoUri.trim();
  const appEnv = resolveAppEnv(process.env.NODE_ENV, process.env.APP_ENV);
  const { uriDbName, dbName } = resolveEffectiveDbName({
    uri: trimmedUri,
    dbNameOverride: process.env.MONGODB_DB_NAME,
    appEnv,
  });

  if (appEnv !== 'production' && dbName === 'inventiq') {
    throw new Error(`Refusing to connect non-production APP_ENV="${appEnv}" to production database "inventiq".`);
  }

  if (appEnv !== 'production' && /:\/\/inventiq_app:/i.test(trimmedUri)) {
    throw new Error(`Refusing to connect with production user "inventiq_app" when APP_ENV="${appEnv}".`);
  }

  const options = {
    maxPoolSize: 20,
    minPoolSize: 2,
    connectTimeoutMS: 10000,
    serverSelectionTimeoutMS: 5000,
    socketTimeoutMS: 45000,
    retryWrites: true,
  };

  // Ensure connection never silently falls back to MongoDB's default 'test' database
  if (!uriDbName) {
    options.dbName = dbName;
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
module.exports.resolveEffectiveDbName = resolveEffectiveDbName;
module.exports.resolveAppEnv = resolveAppEnv;
