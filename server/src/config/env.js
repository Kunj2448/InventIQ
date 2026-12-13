const { extractDbNameFromUri, resolveEffectiveDbName, resolveAppEnv } = require('./db');

const INSECURE_SECRETS = new Set([
  'your_jwt_secret_key_here',
  'inventiq_super_secret_jwt_key_2026_secure',
  'changeme',
  'secret',
]);

/**
 * Validate and return normalized environment configuration.
 * Fails fast if critical security or database isolation configuration is missing/insecure/conflicting.
 */
function loadEnvConfig() {
  const nodeEnv = process.env.NODE_ENV || 'development';
  const appEnv = resolveAppEnv(nodeEnv, process.env.APP_ENV);
  const isProduction = nodeEnv === 'production';
  const isLiveProduction = appEnv === 'production';
  const isStaging = appEnv === 'staging';
  const isTest = appEnv === 'test';
  const port = Number(process.env.PORT) || 5000;

  const mongoUri = isTest
    ? process.env.MONGODB_TEST_URI || 'mongodb://127.0.0.1:27018/inventiq_v3_test?replicaSet=rs0'
    : process.env.MONGODB_URI;

  if (!mongoUri || !mongoUri.trim()) {
    throw new Error('MONGODB_URI is required. Set it in your environment configuration.');
  }

  const trimmedUri = mongoUri.trim();

  if ((isLiveProduction || isStaging) && (trimmedUri.includes('127.0.0.1') || trimmedUri.includes('localhost'))) {
    throw new Error(`${appEnv} MONGODB_URI cannot point to localhost or 127.0.0.1.`);
  }

  if (isTest && trimmedUri.includes('mongodb+srv://')) {
    throw new Error('Test suite refuses to run against an Atlas mongodb+srv:// connection string.');
  }

  const { dbName } = resolveEffectiveDbName({
    uri: trimmedUri,
    dbNameOverride: process.env.MONGODB_DB_NAME,
    appEnv,
  });

  // Prevent production database user credentials from being used in non-production environments
  if (!isLiveProduction && /:\/\/inventiq_app[:@]/i.test(trimmedUri)) {
    throw new Error(`Refusing to use production database user "inventiq_app" in "${appEnv}" environment.`);
  }

  // Strictly block targeting production 'inventiq' database outside production
  if (!isLiveProduction && dbName === 'inventiq') {
    throw new Error(`Refusing to target production database "inventiq" when APP_ENV="${appEnv}".`);
  }

  // Test environment may only use dedicated test databases or explicit local migration rehearsal databases
  const isMigrationRehearsalDb = /^inventiq_v3_migration_(source|target|restore)$/i.test(dbName);
  if (isTest && !/test/i.test(dbName) && !isMigrationRehearsalDb) {
    throw new Error(`Test suite refuses to run against non-test database "${dbName}".`);
  }

  if (isStaging && dbName !== 'inventiq_v3_staging') {
    throw new Error(`Staging environment must target "inventiq_v3_staging" (received "${dbName}").`);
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

  if ((isProduction || isStaging) && process.env.ALLOW_DEMO_SEED === 'true') {
    throw new Error('ALLOW_DEMO_SEED cannot be enabled in production or staging.');
  }

  if ((isLiveProduction || isStaging) && process.env.INVENTIQ_ALLOW_LEGACY_TESTS === 'true') {
    throw new Error('INVENTIQ_ALLOW_LEGACY_TESTS cannot be enabled in staging or production.');
  }

  let trustProxyHops = false;
  if (isProduction) {
    const rawHops = process.env.TRUST_PROXY_HOPS !== undefined ? Number(process.env.TRUST_PROXY_HOPS) : 1;
    if (!Number.isInteger(rawHops) || rawHops < 0 || rawHops > 5) {
      throw new Error('TRUST_PROXY_HOPS must be an integer between 0 and 5.');
    }
    trustProxyHops = rawHops;
  }

  const rawMfaKey = (
    process.env.MFA_ENCRYPTION_KEY ||
    process.env.SUPER_ADMIN_TOTP_ENCRYPTION_KEY ||
    ''
  ).trim();

  if ((isProduction || isStaging) && !rawMfaKey) {
    throw new Error(
      'MFA_ENCRYPTION_KEY is required in staging and production (64 hex chars / 32 bytes).'
    );
  }

  if (rawMfaKey) {
    if (rawMfaKey === jwtSecret.trim()) {
      throw new Error('MFA_ENCRYPTION_KEY must be independent from JWT_SECRET.');
    }
    if (
      /^(.)\1+$/.test(rawMfaKey) ||
      /(changeme|placeholder|example|replace|inventiq-v3-test-only)/i.test(rawMfaKey)
    ) {
      throw new Error('MFA_ENCRYPTION_KEY must not use placeholder or repeated-character values.');
    }
    const isHex64 = /^[0-9a-f]{64}$/i.test(rawMfaKey);
    const isB64 = /^[A-Za-z0-9+/]{43}=?$|^[A-Za-z0-9+/]{44}$/.test(rawMfaKey);
    if (!isHex64 && !isB64) {
      throw new Error(
        'MFA_ENCRYPTION_KEY must decode to 32 bytes (64 hex chars or 44 base64 chars).'
      );
    }
    const keyBuf = isHex64 ? Buffer.from(rawMfaKey, 'hex') : Buffer.from(rawMfaKey, 'base64');
    if (keyBuf.length !== 32) {
      throw new Error('MFA_ENCRYPTION_KEY must decode to 32 bytes (64 hex chars or 44 base64 chars).');
    }
  }

  return {
    nodeEnv,
    appEnv,
    isProduction,
    isLiveProduction,
    isStaging,
    isTest,
    port,
    mongoUri: trimmedUri,
    mongoDbName: dbName,
    uriDbName: extractDbNameFromUri(trimmedUri),
    jwtSecret: jwtSecret.trim(),
    jwtExpiresIn: process.env.JWT_EXPIRES_IN || '15m',
    mfaIssuer: (process.env.MFA_ISSUER || 'InventIQ Platform').trim(),
    mfaChallengeTtlSeconds: Math.max(60, Number(process.env.MFA_CHALLENGE_TTL) || 600),
    mfaEnrollmentTtlSeconds: Math.max(60, Number(process.env.MFA_ENROLLMENT_TTL) || 600),
    allowedOrigins,
    trustProxyHops,
    allowDemoSeed: !isProduction && !isStaging && process.env.ALLOW_DEMO_SEED === 'true',
  };
}

module.exports = {
  loadEnvConfig,
};
