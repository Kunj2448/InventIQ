const crypto = require('crypto');

const RECOVERY_CODE_COUNT = 8;

function normalizeRecoveryCode(rawCode = '') {
  return String(rawCode || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

function hashRecoveryCode(rawCode) {
  const normalized = normalizeRecoveryCode(rawCode);
  if (!normalized) return '';
  return crypto
    .createHash('sha256')
    .update(`inventiq-pw-recovery-v1:${normalized}`)
    .digest('hex');
}

function generateRecoveryCodes(count = RECOVERY_CODE_COUNT) {
  const plaintextCodes = [];
  const codeHashes = [];
  for (let i = 0; i < count; i++) {
    // 80 bits of cryptographic randomness per code (20 hex chars grouped as 5x4)
    const rawHex = crypto.randomBytes(10).toString('hex').toUpperCase();
    const formatted = rawHex.match(/.{1,4}/g).join('-');
    plaintextCodes.push(formatted);
    codeHashes.push(hashRecoveryCode(formatted));
  }
  return { plaintextCodes, codeHashes };
}

module.exports = {
  RECOVERY_CODE_COUNT,
  normalizeRecoveryCode,
  hashRecoveryCode,
  generateRecoveryCodes,
};

