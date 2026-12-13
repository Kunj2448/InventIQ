const crypto = require('crypto');

const CURRENT_KEY_VERSION = 1;

function resolveMfaEncryptionKey() {
  const rawKey = (
    process.env.MFA_ENCRYPTION_KEY ||
    process.env.SUPER_ADMIN_TOTP_ENCRYPTION_KEY ||
    ''
  ).trim();

  if (!rawKey) {
    if (process.env.NODE_ENV === 'test') {
      return crypto
        .createHash('sha256')
        .update('inventiq-v3-test-only-synthetic-mfa-key')
        .digest();
    }
    throw new Error('MFA_ENCRYPTION_KEY is required and must be a 32-byte hex or base64 key.');
  }

  const jwtSecret = (process.env.JWT_SECRET || '').trim();
  if (jwtSecret && rawKey === jwtSecret) {
    throw new Error('MFA_ENCRYPTION_KEY must be independent from JWT_SECRET.');
  }
  if (
    /^(.)\1+$/.test(rawKey) ||
    /(changeme|placeholder|example|replace|inventiq-v3-test-only)/i.test(rawKey)
  ) {
    throw new Error('MFA_ENCRYPTION_KEY must not use placeholder or repeated-character values.');
  }

  let keyBuf;
  if (/^[0-9a-f]{64}$/i.test(rawKey)) {
    keyBuf = Buffer.from(rawKey, 'hex');
  } else if (/^[A-Za-z0-9+/]{43}=?$|^[A-Za-z0-9+/]{44}$/.test(rawKey)) {
    keyBuf = Buffer.from(rawKey, 'base64');
  } else {
    throw new Error(
      'Invalid MFA_ENCRYPTION_KEY format. Expected 32 bytes (64 hex chars or 44 base64 chars).'
    );
  }

  if (keyBuf.length !== 32) {
    throw new Error(
      `Invalid MFA_ENCRYPTION_KEY length (${keyBuf.length} bytes). Expected 32 bytes (64 hex chars or 44 base64 chars).`
    );
  }

  return keyBuf;
}

function encryptMfaSecret(plaintextSecret) {
  if (!plaintextSecret || typeof plaintextSecret !== 'string') {
    throw new Error('Plaintext MFA secret is required for encryption.');
  }
  const key = resolveMfaEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintextSecret, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();

  return JSON.stringify({
    v: CURRENT_KEY_VERSION,
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    ct: ciphertext.toString('base64'),
  });
}

function decryptMfaSecret(encryptedPayload) {
  if (!encryptedPayload || typeof encryptedPayload !== 'string') {
    throw new Error('Encrypted MFA payload is required.');
  }
  const parsed = JSON.parse(encryptedPayload);
  if (!parsed || parsed.v !== CURRENT_KEY_VERSION || !parsed.iv || !parsed.tag || !parsed.ct) {
    throw new Error('Unsupported or malformed encrypted MFA payload.');
  }

  const key = resolveMfaEncryptionKey();
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    key,
    Buffer.from(parsed.iv, 'base64')
  );
  decipher.setAuthTag(Buffer.from(parsed.tag, 'base64'));
  const plaintext = Buffer.concat([
    decipher.update(Buffer.from(parsed.ct, 'base64')),
    decipher.final(),
  ]);
  return plaintext.toString('utf8');
}

module.exports = {
  CURRENT_KEY_VERSION,
  resolveMfaEncryptionKey,
  encryptMfaSecret,
  decryptMfaSecret,
};
