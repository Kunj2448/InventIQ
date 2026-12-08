const crypto = require('crypto');
const OTPAuth = require('otpauth');
const QRCode = require('qrcode');

const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function getMfaIssuer() {
  return (process.env.MFA_ISSUER || 'InventIQ Platform').trim();
}

async function generateTotpSetup({ email, issuer = getMfaIssuer() }) {
  const secret = new OTPAuth.Secret({ size: 20 });
  const totp = new OTPAuth.TOTP({
    issuer,
    label: String(email || 'owner').trim().toLowerCase(),
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret,
  });

  const otpauthUri = totp.toString();
  const qrDataUrl = await QRCode.toDataURL(otpauthUri, {
    errorCorrectionLevel: 'M',
    margin: 2,
    width: 220,
  });

  return {
    secretBase32: secret.base32,
    otpauthUri,
    qrDataUrl,
  };
}

function verifyTotpCode({
  secretBase32,
  token,
  lastAcceptedStep = null,
  window = 1,
  timestamp = Date.now(),
}) {
  const cleanToken = String(token || '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(cleanToken)) {
    return { valid: false, reason: 'INVALID_FORMAT' };
  }

  const totp = new OTPAuth.TOTP({
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret: OTPAuth.Secret.fromBase32(secretBase32),
  });

  const delta = totp.validate({ token: cleanToken, window, timestamp });
  if (delta === null) {
    return { valid: false, reason: 'INVALID_CODE' };
  }

  const currentStep = Math.floor(timestamp / 30000) + delta;
  if (lastAcceptedStep !== null && lastAcceptedStep !== undefined && currentStep <= lastAcceptedStep) {
    return { valid: false, reason: 'REPLAY_DETECTED', replayed: true };
  }

  return { valid: true, acceptedStep: currentStep };
}

function normalizeRecoveryCode(rawCode) {
  return String(rawCode || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

function hashRecoveryCode(rawCode) {
  const normalized = normalizeRecoveryCode(rawCode);
  return crypto.createHash('sha256').update(normalized).digest('hex');
}

function generateRecoveryCodes(count = 10) {
  const plaintextCodes = [];
  const hashedCodes = [];

  // 26 Base32 chars = 130 bits (>= 128 bits) of cryptographic randomness per recovery code
  for (let i = 0; i < count; i++) {
    const bytes = crypto.randomBytes(26);
    let chars = '';
    for (let j = 0; j < 26; j++) {
      chars += RECOVERY_ALPHABET[bytes[j] % RECOVERY_ALPHABET.length];
    }
    const formatted = `${chars.slice(0, 5)}-${chars.slice(5, 10)}-${chars.slice(10, 15)}-${chars.slice(15, 20)}-${chars.slice(20, 26)}`;
    plaintextCodes.push(formatted);
    hashedCodes.push(hashRecoveryCode(formatted));
  }

  return { plaintextCodes, hashedCodes };
}

module.exports = {
  getMfaIssuer,
  generateTotpSetup,
  verifyTotpCode,
  normalizeRecoveryCode,
  hashRecoveryCode,
  generateRecoveryCodes,
};
