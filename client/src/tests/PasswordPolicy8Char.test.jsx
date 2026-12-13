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
    registerCompanyAdmin: vi.fn(),
    registerStaff: vi.fn(),
    recoverPassword: vi.fn(),
    changeAccountPassword: vi.fn(),
    getRecoveryCodesStatus: vi.fn(),
    getAccountProfile: vi.fn(),
    getAccountSettings: vi.fn(),
    getMySessions: vi.fn(),
    getMySecurityActivity: vi.fn(),
  },
}));

function renderAt(route) {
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

describe('InventIQ 3.0 — 8-Character Password Policy Frontend', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authService.getMe.mockRejectedValue(new Error('Unauthenticated'));
    authService.getRecoveryCodesStatus.mockResolvedValue({ success: true, data: { remainingCount: 8 } });
  });

  it('RegisterPage rejects 7-char passwords and accepts 8-char passwords', async () => {
    authService.registerStaff.mockResolvedValue({
      success: true,
      data: { recoveryCodes: ['AAAA-BBBB-CCCC-DDDD'] },
    });

    renderAt('/register/staff');
    await waitFor(() => expect(screen.getByLabelText(/Full Name/i)).toBeTruthy(), { timeout: 6000 });

    fireEvent.change(screen.getByLabelText(/Full Name/i), { target: { value: 'Staff Eight' } });
    fireEvent.change(screen.getByLabelText(/Email Address/i), { target: { value: 'staff8@test.com' } });
    fireEvent.change(screen.getByLabelText(/^Password$/i), { target: { value: 'Pass12!' } });
    fireEvent.change(screen.getByLabelText(/Confirm Password/i), { target: { value: 'Pass12!' } });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: /Create Staff Account/i }));

    await waitFor(() => expect(screen.getByText(/at least 8 characters/i)).toBeTruthy());

    fireEvent.change(screen.getByLabelText(/^Password$/i), { target: { value: 'Pass123!' } });
    fireEvent.change(screen.getByLabelText(/Confirm Password/i), { target: { value: 'Pass123!' } });
    fireEvent.click(screen.getByRole('button', { name: /Create Staff Account/i }));

    await waitFor(() => expect(authService.registerStaff).toHaveBeenCalledTimes(1));
  });

  it('RecoverPasswordPage rejects 7-char passwords and accepts 8-char passwords', async () => {
    authService.recoverPassword.mockResolvedValue({ success: true });

    renderAt('/recover-password');
    await waitFor(() => expect(screen.getByLabelText(/Account Email/i)).toBeTruthy(), { timeout: 6000 });

    fireEvent.change(screen.getByLabelText(/Account Email/i), { target: { value: 'user@test.com' } });
    fireEvent.change(screen.getByLabelText(/Single-Use Recovery Code/i), { target: { value: 'AAAA-BBBB-CCCC-DDDD' } });
    fireEvent.change(screen.getByLabelText(/New Password \(min 8 chars\)/i), { target: { value: 'Short7!' } });
    fireEvent.change(screen.getByLabelText(/Confirm New Password/i), { target: { value: 'Short7!' } });
    fireEvent.click(screen.getByRole('button', { name: /Update Password/i }));

    await waitFor(() => expect(screen.getByText(/at least 8 characters/i)).toBeTruthy());

    fireEvent.change(screen.getByLabelText(/New Password \(min 8 chars\)/i), { target: { value: 'Valid8!a' } });
    fireEvent.change(screen.getByLabelText(/Confirm New Password/i), { target: { value: 'Valid8!a' } });
    fireEvent.click(screen.getByRole('button', { name: /Update Password/i }));

    await waitFor(() => expect(authService.recoverPassword).toHaveBeenCalledTimes(1));
  });

  it('AccountProfileSecurityPage rejects 7-char passwords and accepts 8-char passwords', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 'u1', fullName: 'Admin', email: 'admin@test.com', platformRole: 'user', accountType: 'company_admin' },
        accessState: ACCESS_STATES.COMPANY_ADMIN_READY,
        workspace: { companyId: 'c1', companyName: 'Co', companyRole: 'company_admin' },
        permissions: [],
      },
    });
    authService.changeAccountPassword.mockResolvedValue({ success: true });

    renderAt('/account/profile');
    await waitFor(() => expect(screen.getByLabelText(/Current Password/i)).toBeTruthy(), { timeout: 6000 });

    fireEvent.change(screen.getByLabelText(/Current Password/i), { target: { value: 'OldPass8!' } });
    fireEvent.change(screen.getByLabelText(/^New Password$/i), { target: { value: 'Short7!' } });
    fireEvent.change(screen.getByLabelText(/Confirm New Password/i), { target: { value: 'Short7!' } });
    fireEvent.click(screen.getByRole('button', { name: /Update Password/i }));

    await waitFor(() => expect(screen.getByText(/at least 8 characters/i)).toBeTruthy());

    fireEvent.change(screen.getByLabelText(/^New Password$/i), { target: { value: 'NewPass8!' } });
    fireEvent.change(screen.getByLabelText(/Confirm New Password/i), { target: { value: 'NewPass8!' } });
    fireEvent.click(screen.getByRole('button', { name: /Update Password/i }));

    await waitFor(() => expect(authService.changeAccountPassword).toHaveBeenCalledTimes(1));
  });
});
