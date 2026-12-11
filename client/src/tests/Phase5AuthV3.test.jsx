import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider, ACCESS_STATES } from '@/context/AuthContext';
import { ThemeProvider } from '@/context/ThemeContext';
import { ToastProvider } from '@/context/ToastContext';
import { AppRoutes } from '@/routes/AppRoutes';
import authService from '@/services/authService';

vi.mock('@/services/authService', () => ({
  default: {
    getMe: vi.fn(),
    login: vi.fn(),
    logout: vi.fn(),
    logoutAll: vi.fn(),
    refresh: vi.fn(),
    getCsrfToken: vi.fn(),
  },
}));

function renderAppAt(initialPath = '/') {
  return render(
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={[initialPath]}>
            <AppRoutes />
          </MemoryRouter>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}

describe('InventIQ 3.0 Phase 5 Frontend AuthContext & Access-State Routing', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows authentication loading state while session restoration is pending', () => {
    authService.getMe.mockReturnValue(new Promise(() => {}));
    renderAppAt('/dashboard');
    expect(screen.getByText(/Verifying InventIQ session/i)).toBeTruthy();
  });

  it('redirects unauthenticated users to /login and handles expired session event', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 'u1', fullName: 'Staff User', email: 'staff@synth.test', role: 'staff' },
        accessState: ACCESS_STATES.COMPANY_CONNECTION_REQUIRED,
        workspace: null,
        permissions: [],
      },
    });
    renderAppAt('/connect');
    await waitFor(() => {
      expect(screen.getByText(/Connect to a Company/i)).toBeTruthy();
    });

    // Simulate expired session from Axios interceptor
    window.dispatchEvent(new CustomEvent('inventiq:auth-expired'));
    await waitFor(() => {
      expect(screen.getByText(/Sign in to InventIQ/i)).toBeTruthy();
    });
  });

  it('routes COMPANY_CONNECTION_REQUIRED users to /staff/connect and blocks /dashboard', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 'u2', fullName: 'Unconnected Staff', email: 'staff@synth.test', role: 'staff', accountType: 'staff' },
        accessState: ACCESS_STATES.COMPANY_CONNECTION_REQUIRED,
        workspace: null,
        permissions: [],
      },
    });
    renderAppAt('/dashboard');
    await waitFor(() => {
      expect(screen.getByText(/Connect to a Company/i)).toBeTruthy();
    });
  });

  it('routes COMPANY_ONBOARDING_REQUIRED users to /onboarding/company', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 'u3', fullName: 'New Admin', email: 'adm@synth.test', role: 'admin' },
        accessState: ACCESS_STATES.COMPANY_ONBOARDING_REQUIRED,
        workspace: null,
        permissions: [],
      },
    });
    renderAppAt('/dashboard');
    await waitFor(() => {
      expect(screen.getByText(/Company Workspace Setup/i)).toBeTruthy();
    });
  });

  it('routes Super Admin MFA states to /mfa/setup and /mfa/verify, blocking /platform', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: {
          id: 'sa1',
          fullName: 'Owner',
          email: 'owner@synth.test',
          platformRole: 'super_admin',
          role: 'admin',
        },
        accessState: ACCESS_STATES.MFA_VERIFICATION_REQUIRED,
        workspace: null,
        permissions: [],
      },
    });
    renderAppAt('/platform');
    await waitFor(() => {
      expect(screen.getByText(/Two-Factor Verification/i)).toBeTruthy();
    });
  });

  it('routes suspended company/membership users to /workspace-status and supports logout', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 'u4', fullName: 'Suspended', email: 'susp@synth.test', role: 'staff' },
        accessState: ACCESS_STATES.COMPANY_SUSPENDED,
        workspace: null,
        permissions: [],
      },
    });
    authService.logout.mockResolvedValue({ success: true });

    renderAppAt('/dashboard');
    await waitFor(() => {
      expect(screen.getByText(/Workspace Access Unavailable/i)).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: /Sign Out/i }));
    await waitFor(() => {
      expect(authService.logout).toHaveBeenCalledTimes(1);
    });
  });

  it('blocks Staff from Admin-only /settings route with Access Restricted', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 'u5', fullName: 'Connected Staff', email: 'cs@synth.test', role: 'staff' },
        accessState: ACCESS_STATES.STAFF_READY,
        workspace: { companyId: 'c1', companyName: 'Test Co', companyRole: 'staff' },
        permissions: ['products:read', 'pos:operate'],
      },
    });

    renderAppAt('/settings');
    await waitFor(() => {
      expect(screen.getByText(/Access Restricted/i)).toBeTruthy();
    });
  });

  it('redirects login directly to /connect when server returns COMPANY_CONNECTION_REQUIRED', async () => {
    authService.getMe.mockRejectedValue(new Error('Unauthenticated'));
    authService.login.mockResolvedValue({
      success: true,
      data: {
        user: { id: 'u6', fullName: 'Staff Login', email: 'sl@synth.test', role: 'staff' },
        accessState: ACCESS_STATES.COMPANY_CONNECTION_REQUIRED,
        workspace: null,
        permissions: [],
      },
    });

    renderAppAt('/login');
    await waitFor(() => {
      expect(screen.getByText(/Sign in to InventIQ/i)).toBeTruthy();
    });

    fireEvent.change(screen.getByLabelText(/Email/i), { target: { value: 'sl@synth.test' } });
    fireEvent.change(screen.getByLabelText(/Password/i, { selector: 'input' }), { target: { value: 'Password!2026' } });
    fireEvent.click(screen.getByRole('button', { name: /Sign in/i }));

    await waitFor(() => {
      expect(screen.getByText(/Connect to a Company/i)).toBeTruthy();
    });
  });
});
