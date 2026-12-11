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
    verifyEmail: vi.fn(),
    resendVerificationEmail: vi.fn(),
    createCompanyOnboarding: vi.fn(),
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

describe('InventIQ 3.0 Phase 7 Frontend Registration, Verification & Company Onboarding', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders /register account type selector with Company Admin and Staff enabled (no Super Admin)', async () => {
    authService.getMe.mockRejectedValue(new Error('Unauthenticated'));
    renderAppAt('/register');

    await waitFor(() => {
      expect(screen.getByText(/Create your InventIQ account/i)).toBeTruthy();
      expect(screen.getByText(/Company Admin/i)).toBeTruthy();
      expect(screen.getByText(/^Staff$/i)).toBeTruthy();
      expect(screen.queryByText(/Coming in Phase 8/i)).toBeNull();
      expect(screen.queryByText(/Super Admin/i)).toBeNull();
    });
  });

  it('validates and submits /register/company form cleanly', async () => {
    authService.getMe.mockRejectedValue(new Error('Unauthenticated'));
    authService.registerCompanyAdmin.mockResolvedValue({
      success: true,
      data: { registrationAccepted: true, emailVerificationRequired: true },
    });

    renderAppAt('/register/company');
    await waitFor(() => {
      expect(screen.getByText(/Company Admin Registration/i)).toBeTruthy();
    });

    fireEvent.change(screen.getByLabelText(/Full Name/i), { target: { value: 'Aarav Mehta' } });
    fireEvent.change(screen.getByLabelText(/Work Email Address/i), { target: { value: 'aarav@synth.test' } });
    fireEvent.change(screen.getByLabelText(/^Password$/i), { target: { value: 'StrongCompanyPass!2026' } });
    fireEvent.change(screen.getByLabelText(/Confirm Password/i), { target: { value: 'StrongCompanyPass!2026' } });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: /Create Company Admin Account/i }));

    await waitFor(() => {
      expect(authService.registerCompanyAdmin).toHaveBeenCalledTimes(1);
      expect(screen.getByText(/Account created/i)).toBeTruthy();
    });
  });

  it('displays single-use recovery codes on registration and requires acknowledgement before continuing', async () => {
    authService.getMe.mockRejectedValue(new Error('Unauthenticated'));
    authService.registerCompanyAdmin.mockResolvedValue({
      success: true,
      data: {
        registrationAccepted: true,
        emailVerificationRequired: false,
        recoveryCodes: ['ABCD-1234-EF56-7890-ABCD'],
      },
    });

    renderAppAt('/register/company');
    await waitFor(() => {
      expect(screen.getByLabelText(/Full Name/i)).toBeTruthy();
    });

    fireEvent.change(screen.getByLabelText(/Full Name/i), { target: { value: 'Aarav Mehta' } });
    fireEvent.change(screen.getByLabelText(/Work Email Address/i), { target: { value: 'aarav@synth.test' } });
    fireEvent.change(screen.getByLabelText(/^Password$/i), { target: { value: 'StrongCompanyPass!2026' } });
    fireEvent.change(screen.getByLabelText(/Confirm Password/i), { target: { value: 'StrongCompanyPass!2026' } });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: /Create Company Admin Account/i }));

    await waitFor(() => {
      expect(screen.getByText('ABCD-1234-EF56-7890-ABCD')).toBeTruthy();
    });
    const continueBtn = screen.getByRole('button', { name: /Continue to Sign In/i });
    expect(continueBtn.disabled).toBe(true);
    fireEvent.click(screen.getByRole('checkbox'));
    expect(continueBtn.disabled).toBe(false);
  });

  it('walks through 4-step Company Onboarding wizard and redirects to /workspace', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 'u1', fullName: 'Aarav', email: 'aarav@synth.test', accountType: 'company_admin', role: 'admin' },
        accessState: ACCESS_STATES.COMPANY_ONBOARDING_REQUIRED,
        workspace: null,
        permissions: [],
      },
    });
    authService.createCompanyOnboarding.mockResolvedValue({
      success: true,
      data: {
        user: { id: 'u1', fullName: 'Aarav', email: 'aarav@synth.test', accountType: 'company_admin', role: 'admin' },
        accessState: ACCESS_STATES.COMPANY_ADMIN_READY,
        workspace: {
          companyId: 'c1',
          publicCompanyId: 'CMP-12345',
          companyName: 'Apex Electronics',
          companyRole: 'company_admin',
        },
        permissions: ['products:read'],
      },
    });

    renderAppAt('/onboarding/company');
    await waitFor(() => {
      expect(screen.getByText(/Step 1 — Business Information/i)).toBeTruthy();
    });

    fireEvent.change(screen.getByLabelText(/Company Name/i), { target: { value: 'Apex Electronics' } });
    fireEvent.click(screen.getByRole('button', { name: /Next/i }));

    await waitFor(() => expect(screen.getByText(/Step 2 — Contact & Location/i)).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /Next/i }));

    await waitFor(() => expect(screen.getByText(/Step 3 — Business & Invoice Preferences/i)).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /Next/i }));

    await waitFor(() => expect(screen.getByText(/Step 4 — Review & Create Company/i)).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /Create Company Workspace/i }));

    await waitFor(() => {
      expect(authService.createCompanyOnboarding).toHaveBeenCalledTimes(1);
      expect(screen.getByText(/CMP-12345/i)).toBeTruthy();
      expect(screen.getAllByText(/Apex Electronics/i).length).toBeGreaterThan(0);
    });
  });
});
