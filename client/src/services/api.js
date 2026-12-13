import axios from 'axios';

const CSRF_COOKIE_NAME = 'inventiq_csrf';
const MUTATING_METHODS = new Set(['post', 'put', 'patch', 'delete']);

let inMemoryCsrfToken = null;
let refreshPromise = null;

function readCookie(name) {
  if (typeof document === 'undefined' || !document.cookie) return null;
  const prefix = `${name}=`;
  const parts = document.cookie.split(';');
  for (const part of parts) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      try {
        return decodeURIComponent(trimmed.slice(prefix.length));
      } catch {
        return trimmed.slice(prefix.length);
      }
    }
  }
  return null;
}

export function setInMemoryCsrfToken(token) {
  inMemoryCsrfToken = token || null;
}

const API = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  timeout: 15000,
  withCredentials: true,
});

// Request Interceptor to attach CSRF double-submit token on state-changing requests
API.interceptors.request.use(
  (config) => {
    const method = String(config.method || 'get').toLowerCase();
    if (MUTATING_METHODS.has(method)) {
      const csrfToken = readCookie(CSRF_COOKIE_NAME) || inMemoryCsrfToken;
      if (csrfToken) {
        config.headers['X-CSRF-Token'] = csrfToken;
      }
    }
    return config;
  },
  (error) => Promise.reject(error)
);

const AUTH_CHALLENGE_ENDPOINTS = new Set([
  '/auth/login',
  '/auth/refresh',
  '/auth/logout',
  '/auth/mfa/verify',
  '/auth/mfa/recovery',
  '/auth/recover-password',
]);

function normalizeRequestPath(url = '') {
  const withoutOrigin = String(url).replace(/^https?:\/\/[^/]+/i, '');
  const pathOnly = withoutOrigin.split('?')[0].replace(/\/+$/, '');
  return pathOnly.replace(/^\/api(?=\/)/, '');
}

// Response Interceptor for silent refresh + centralized 401 handling
API.interceptors.response.use(
  (response) => {
    const csrfFromBody = response?.data?.data?.csrfToken;
    if (csrfFromBody) {
      inMemoryCsrfToken = csrfFromBody;
    }
    return response;
  },
  async (error) => {
    const status = error.response?.status;
    const originalRequest = error.config || {};
    const requestUrl = originalRequest.url || '';
    const normalizedPath = normalizeRequestPath(requestUrl);
    const isAuthChallengeEndpoint = AUTH_CHALLENGE_ENDPOINTS.has(normalizedPath);

    if (status === 401 && !isAuthChallengeEndpoint && !originalRequest._retry) {
      originalRequest._retry = true;
      try {
        if (!refreshPromise) {
          const csrfToken = readCookie(CSRF_COOKIE_NAME) || inMemoryCsrfToken;
          refreshPromise = API.post(
            '/auth/refresh',
            {},
            csrfToken ? { headers: { 'X-CSRF-Token': csrfToken } } : undefined
          ).finally(() => {
            refreshPromise = null;
          });
        }
        await refreshPromise;
        return API(originalRequest);
      } catch (refreshError) {
        inMemoryCsrfToken = null;
        if (normalizedPath !== '/auth/me') {
          window.dispatchEvent(new CustomEvent('inventiq:auth-expired'));
        }
        return Promise.reject(refreshError);
      }
    }

    if (status === 429) {
      const retryAfterRaw = error.response?.headers?.['retry-after'];
      const retryAfterSeconds = retryAfterRaw ? Number(retryAfterRaw) : null;
      const waitHint =
        Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0
          ? ` Please wait ${retryAfterSeconds}s and try again.`
          : ' Please wait a moment and try again.';
      error.retryAfterSeconds = Number.isFinite(retryAfterSeconds) ? retryAfterSeconds : null;
      if (error.response?.data && typeof error.response.data === 'object' && !error.response.data.message) {
        error.response.data.message = `Rate limit reached.${waitHint}`;
      }
      return Promise.reject(error);
    }

    if (status === 401 && !isAuthChallengeEndpoint && normalizedPath !== '/auth/me') {
      window.dispatchEvent(new CustomEvent('inventiq:auth-expired'));
    }

    return Promise.reject(error);
  }
);

export default API;
