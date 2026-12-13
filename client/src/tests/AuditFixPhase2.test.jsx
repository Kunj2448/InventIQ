import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import API, { setInMemoryCsrfToken } from '@/services/api';

describe('InventIQ 3.0 — Audit Fix Phase 2 (API 401 Interceptor Regression Tests)', () => {
  let originalAdapter;
  let authExpiredCount;
  let onAuthExpired;

  beforeEach(() => {
    originalAdapter = API.defaults.adapter;
    authExpiredCount = 0;
    onAuthExpired = () => {
      authExpiredCount += 1;
    };
    window.addEventListener('inventiq:auth-expired', onAuthExpired);
    setInMemoryCsrfToken('csrf-test-token');
  });

  afterEach(() => {
    API.defaults.adapter = originalAdapter;
    window.removeEventListener('inventiq:auth-expired', onAuthExpired);
  });

  it('does NOT call /auth/refresh or dispatch inventiq:auth-expired on invalid MFA, MFA recovery, password recovery, or login 401', async () => {
    const calls = [];
    API.defaults.adapter = async (config) => {
      calls.push(config.url);
      throw {
        config,
        response: { status: 401, data: { success: false, message: 'Invalid code' } },
      };
    };

    for (const url of ['/auth/mfa/verify', '/auth/mfa/recovery', '/auth/recover-password', '/auth/login']) {
      await expect(API.post(url, {})).rejects.toMatchObject({ response: { status: 401 } });
    }

    expect(calls).not.toContain('/auth/refresh');
    expect(authExpiredCount).toBe(0);
  });

  it('refreshes expired access token once on protected 401, coordinates concurrent requests, and retries both', async () => {
    const calls = [];
    let refreshed = false;

    API.defaults.adapter = async (config) => {
      calls.push(config.url);
      if (config.url === '/auth/refresh') {
        refreshed = true;
        return { status: 200, data: { success: true, data: { csrfToken: 'new-csrf' } }, config };
      }
      if (!refreshed) {
        throw {
          config,
          response: { status: 401, data: { success: false, message: 'Token expired' } },
        };
      }
      return { status: 200, data: { success: true, url: config.url }, config };
    };

    const [res1, res2] = await Promise.all([API.get('/products'), API.get('/sales')]);
    expect(res1.data.success).toBe(true);
    expect(res2.data.success).toBe(true);
    expect(calls.filter((u) => u === '/auth/refresh').length).toBe(1);
    expect(authExpiredCount).toBe(0);
  });

  it('dispatches inventiq:auth-expired when /auth/refresh fails and prevents infinite loops', async () => {
    const calls = [];
    API.defaults.adapter = async (config) => {
      calls.push(config.url);
      throw {
        config,
        response: { status: 401, data: { success: false, message: 'Session revoked' } },
      };
    };

    await expect(API.get('/products')).rejects.toMatchObject({ response: { status: 401 } });
    expect(calls.filter((u) => u === '/auth/refresh').length).toBe(1);
    expect(calls.filter((u) => u === '/products').length).toBe(1);
    expect(authExpiredCount).toBe(1);
  });
});
