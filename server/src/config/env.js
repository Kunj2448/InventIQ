const INSECURE_SECRETS = new Set([
  'your_jwt_secret_key_here',
  'inventiq_super_secret_jwt_key_2026_secure',
  'changeme',
  'secret',
]);

/**
 * Validate and return normalized environment configuration.
 * Fails fast if critical security or database configuration is missing/insecure.
 */
function loadEnvConfig() {
  const nodeEnv = process.env.NODE_ENV || 'development';
  const isProduction = nodeEnv === 'production';
  const isTest = nodeEnv === 'test';
  const port = Number(process.env.PORT) || 5000;

  const mongoUri = isTest
    ? process.env.MONGODB_TEST_URI || 'mongodb://127.0.0.1:27017/inventiq_test'
    : process.env.MONGODB_URI;

  if (!mongoUri || !mongoUri.trim()) {
    throw new Error('MONGODB_URI is required. Set it in your environment configuration.');
  }

  if (isProduction && (mongoUri.includes('127.0.0.1') || mongoUri.includes('localhost'))) {
    throw new Error('Production MONGODB_URI cannot point to localhost or 127.0.0.1.');
  }

  if (isTest && mongoUri.includes('mongodb+srv://')) {
    throw new Error('Test suite refuses to run against an Atlas mongodb+srv:// connection string.');
  }

  const jwtSecret = process.env.JWT_SECRET;
  if (!jwtSecret || !jwtSecret.trim()) {
    throw new Error('JWT_SECRET is required. Generate a strong secret before starting the server.');
  }

  if (INSECURE_SECRETS.has(jwtSecret.trim())) {
    if (isProduction) {
      throw new Error('JWT_SECRET uses a known placeholder or insecure default value in production.');
    }
  }

  if (isProduction && jwtSecret.trim().length < 32) {
    throw new Error('JWT_SECRET must be at least 32 characters long in production.');
  }

  const rawOrigins = [
    process.env.CLIENT_URL,
    ...(process.env.ALLOWED_ORIGINS ? process.env.ALLOWED_ORIGINS.split(',') : []),
  ]
    .map((origin) => origin && origin.trim())
    .filter(Boolean);

  const devDefaultOrigins = isProduction
    ? []
    : [
        'http://localhost:3000',
        'http://localhost:5173',
        'http://localhost:4173',
        'http://127.0.0.1:3000',
        'http://127.0.0.1:5173',
        'http://127.0.0.1:4173',
      ];

  const allowedOrigins = Array.from(new Set([...rawOrigins, ...devDefaultOrigins]));

  if (isProduction && allowedOrigins.length === 0) {
    throw new Error('CLIENT_URL or ALLOWED_ORIGINS must be configured in production.');
  }

  if (isProduction && allowedOrigins.some((o) => o === '*')) {
    throw new Error('Wildcard (*) origins are not permitted in production.');
  }

  if (isProduction && process.env.ALLOW_DEMO_SEED === 'true') {
    throw new Error('ALLOW_DEMO_SEED cannot be enabled in production.');
  }

  let trustProxyHops = false;
  if (isProduction) {
    const rawHops = process.env.TRUST_PROXY_HOPS !== undefined ? Number(process.env.TRUST_PROXY_HOPS) : 1;
    if (!Number.isInteger(rawHops) || rawHops < 0 || rawHops > 5) {
      throw new Error('TRUST_PROXY_HOPS must be an integer between 0 and 5.');
    }
    trustProxyHops = rawHops;
  }

  return {
    nodeEnv,
    isProduction,
    isTest,
    port,
    mongoUri: mongoUri.trim(),
    jwtSecret: jwtSecret.trim(),
    jwtExpiresIn: process.env.JWT_EXPIRES_IN || '15m',
    allowedOrigins,
    trustProxyHops,
    allowDemoSeed: !isProduction && process.env.ALLOW_DEMO_SEED === 'true',
  };
}

module.exports = {
  loadEnvConfig,
};
