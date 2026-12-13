export const MIN_PASSWORD_LENGTH = 8;
export const MAX_PASSWORD_BYTES = 72;

export function getUtf8ByteLength(value = '') {
  return new TextEncoder().encode(String(value)).length;
}

export function validatePasswordInput(password, label = 'Password') {
  if (!password || password.length < MIN_PASSWORD_LENGTH) {
    return `${label} must be at least ${MIN_PASSWORD_LENGTH} characters long.`;
  }
  if (getUtf8ByteLength(password) > MAX_PASSWORD_BYTES) {
    return `${label} must not exceed ${MAX_PASSWORD_BYTES} UTF-8 bytes.`;
  }
  return '';
}
