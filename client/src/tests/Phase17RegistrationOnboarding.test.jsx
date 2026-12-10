import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ThemeProvider } from '@/context/ThemeContext';
import { ToastProvider } from '@/context/ToastContext';
import {
  AuthProvider,
  ACCESS_STATES,
  sanitizeReturnUrl,
  resolvePostAuthDestination,
} from '@/context/AuthContext';
import { AppRoutes } from '@/routes/AppRoutes';
import authService from '@/services/authService';
import api from '@/services/api';

vi.mock('@/services/authService', () => ({
  default: {
    getCsrfToken: vi.fn().mockResolvedValue({ success: true, data: { csrfToken: 'csrf' } }),
    getMe: vi.fn(),
    login: vi.fn(),
    logout: vi.fn().mockResolvedValue({ success: true }),
    logoutAll: vi.fn().mockResolvedValue({ success: true }),
    refresh: vi.fn(),
    register: vi.fn(),
    registerCompanyAdmin: vi.fn(),
    registerStaff: vi.fn(),
    verifyEmail: vi.fn(),
    resendVerificationEmail: vi.fn(),
    createCompanyOnboarding: vi.fn(),
    forgotPassword: vi.fn(),
    resetPassword: vi.fn(),
  },
}));

vi.mock('@/services/api', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
}));

function renderAppAt(route) {
  return render(
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={[route]}>
            <AppRoutes />
          </MemoryRouter>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}

describe('InventIQ 3.0 Phase 17 — Registration, Onboarding, Password Recovery & Routing', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.get.mockResolvedValue({ data: { success: true, data: {} } });
    authService.getMe.mockRejectedValue({ response: { status: 401 } });
  });

  it('1. renders clear Company Admin and Staff selection cards on /register without Super Admin options', async () => {
    renderAppAt('/register');

    await waitFor(() => {
      expect(screen.getByText(/Manage your business/i)).toBeTruthy();
      expect(screen.getByText(/Create Company Account/i)).toBeTruthy();
      expect(screen.getByText(/Join your company/i)).toBeTruthy();
      expect(screen.getByText(/Create Staff Account/i)).toBeTruthy();
    });
    expect(screen.queryByText(/Super Admin/i)).toBeNull();
  });

  it('2. supports ForgotPasswordPage and ResetPasswordPage submission & confirmation', async () => {
    authService.forgotPassword.mockResolvedValue({ success: true });
    renderAppAt('/forgot-password');

    fireEvent.change(await screen.findByLabelText(/Email Address/i), {
      target: { value: 'owner@business.test' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Send Reset Link/i }));

    await waitFor(() => {
      expect(authService.forgotPassword).toHaveBeenCalledWith('owner@business.test');
      expect(screen.getByText(/Check your email/i)).toBeTruthy();
    });
  });

  it('3. completes ResetPasswordPage with token from query string', async () => {
    authService.resetPassword.mockResolvedValue({ success: true });
    renderAppAt('/reset-password?token=abcdefghijklmnop123456');

    fireEvent.change(await screen.findByLabelText(/^New Password/i), {
      target: { value: 'StrongNewPass!2026' },
    });
    fireEvent.change(screen.getByLabelText(/Confirm New Password/i), {
      target: { value: 'StrongNewPass!2026' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Reset Password/i }));

    await waitFor(() => {
      expect(authService.resetPassword).toHaveBeenCalledWith({
        token: 'abcdefghijklmnop123456',
        newPassword: 'StrongNewPass!2026',
        confirmPassword: 'StrongNewPass!2026',
      });
      expect(screen.getByText(/Password reset complete/i)).toBeTruthy();
    });
  });

  it('4. validates returnUrl safely and enforces mandatory account-state gates', () => {
    expect(sanitizeReturnUrl('/products?status=low_stock')).toBe('/products?status=low_stock');
    expect(sanitizeReturnUrl('https://evil.test/phish')).toBeNull();
    expect(sanitizeReturnUrl('//evil.test')).toBeNull();
    expect(sanitizeReturnUrl('/login')).toBeNull();

    expect(resolvePostAuthDestination(ACCESS_STATES.EMAIL_VERIFICATION_REQUIRED, '/products')).toBe('/verify-email');
    expect(resolvePostAuthDestination(ACCESS_STATES.COMPANY_ONBOARDING_REQUIRED, '/products')).toBe('/onboarding/company');
    expect(resolvePostAuthDestination(ACCESS_STATES.MFA_VERIFICATION_REQUIRED, '/products')).toBe('/mfa/verify');
    expect(resolvePostAuthDestination(ACCESS_STATES.MEMBERSHIP_SUSPENDED, '/products')).toBe('/workspace-status');
    expect(resolvePostAuthDestination(ACCESS_STATES.COMPANY_ADMIN_READY, '/products')).toBe('/products');
    expect(resolvePostAuthDestination(ACCESS_STATES.STAFF_READY, 'https://evil.test')).toBe('/dashboard');
  });

  it('5. removes sales widgets from restricted Staff dashboard when sales permissions are absent', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 's1', fullName: 'Catalog Staff', email: 'cat@staff.test', platformRole: 'user', accountType: 'staff', role: 'staff' },
        accessState: ACCESS_STATES.STAFF_READY,
        workspace: { id: 'c1', companyName: 'Apex Retail', status: 'active', companyRole: 'staff', employeeId: 'EMP-0003' },
        permissions: ['products:read'],
      },
    });
    api.get.mockImplementation((url) => {
      if (url.includes('/dashboard/summary')) {
        return Promise.resolve({
          data: {
            success: true,
            data: { operational: { totalActiveProducts: 10 }, charts: { salesPurchaseTrend: [] } },
          },
        });
      }
      if (url.includes('/notifications')) {
        return Promise.resolve({ data: { success: true, data: { notifications: [], unreadCount: 0 } } });
      }
      return Promise.resolve({ data: { success: true, data: {} } });
    });

    renderAppAt('/dashboard');

    await waitFor(() => {
      expect(screen.getByText(/Assigned Workspace Access/i)).toBeTruthy();
    });
    expect(screen.queryByText(/My Period Sales/i)).toBeNull();
    expect(screen.queryByText(/My Recent Sales/i)).toBeNull();
  });
});
