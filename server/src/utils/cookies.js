const crypto = require('crypto');

const ACCESS_COOKIE = 'inventiq_access';
const REFRESH_COOKIE = 'inventiq_refresh';
const CSRF_COOKIE = 'inventiq_csrf';

function parseCookies(req) {
  const header = req?.headers?.cookie;
  if (!header || typeof header !== 'string') return {};
  const cookies = {};
  const parts = header.split(';');
  for (const part of parts) {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim();
    const rawVal = part.slice(eqIdx + 1).trim();
    if (!key) continue;
    try {
      cookies[key] = decodeURIComponent(rawVal);
    } catch {
      cookies[key] = rawVal;
    }
  }
  return cookies;
}

function hashToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken)).digest('hex');
}

function generateOpaqueToken(bytes = 48) {
  return crypto.randomBytes(bytes).toString('hex');
}

function setAuthCookies(res, { accessToken, refreshToken, csrfToken, isProduction, sessionTtlMs }) {
  const accessMaxAge = 15 * 60; // 15 minutes in seconds
  const refreshMaxAge = Math.max(60, Math.floor((sessionTtlMs || 60 * 60 * 1000) / 1000));

  res.cookie(ACCESS_COOKIE, accessToken, {
    httpOnly: true,
    secure: Boolean(isProduction),
    sameSite: 'lax',
    path: '/api',
    maxAge: accessMaxAge * 1000,
  });

  if (refreshToken) {
    res.cookie(REFRESH_COOKIE, refreshToken, {
      httpOnly: true,
      secure: Boolean(isProduction),
      sameSite: 'strict',
      path: '/api/auth',
      maxAge: refreshMaxAge * 1000,
    });
  }

  if (csrfToken) {
    res.cookie(CSRF_COOKIE, csrfToken, {
      httpOnly: false,
      secure: Boolean(isProduction),
      sameSite: 'lax',
      path: '/',
      maxAge: refreshMaxAge * 1000,
    });
  }
}

function setCsrfCookie(res, { csrfToken, isProduction, maxAgeMs = 60 * 60 * 1000 }) {
  res.cookie(CSRF_COOKIE, csrfToken, {
    httpOnly: false,
    secure: Boolean(isProduction),
    sameSite: 'lax',
    path: '/',
    maxAge: maxAgeMs,
  });
}

function clearAuthCookies(res, isProduction) {
  const base = {
    secure: Boolean(isProduction),
  };
  res.clearCookie(ACCESS_COOKIE, { ...base, httpOnly: true, sameSite: 'lax', path: '/api' });
  res.clearCookie(REFRESH_COOKIE, { ...base, httpOnly: true, sameSite: 'strict', path: '/api/auth' });
  res.clearCookie(CSRF_COOKIE, { ...base, httpOnly: false, sameSite: 'lax', path: '/' });
}

module.exports = {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
  CSRF_COOKIE,
  parseCookies,
  hashToken,
  generateOpaqueToken,
  setAuthCookies,
  setCsrfCookie,
  clearAuthCookies,
};
