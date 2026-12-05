import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import authService from '@/services/authService';
import API from '@/services/api';

vi.mock('@/services/authService', () => ({
  default: {
    getMe: vi.fn(),
    login: vi.fn(),
    logout: vi.fn(),
    register: vi.fn(),
  },
}));

function TestAuthConsumer() {
  const { user, isAuthenticated, login, logout } = useAuth();
  return (
    <div>
      <span data-testid="auth-state">{isAuthenticated ? user.email : 'anonymous'}</span>
      <button type="button" onClick={() => login('admin@inventiq.test', 'Password@123')}>
        DoLogin
      </button>
      <button type="button" onClick={() => logout()}>
        DoLogout
      </button>
    </div>
  );
}

describe('Phase 12 Frontend Cookie/CSRF & Storage Security', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  it('never stores authentication tokens in localStorage or sessionStorage on login, restore, or logout', async () => {
    authService.getMe.mockRejectedValueOnce(new Error('No session'));
    authService.login.mockResolvedValueOnce({
      success: true,
      data: {
        user: { _id: 'u1', email: 'admin@inventiq.test', role: 'admin', fullName: 'Admin' },
        csrfToken: 'csrf-123',
      },
    });
    authService.logout.mockResolvedValueOnce({ success: true });

    render(
      <AuthProvider>
        <TestAuthConsumer />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('auth-state')).toHaveTextContent('anonymous');
    });

    fireEvent.click(screen.getByText('DoLogin'));

    await waitFor(() => {
      expect(screen.getByTestId('auth-state')).toHaveTextContent('admin@inventiq.test');
    });

    expect(window.localStorage.getItem('token')).toBeNull();
    expect(window.sessionStorage.getItem('token')).toBeNull();
    expect(window.localStorage.length).toBe(0);

    fireEvent.click(screen.getByText('DoLogout'));

    await waitFor(() => {
      expect(screen.getByTestId('auth-state')).toHaveTextContent('anonymous');
    });
    expect(authService.logout).toHaveBeenCalledTimes(1);
    expect(window.localStorage.getItem('token')).toBeNull();
  });

  it('configures Axios with withCredentials and attaches X-CSRF-Token from cookie on mutations', async () => {
    expect(API.defaults.withCredentials).toBe(true);
    document.cookie = 'inventiq_csrf=cookie_csrf_abc; path=/';

    const handlers = API.interceptors.request.handlers;
    const reqHandler = handlers[0].fulfilled;
    const postConfig = reqHandler({ method: 'post', headers: {} });
    expect(postConfig.headers['X-CSRF-Token']).toBe('cookie_csrf_abc');

    const getConfig = reqHandler({ method: 'get', headers: {} });
    expect(getConfig.headers['X-CSRF-Token']).toBeUndefined();
  });
});
