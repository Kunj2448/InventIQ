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

/**
 * Safely parse pagination query parameters with bounded limits.
 */
function parsePagination(query = {}, defaultLimit = 10) {
  const rawPage = Number.parseInt(query.page, 10);
  const rawLimit = Number.parseInt(query.limit, 10);

  const page = Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1;
  const limit =
    Number.isFinite(rawLimit) && rawLimit > 0
      ? Math.min(rawLimit, MAX_PAGE_LIMIT)
      : defaultLimit;

  return {
    page,
    limit,
    skip: (page - 1) * limit,
  };
}

/**
 * Neutralize CSV formula injection (Excel/Sheets) and escape double quotes.
 */
function escapeCsvCell(value) {
  const str = value === null || value === undefined ? '' : String(value);
  const formulaSafe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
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
