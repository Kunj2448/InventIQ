const MAX_SEARCH_LENGTH = 100;
const MAX_PAGE_LIMIT = 100;

/**
 * Recursively strip MongoDB operator keys ($...) and dotted keys from plain objects/arrays.
 * Mutates objects in-place so Express 5 read-only req.query getter is never reassigned.
 */
function sanitizeObjectInPlace(target) {
  if (!target || typeof target !== 'object') return;

  if (Array.isArray(target)) {
    for (let i = 0; i < target.length; i += 1) {
      sanitizeObjectInPlace(target[i]);
    }
    return;
  }

  for (const key of Object.keys(target)) {
    if (key.startsWith('$') || key.includes('.')) {
      delete target[key];
      continue;
    }

    const value = target[key];
    if (value && typeof value === 'object') {
      sanitizeObjectInPlace(value);
    }
  }
}

/**
 * Express 5-safe NoSQL operator injection sanitizer middleware.
 */
function sanitizeRequest(req, res, next) {
  if (req.body && typeof req.body === 'object') {
    sanitizeObjectInPlace(req.body);
  }
  if (req.params && typeof req.params === 'object') {
    sanitizeObjectInPlace(req.params);
  }
  if (req.query && typeof req.query === 'object') {
    sanitizeObjectInPlace(req.query);
  }
  next();
}

/**
 * Escape RegExp special characters and cap search length to prevent ReDoS.
 */
function escapeRegex(input = '') {
  const normalized = String(input).trim().slice(0, MAX_SEARCH_LENGTH);
  return normalized.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function parsePositiveIntParam(rawValue) {
  const candidate = Array.isArray(rawValue) ? rawValue[0] : rawValue;
  if (candidate === undefined || candidate === null || candidate === '') {
    return null;
  }
  if (typeof candidate === 'number') {
    return Number.isSafeInteger(candidate) && candidate > 0 ? candidate : null;
  }
  const str = String(candidate).trim();
  if (!/^\d+$/.test(str)) {
    return null;
  }
  const parsed = Number(str);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

/**
 * Safely parse pagination query parameters with bounded limits.
 * Supports both numeric defaultLimit (e.g. 10) and options objects ({ defaultLimit, maxLimit }).
 */
function parsePagination(query = {}, defaultLimitOrOptions = 10) {
  const safeQuery = query && typeof query === 'object' ? query : {};
  const isOptionsObj =
    defaultLimitOrOptions !== null && typeof defaultLimitOrOptions === 'object';

  const rawMaxLimit = isOptionsObj ? defaultLimitOrOptions.maxLimit : MAX_PAGE_LIMIT;
  const parsedMaxLimit = parsePositiveIntParam(rawMaxLimit);
  const effectiveMaxLimit = parsedMaxLimit
    ? Math.min(parsedMaxLimit, MAX_PAGE_LIMIT)
    : MAX_PAGE_LIMIT;

  const rawDefaultLimit = isOptionsObj ? defaultLimitOrOptions.defaultLimit : defaultLimitOrOptions;
  const parsedDefaultLimit = parsePositiveIntParam(rawDefaultLimit);
  const effectiveDefaultLimit = parsedDefaultLimit
    ? Math.min(parsedDefaultLimit, effectiveMaxLimit)
    : Math.min(10, effectiveMaxLimit);

  const parsedPage = parsePositiveIntParam(safeQuery.page);
  const parsedLimit = parsePositiveIntParam(safeQuery.limit);

  const page = parsedPage || 1;
  const limit = parsedLimit ? Math.min(parsedLimit, effectiveMaxLimit) : effectiveDefaultLimit;
  const rawSkip = (page - 1) * limit;
  const skip = Number.isSafeInteger(rawSkip) && rawSkip >= 0 ? rawSkip : 0;

  return {
    page,
    limit,
    skip,
  };
}

/**
 * Neutralize CSV formula injection (Excel/Sheets) and escape double quotes.
 */
function escapeCsvCell(value) {
  if (value === null || value === undefined) return '""';
  if (typeof value === 'number' && Number.isFinite(value)) {
    return String(value);
  }
  const str = String(value);
  const formulaSafe = /^[\s\u0000-\u001f]*[=+\-@]|^[\t\r\n\u0000-\u001f]/.test(str)
    ? `'${str}`
    : str;
  return `"${formulaSafe.replace(/"/g, '""')}"`;
}

module.exports = {
  MAX_SEARCH_LENGTH,
  MAX_PAGE_LIMIT,
  sanitizeRequest,
  escapeRegex,
  parsePagination,
  escapeCsvCell,
};
