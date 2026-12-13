import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ThemeProvider } from '@/context/ThemeContext';
import { AuthProvider } from '@/context/AuthContext';
import { AppRoutes } from '@/routes/AppRoutes';
import authService from '@/services/authService';

vi.mock('@/services/authService', () => ({
  default: {
    getCsrfToken: vi.fn().mockResolvedValue({ success: true, data: { csrfToken: 'csrf-tok' } }),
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
    getAccountProfile: vi.fn(),
    updateAccountProfile: vi.fn(),
    getAccountSettings: vi.fn(),
    updateAccountSettings: vi.fn(),
    changeAccountPassword: vi.fn(),
    setupMfa: vi.fn(),
    confirmMfaSetup: vi.fn(),
    verifyMfa: vi.fn(),
    verifyRecoveryCode: vi.fn(),
    regenerateRecoveryCodes: vi.fn(),
    changeOwnerPassword: vi.fn(),
    getPlatformSecurityStatus: vi.fn(),
  },
}));

function renderAppAt(route = '/register') {
  return render(
    <ThemeProvider>
      <AuthProvider>
        <MemoryRouter initialEntries={[route]}>
          <AppRoutes />
        </MemoryRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}

const UNCONNECTED_STAFF_AUTH = {
  user: {
    id: 'st-1',
    fullName: 'Riya Sharma',
    email: 'riya@inventiq-synth.test',
    platformRole: 'user',
    accountType: 'staff',
    emailVerified: true,
    role: 'staff',
  },
  accessState: 'COMPANY_CONNECTION_REQUIRED',
  workspace: null,
  permissions: [],
};

describe('InventIQ 3.0 Phase 8 Staff Registration & Restricted Workspace Frontend', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
  });

  it('enables Staff selection on /register and validates/submits /register/staff', async () => {
    authService.getMe.mockRejectedValue(new Error('Unauthenticated'));
    authService.registerStaff.mockResolvedValue({
      success: true,
      data: { registrationAccepted: true, emailVerificationRequired: true },
    });

    renderAppAt('/register');
    await waitFor(() => {
      expect(screen.getByText(/^Staff$/i)).toBeTruthy();
    });
    fireEvent.click(screen.getByText(/^Staff$/i));

    await waitFor(() => {
      expect(screen.getByText(/Staff Registration/i)).toBeTruthy();
    });

    // Mismatched password validation
    fireEvent.change(screen.getByLabelText(/Full Name/i), { target: { value: 'Riya Sharma' } });
    fireEvent.change(screen.getByLabelText(/Email Address/i), { target: { value: 'riya@inventiq-synth.test' } });
    fireEvent.change(screen.getByLabelText(/^Password$/i), { target: { value: 'StaffPassphrase!2026' } });
    fireEvent.change(screen.getByLabelText(/Confirm Password/i), { target: { value: 'Mismatch!2026' } });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: /Create Staff Account/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toMatch(/does not match/i);
    });

    // Fix confirm password & submit
    fireEvent.change(screen.getByLabelText(/Confirm Password/i), { target: { value: 'StaffPassphrase!2026' } });
    fireEvent.click(screen.getByRole('button', { name: /Create Staff Account/i }));

    await waitFor(() => {
      expect(authService.registerStaff).toHaveBeenCalledTimes(1);
      expect(screen.getByText(/Account created/i)).toBeTruthy();
    });
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });

  it('redirects verified unconnected Staff login to /staff/connect and hides company business modules', async () => {
    authService.getMe.mockRejectedValue(new Error('Unauthenticated'));
    authService.login.mockResolvedValue({
      success: true,
      data: UNCONNECTED_STAFF_AUTH,
    });

    renderAppAt('/login');
    await waitFor(() => {
      expect(screen.getByLabelText(/Email/i)).toBeTruthy();
    });

    fireEvent.change(screen.getByLabelText(/Email/i), { target: { value: 'riya@inventiq-synth.test' } });
    const pwInput = screen.getAllByLabelText(/Password/i).find((el) => el.tagName === 'INPUT');
    fireEvent.change(pwInput, { target: { value: 'StaffPassphrase!2026' } });
    fireEvent.click(screen.getByRole('button', { name: /Sign In/i }));

    await waitFor(() => {
      expect(screen.getByText(/Connect to a Company/i)).toBeTruthy();
      expect(screen.getAllByText(/Not connected/i).length).toBeGreaterThanOrEqual(1);
    });

    // Sidebar displays only Connection, My Profile, Settings — never company modules
    expect(screen.getByRole('link', { name: /Connect to Company/i })).toBeTruthy();
    expect(screen.getByRole('link', { name: /^My Profile$/i })).toBeTruthy();
    expect(screen.getByRole('link', { name: /Personal Settings/i })).toBeTruthy();
    expect(screen.queryByText(/Point of Sale/i)).toBeNull();
    expect(screen.queryByText(/Purchases/i)).toBeNull();
    expect(screen.queryByText(/Suppliers/i)).toBeNull();
    expect(screen.queryByText(/Reports/i)).toBeNull();

    // Mobile nav toggle works cleanly
    const menuBtn = screen.getByRole('button', { name: /Open navigation menu/i });
    fireEvent.click(menuBtn);
    expect(screen.getByLabelText(/Mobile Staff Navigation/i)).toBeTruthy();
  });

  it('blocks unconnected Staff from company routes (/dashboard, /products, /sales, /reports) and restores restricted state', async () => {
    authService.getMe.mockResolvedValue({ success: true, data: UNCONNECTED_STAFF_AUTH });

    for (const restrictedRoute of ['/dashboard', '/products', '/sales', '/reports', '/platform']) {
      const { unmount } = renderAppAt(restrictedRoute);
      await waitFor(() => {
        expect(screen.getByText(/Connect to a Company/i)).toBeTruthy();
      });
      unmount();
    }
  });

  it('supports /staff/profile editing, /staff/settings theme switching, password change, and sign out', async () => {
    authService.getMe.mockResolvedValue({ success: true, data: UNCONNECTED_STAFF_AUTH });
    authService.getAccountProfile.mockResolvedValue({
      success: true,
      data: {
        profile: {
          id: 'st-1',
          fullName: 'Riya Sharma',
          email: 'riya@inventiq-synth.test',
          phone: '',
          accountType: 'staff',
          emailVerified: true,
          connectionStatus: 'not_connected',
        },
      },
    });
    authService.updateAccountProfile.mockResolvedValue({
      success: true,
      data: {
        profile: {
          id: 'st-1',
          fullName: 'Riya Updated',
          email: 'riya@inventiq-synth.test',
          phone: '+91 98111 22334',
          accountType: 'staff',
          emailVerified: true,
          connectionStatus: 'not_connected',
        },
      },
    });
    authService.getAccountSettings.mockResolvedValue({
      success: true,
      data: { preferences: { theme: 'light', compactView: false } },
    });
    authService.updateAccountSettings.mockResolvedValue({
      success: true,
      data: { preferences: { theme: 'dark', compactView: false } },
    });
    authService.changeAccountPassword.mockResolvedValue({
      success: true,
      data: { reauthenticationRequired: true },
    });

    // Profile editing
    const { unmount } = renderAppAt('/staff/profile');
    await waitFor(() => {
      expect(screen.getByDisplayValue('Riya Sharma')).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('button', { name: /Edit Profile/i }));
    fireEvent.change(screen.getByLabelText(/Full Name/i), { target: { value: 'Riya Updated' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Changes/i }));

    await waitFor(() => {
      expect(authService.updateAccountProfile).toHaveBeenCalledTimes(1);
      expect(screen.getByText(/Personal profile updated successfully/i)).toBeTruthy();
    });
    unmount();

    // Settings theme switching + password change -> sign out
    renderAppAt('/staff/settings');
    await waitFor(() => {
      expect(screen.getByRole('radio', { name: /Dark/i })).toBeTruthy();
    }, { timeout: 6000 });
    fireEvent.click(screen.getByRole('radio', { name: /Dark/i }));
    await waitFor(() => {
      expect(authService.updateAccountSettings).toHaveBeenCalledWith({ theme: 'dark' });
    });

    fireEvent.change(screen.getByLabelText(/Current Password/i), { target: { value: 'StaffPassphrase!2026' } });
    fireEvent.change(screen.getByLabelText(/^New Password$/i), { target: { value: 'NewStaffPassphrase!2026' } });
    fireEvent.change(screen.getByLabelText(/Confirm New Password/i), { target: { value: 'NewStaffPassphrase!2026' } });
    fireEvent.click(screen.getByRole('button', { name: /Update Password/i }));

    await waitFor(() => {
      expect(authService.changeAccountPassword).toHaveBeenCalledTimes(1);
      expect(authService.logout).toHaveBeenCalledTimes(1);
    });
  });
});
