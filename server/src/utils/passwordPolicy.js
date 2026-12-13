const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_BYTES = 72;

const COMPROMISED_PASSWORDS = new Set([
  'password',
  '12345678',
  'password1234',
  'password12345',
  'password123456',
  '123456789012',
  'qwerty123456',
  'admin1234567',
  'admin12345678',
  'inventiq1234',
  'inventiq2026',
  'welcome12345',
  'letmein12345',
  'changeme1234',
]);

function validateCompanyAdminPassword(password) {
  if (typeof password !== 'string' || password.length === 0) {
    return { valid: false, message: 'Password is required.' };
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    return { valid: false, message: `Password must be at least ${MIN_PASSWORD_LENGTH} characters long.` };
  }
  if (Buffer.byteLength(password, 'utf8') > MAX_PASSWORD_BYTES) {
    return { valid: false, message: `Password must not exceed ${MAX_PASSWORD_BYTES} UTF-8 bytes.` };
  }
  if (/^(.)\1+$/.test(password)) {
    return { valid: false, message: 'Password cannot consist of a single repeated character.' };
  }
  if (COMPROMISED_PASSWORDS.has(password.toLowerCase())) {
    return { valid: false, message: 'This password is too common. Please choose a stronger password.' };
  }
  return { valid: true };
}

module.exports = {
  MIN_PASSWORD_LENGTH,
  MAX_PASSWORD_BYTES,
  COMPROMISED_PASSWORDS,
  validateCompanyAdminPassword,
  validatePasswordPolicy: validateCompanyAdminPassword,
};
