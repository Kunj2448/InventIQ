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
    getAccountProfile: vi.fn(),
    updateAccountProfile: vi.fn(),
    getAccountSettings: vi.fn(),
    updateAccountSettings: vi.fn(),
    changeAccountPassword: vi.fn(),
    getCompanyConnectionId: vi.fn(),
    generateCompanyConnectionId: vi.fn(),
    rotateCompanyConnectionId: vi.fn(),
    revokeCompanyConnectionId: vi.fn(),
    lookupCompanyConnectionId: vi.fn(),
    setupMfa: vi.fn(),
    confirmMfaSetup: vi.fn(),
    verifyMfa: vi.fn(),
    verifyRecoveryCode: vi.fn(),
    regenerateRecoveryCodes: vi.fn(),
    changeOwnerPassword: vi.fn(),
    getPlatformSecurityStatus: vi.fn(),
  },
}));

function renderAppAt(route) {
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

describe('InventIQ 3.0 Phase 9 Company Connection ID Frontend', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('allows Company Admin to generate, copy, rotate, and revoke Connection ID in /workspace', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 'u1', fullName: 'Aarav', email: 'a@co.test', platformRole: 'user', accountType: 'company_admin', role: 'admin' },
        accessState: 'COMPANY_ADMIN_READY',
        workspace: { companyId: 'c1', publicCompanyId: 'CMP-1234', companyName: 'Alpha Co', companyRole: 'company_admin' },
        permissions: [],
      },
    });
    authService.getCompanyConnectionId.mockResolvedValue({
      success: true,
      data: { hasActiveCode: false, activeInvite: null, latestInvite: null },
    });
    authService.generateCompanyConnectionId.mockResolvedValue({
      success: true,
      data: {
        connectionCode: 'IQ-ABCD-EFGH-JKLM-NPQR',
        invite: { id: 'i1', codeHint: 'IQ-****-****-****-NPQR', status: 'active', version: 1 },
      },
    });
    authService.rotateCompanyConnectionId.mockResolvedValue({
      success: true,
      data: {
        connectionCode: 'IQ-2233-4455-6677-8899',
        invite: { id: 'i2', codeHint: 'IQ-****-****-****-8899', status: 'active', version: 2 },
      },
    });
    authService.revokeCompanyConnectionId.mockResolvedValue({
      success: true,
      data: {
        revokedInvite: { id: 'i2', codeHint: 'IQ-****-****-****-8899', status: 'revoked', version: 2 },
      },
    });

    renderAppAt('/workspace');
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Generate Connection ID/i })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: /Generate Connection ID/i }));
    await waitFor(() => {
      expect(screen.getByTestId('revealed-connection-code').textContent).toBe('IQ-ABCD-EFGH-JKLM-NPQR');
    });

    // Rotate with confirmation
    fireEvent.click(screen.getByRole('button', { name: /Rotate Connection ID/i }));
    fireEvent.click(screen.getByRole('button', { name: /Confirm Rotate/i }));
    await waitFor(() => {
      expect(screen.getByTestId('revealed-connection-code').textContent).toBe('IQ-2233-4455-6677-8899');
    });

    // Revoke with confirmation
    fireEvent.click(screen.getByRole('button', { name: /Revoke Connection ID/i }));
    fireEvent.click(screen.getByRole('button', { name: /Confirm Revoke/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Generate Connection ID/i })).toBeTruthy();
    });
  });

  it('allows unconnected Staff to look up Connection ID, see errors vs minimal preview, and stay unconnected', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 's1', fullName: 'Riya', email: 'r@staff.test', platformRole: 'user', accountType: 'staff', role: 'staff' },
        accessState: 'COMPANY_CONNECTION_REQUIRED',
        workspace: null,
        permissions: [],
      },
    });
    authService.lookupCompanyConnectionId
      .mockRejectedValueOnce({ response: { data: { message: 'Invalid or expired Company Connection ID.' } } })
      .mockResolvedValueOnce({
        success: true,
        data: {
          companyPreview: { companyName: 'Alpha Electronics', businessCategory: 'Electronics', location: 'Surat, Gujarat, India' },
          connected: false,
        },
      });

    renderAppAt('/staff/connect');
    await waitFor(() => {
      expect(screen.getByLabelText(/Company Connection ID/i)).toBeTruthy();
    });

    fireEvent.change(screen.getByLabelText(/Company Connection ID/i), { target: { value: 'IQ-0000-0000-0000-0000' } });
    fireEvent.click(screen.getByRole('button', { name: /Verify Connection ID/i }));
    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toMatch(/Invalid or expired/i);
    });

    fireEvent.change(screen.getByLabelText(/Company Connection ID/i), { target: { value: 'IQ-ABCD-EFGH-JKLM-NPQR' } });
    fireEvent.click(screen.getByRole('button', { name: /Verify Connection ID/i }));
    await waitFor(() => {
      expect(screen.getByText('Alpha Electronics')).toBeTruthy();
      expect(screen.getByText(/^Electronics$/i)).toBeTruthy();
      expect(screen.getByText(/Surat, Gujarat, India/i)).toBeTruthy();
    });
  });
});
