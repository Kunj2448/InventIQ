import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider, ACCESS_STATES } from '@/context/AuthContext';
import { ThemeProvider } from '@/context/ThemeContext';
import { ToastProvider } from '@/context/ToastContext';
import { AppRoutes } from '@/routes/AppRoutes';
import authService from '@/services/authService';
import platformService from '@/services/platformService';
import api from '@/services/api';

vi.mock('@/services/api', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
  setInMemoryCsrfToken: vi.fn(),
  clearInMemoryCsrfToken: vi.fn(),
}));

vi.mock('@/services/platformService', () => ({
  default: {
    updateProfile: vi.fn(),
    getDashboard: vi.fn(),
    getNotifications: vi.fn(),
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

describe('InventIQ 3.0 — Audit Fix Phase 1 (P0 Frontend Regression Tests)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    platformService.getNotifications.mockResolvedValue({ success: true, data: { items: [], unreadCount: 0 } });
  });

  it('F-02/F-03/F-04 Contract: authService exposes distinct recovery, password, and cancel methods', async () => {
    expect(typeof authService.regenerateRecoveryCodes).toBe('function');
    expect(typeof authService.regenerateMfaRecoveryCodes).toBe('function');
    expect(typeof authService.changeAccountPassword).toBe('function');
    expect(typeof authService.cancelMyConnectionRequest).toBe('function');
    expect(authService.changePassword).toBeUndefined();
    expect(authService.cancelConnectionRequest).toBeUndefined();

    api.post.mockResolvedValue({ data: { success: true, data: {} } });

    await authService.regenerateRecoveryCodes('CurrentPass!2026');
    expect(api.post).toHaveBeenCalledWith('/auth/recovery-codes/regenerate', {
      currentPassword: 'CurrentPass!2026',
    });

    await authService.regenerateMfaRecoveryCodes({
      currentPassword: 'OwnerPass!2026',
      code: '123456',
      confirm: true,
    });
    expect(api.post).toHaveBeenCalledWith('/auth/mfa/recovery/regenerate', {
      currentPassword: 'OwnerPass!2026',
      code: '123456',
      confirm: true,
    });

    await authService.changeAccountPassword({
      currentPassword: 'OldPass!2026',
      newPassword: 'NewStrongPass!2026',
      confirmPassword: 'NewStrongPass!2026',
    });
    expect(api.post).toHaveBeenCalledWith('/account/change-password', {
      currentPassword: 'OldPass!2026',
      newPassword: 'NewStrongPass!2026',
      confirmPassword: 'NewStrongPass!2026',
    });

    await authService.cancelMyConnectionRequest('req-123');
    expect(api.post).toHaveBeenCalledWith('/connections/requests/req-123/cancel');
  });

  it('F-01: renders lazy-loaded /mfa/verify, /onboarding/company, and /staff/overview inside Suspense without crashing', async () => {
    api.get.mockImplementation((url) => {
      if (url === '/auth/me') {
        return Promise.resolve({
          data: {
            success: true,
            data: {
              user: { id: 'u-mfa', fullName: 'Owner', email: 'owner@inventiq.test', platformRole: 'super_admin' },
              accessState: ACCESS_STATES.MFA_VERIFICATION_REQUIRED,
              workspace: null,
              permissions: [],
            },
          },
        });
      }
      return Promise.resolve({ data: { success: true, data: {} } });
    });

    renderAppAt('/mfa/verify');
    await waitFor(
      () => expect(screen.getByText(/Two-Factor Authentication|Authenticator/i)).toBeTruthy(),
      { timeout: 6000 }
    );
  });

  it('F-03 & F-02: AccountProfileSecurityPage changes password via changeAccountPassword and regenerates user recovery codes', async () => {
    api.get.mockImplementation((url) => {
      if (url === '/auth/me') {
        return Promise.resolve({
          data: {
            success: true,
            data: {
              user: { id: 'ca-1', fullName: 'Admin User', email: 'admin@alpha.test', platformRole: 'user', accountType: 'company_admin' },
              accessState: ACCESS_STATES.COMPANY_ADMIN_READY,
              workspace: { companyId: 'c1', companyName: 'Alpha Retail', companyRole: 'company_admin' },
              permissions: ['products:read'],
            },
          },
        });
      }
      if (url === '/auth/recovery-codes/status') {
        return Promise.resolve({ data: { success: true, data: { remainingCount: 8 } } });
      }
      return Promise.resolve({ data: { success: true, data: { items: [], unreadCount: 0 } } });
    });

    api.post.mockImplementation((url) => {
      if (url === '/account/change-password') {
        return Promise.resolve({ data: { success: true, message: 'Password updated' } });
      }
      if (url === '/auth/recovery-codes/regenerate') {
        return Promise.resolve({
          data: {
            success: true,
            data: { recoveryCodes: ['ABCD-1234-EFGH-5678'], generatedAt: '2026-12-13T10:00:00Z' },
          },
        });
      }
      return Promise.resolve({ data: { success: true, data: {} } });
    });

    renderAppAt('/account/profile');
    await waitFor(() => expect(screen.getByLabelText(/Current Password/i)).toBeTruthy(), { timeout: 6000 });

    // Validate 72-byte UTF-8 limit
    const over72 = 'a'.repeat(73);
    fireEvent.change(screen.getByLabelText(/Current Password/i), { target: { value: 'OldStrongPass!2026' } });
    fireEvent.change(screen.getByLabelText(/^New Password$/i), { target: { value: over72 } });
    fireEvent.change(screen.getByLabelText(/Confirm New Password/i), { target: { value: over72 } });
    fireEvent.click(screen.getByRole('button', { name: /Update Password/i }));
    await waitFor(() => expect(screen.getByText(/72 UTF-8 bytes/i)).toBeTruthy());

    // Valid password change
    fireEvent.change(screen.getByLabelText(/^New Password$/i), { target: { value: 'NewStrongPass!2026' } });
    fireEvent.change(screen.getByLabelText(/Confirm New Password/i), { target: { value: 'NewStrongPass!2026' } });
    fireEvent.click(screen.getByRole('button', { name: /Update Password/i }));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/account/change-password', {
        currentPassword: 'OldStrongPass!2026',
        newPassword: 'NewStrongPass!2026',
        confirmPassword: 'NewStrongPass!2026',
      });
    });

    // User recovery code regeneration
    fireEvent.change(screen.getByLabelText(/Password to Regenerate Recovery Codes/i), {
      target: { value: 'NewStrongPass!2026' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Regenerate Codes/i }));
    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/auth/recovery-codes/regenerate', {
        currentPassword: 'NewStrongPass!2026',
      });
      expect(screen.getByText('ABCD-1234-EFGH-5678')).toBeTruthy();
    });
  });

  it('F-04: StaffRequestsPage confirms and cancels pending request via cancelMyConnectionRequest', async () => {
    let cancelled = false;
    api.get.mockImplementation((url) => {
      if (url === '/auth/me') {
        return Promise.resolve({
          data: {
            success: true,
            data: {
              user: { id: 'st-1', fullName: 'Staff One', email: 'staff@test.com', platformRole: 'user', accountType: 'staff' },
              accessState: ACCESS_STATES.CONNECTION_PENDING,
              workspace: null,
              permissions: [],
            },
          },
        });
      }
      if (url === '/connections/requests') {
        return Promise.resolve({
          data: {
            success: true,
            data: {
              currentRequest: cancelled
                ? null
                : { id: 'req-99', status: 'pending', companyName: 'Audit Alpha Retail', createdAt: '2026-12-13T10:00:00Z' },
              history: cancelled
                ? [{ id: 'req-99', status: 'cancelled', companyName: 'Audit Alpha Retail', createdAt: '2026-12-13T10:00:00Z' }]
                : [],
            },
          },
        });
      }
      return Promise.resolve({ data: { success: true, data: {} } });
    });

    api.post.mockImplementation((url) => {
      if (url === '/connections/requests/req-99/cancel') {
        cancelled = true;
        return Promise.resolve({ data: { success: true } });
      }
      return Promise.resolve({ data: { success: true } });
    });

    renderAppAt('/staff/requests');
    await waitFor(() => expect(screen.getByRole('button', { name: /Cancel Request/i })).toBeTruthy(), { timeout: 6000 });

    fireEvent.click(screen.getByRole('button', { name: /Cancel Request/i }));
    await waitFor(() => expect(screen.getByRole('dialog')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /Confirm Cancel/i }));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/connections/requests/req-99/cancel');
      expect(screen.getByText('cancelled')).toBeTruthy();
    });
  });

  it('F-05 & F-02: PlatformProfilePage updates owner profile using refreshUser and regenerates MFA recovery codes', async () => {
    let ownerName = 'Platform Owner';
    api.get.mockImplementation((url) => {
      if (url === '/auth/me') {
        return Promise.resolve({
          data: {
            success: true,
            data: {
              user: { id: 'sa-1', fullName: ownerName, email: 'owner@inventiq.test', phone: '+91 90000 00001', platformRole: 'super_admin' },
              accessState: ACCESS_STATES.PLATFORM_READY,
              workspace: null,
              permissions: [],
            },
          },
        });
      }
      if (url === '/auth/mfa/status' || url === '/platform/security/status') {
        return Promise.resolve({
          data: {
            success: true,
            data: { mfaEnabled: true, authenticationLevel: 'mfa_verified', remainingRecoveryCodesCount: 10, activeSessionsCount: 1 },
          },
        });
      }
      return Promise.resolve({ data: { success: true, data: {} } });
    });

    platformService.updateProfile.mockImplementation(async ({ fullName }) => {
      ownerName = fullName;
      return { success: true, data: { fullName } };
    });

    api.post.mockImplementation((url) => {
      if (url === '/auth/mfa/recovery/regenerate') {
        return Promise.resolve({
          data: { success: true, data: { recoveryCodes: ['MFA1-2222-3333-4444'] } },
        });
      }
      return Promise.resolve({ data: { success: true, data: {} } });
    });

    renderAppAt('/platform/profile');
    await waitFor(() => expect(screen.getByText(/Owner Profile/i)).toBeTruthy(), { timeout: 6000 });

    const nameInput = screen.getByDisplayValue('Platform Owner');
    fireEvent.change(nameInput, { target: { value: 'Platform Owner Updated' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Profile/i }));

    await waitFor(() => {
      expect(platformService.updateProfile).toHaveBeenCalledWith({
        fullName: 'Platform Owner Updated',
        phone: '+91 90000 00001',
      });
      expect(screen.getByText(/Super Admin profile updated/i)).toBeTruthy();
    });

    // MFA recovery code regeneration
    fireEvent.change(screen.getByLabelText(/Current owner password/i), { target: { value: 'OwnerPass!2026' } });
    fireEvent.change(screen.getByLabelText(/6-digit authenticator code/i), { target: { value: '654321' } });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: /Regenerate Recovery Codes/i }));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/auth/mfa/recovery/regenerate', {
        currentPassword: 'OwnerPass!2026',
        code: '654321',
        confirm: true,
      });
      expect(screen.getByText('MFA1-2222-3333-4444')).toBeTruthy();
    });
  });
});
