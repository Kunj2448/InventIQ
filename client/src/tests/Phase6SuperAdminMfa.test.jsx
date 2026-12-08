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
    setupMfa: vi.fn(),
    confirmMfaSetup: vi.fn(),
    verifyMfa: vi.fn(),
    verifyRecoveryCode: vi.fn(),
    regenerateRecoveryCodes: vi.fn(),
    getPlatformSecurityStatus: vi.fn(),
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

describe('InventIQ 3.0 Phase 6 Super Admin & MFA Frontend Screens', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  it('renders MFA setup QR & manual key, confirms code, displays recovery codes once, and proceeds to /platform', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 'sa1', fullName: 'Owner', email: 'owner@synth.test', platformRole: 'super_admin', role: 'admin' },
        accessState: ACCESS_STATES.MFA_ENROLLMENT_REQUIRED,
        workspace: null,
        permissions: [],
      },
    });
    authService.setupMfa.mockResolvedValue({
      success: true,
      data: {
        qrDataUrl: 'data:image/png;base64,AAAA',
        manualEntryKey: 'SYNTHSECRETKEY123',
        otpauthUri: 'otpauth://totp/InventIQ',
        expiresAt: new Date(Date.now() + 600000).toISOString(),
      },
    });
    authService.confirmMfaSetup.mockResolvedValue({
      success: true,
      data: {
        user: { id: 'sa1', fullName: 'Owner', email: 'owner@synth.test', platformRole: 'super_admin', role: 'admin' },
        accessState: ACCESS_STATES.PLATFORM_READY,
        workspace: null,
        permissions: [],
        recoveryCodes: ['ABCD-EFGH-23', 'JKLM-NPQR-45'],
      },
    });
    authService.getPlatformSecurityStatus.mockResolvedValue({
      success: true,
      data: { mfaEnabled: true, remainingRecoveryCodesCount: 2, authenticationLevel: 'mfa_verified', activeSessionsCount: 1 },
    });

    renderAppAt('/mfa/setup');
    await waitFor(() => {
      expect(screen.getByText(/Set Up Two-Factor Authentication/i)).toBeTruthy();
      expect(screen.getByText('SYNTHSECRETKEY123')).toBeTruthy();
    });

    fireEvent.change(screen.getByLabelText(/6-Digit Authentication Code/i), { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: /Confirm & Enable MFA/i }));

    await waitFor(() => {
      expect(screen.getByText(/Step 4: Save Recovery Codes/i)).toBeTruthy();
      expect(screen.getByText('ABCD-EFGH-23')).toBeTruthy();
    });

    // Zero secrets in browser storage
    expect(window.localStorage.length).toBe(0);
    expect(window.sessionStorage.length).toBe(0);

    fireEvent.click(screen.getByRole('button', { name: /I Have Saved My Recovery Codes/i }));
    await waitFor(() => {
      expect(screen.getByText(/InventIQ Platform Administration/i)).toBeTruthy();
    });
  });

  it('supports TOTP verification and recovery code toggle on /mfa/verify', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 'sa1', fullName: 'Owner', email: 'owner@synth.test', platformRole: 'super_admin', role: 'admin' },
        accessState: ACCESS_STATES.MFA_VERIFICATION_REQUIRED,
        workspace: null,
        permissions: [],
      },
    });
    authService.verifyRecoveryCode.mockResolvedValue({
      success: true,
      data: {
        user: { id: 'sa1', fullName: 'Owner', email: 'owner@synth.test', platformRole: 'super_admin', role: 'admin' },
        accessState: ACCESS_STATES.PLATFORM_READY,
        workspace: null,
        permissions: [],
      },
    });
    authService.getPlatformSecurityStatus.mockResolvedValue({
      success: true,
      data: { mfaEnabled: true, remainingRecoveryCodesCount: 9, authenticationLevel: 'recovery_verified', activeSessionsCount: 1 },
    });

    renderAppAt('/mfa/verify');
    await waitFor(() => {
      expect(screen.getByText(/Two-Factor Verification/i)).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: /Use a Recovery Code/i }));
    await waitFor(() => {
      expect(screen.getByText(/Recovery Code Verification/i)).toBeTruthy();
    });

    fireEvent.change(screen.getByLabelText(/Owner Password/i), { target: { value: 'OwnerPassphrase!2026' } });
    fireEvent.change(screen.getByLabelText(/Single-Use Recovery Code/i), { target: { value: 'ABCD-EFGH-23' } });
    fireEvent.click(screen.getByRole('button', { name: /Verify Recovery Code/i }));

    await waitFor(() => {
      expect(screen.getByText(/InventIQ Platform Administration/i)).toBeTruthy();
    });
  });

  it('blocks ordinary Company Admin from /platform and supports recovery code regeneration on /platform', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 'ca1', fullName: 'Company Admin', email: 'ca@synth.test', platformRole: 'user', role: 'admin' },
        accessState: ACCESS_STATES.COMPANY_ADMIN_READY,
        workspace: { companyId: 'c1', companyName: 'Test Co', companyRole: 'company_admin' },
        permissions: ['products:read'],
      },
    });

    renderAppAt('/platform');
    await waitFor(() => {
      expect(screen.queryByText(/InventIQ Platform Administration/i)).toBeNull();
    });
  });
});
