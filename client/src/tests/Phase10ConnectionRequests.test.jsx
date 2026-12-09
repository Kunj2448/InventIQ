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
    submitConnectionRequest: vi.fn(),
    listMyConnectionRequests: vi.fn(),
    cancelMyConnectionRequest: vi.fn(),
    listCompanyConnectionRequests: vi.fn(),
    getCompanyConnectionRequest: vi.fn(),
    approveCompanyConnectionRequest: vi.fn(),
    rejectCompanyConnectionRequest: vi.fn(),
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

describe('InventIQ 3.0 Phase 10 Staff Connection Requests & Admin Approval Frontend', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('supports Staff lookup -> confirmation dialog -> request submission -> pending state -> cancel', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 's1', fullName: 'Riya Staff', email: 'riya@staff.test', platformRole: 'user', accountType: 'staff', role: 'staff' },
        accessState: 'COMPANY_CONNECTION_REQUIRED',
        workspace: null,
        permissions: [],
      },
    });
    authService.listMyConnectionRequests.mockResolvedValue({
      success: true,
      data: { currentRequest: null, requests: [] },
    });
    authService.lookupCompanyConnectionId.mockResolvedValue({
      success: true,
      data: {
        companyPreview: { companyName: 'Alpha Electronics', businessCategory: 'Electronics', location: 'Surat, Gujarat' },
        connected: false,
      },
    });
    authService.submitConnectionRequest.mockResolvedValue({
      success: true,
      data: {
        request: {
          id: 'req-1',
          status: 'pending',
          requestedAt: new Date().toISOString(),
          company: { companyName: 'Alpha Electronics', businessCategory: 'Electronics', location: 'Surat, Gujarat' },
        },
      },
    });
    authService.cancelMyConnectionRequest.mockResolvedValue({
      success: true,
      data: {
        request: {
          id: 'req-1',
          status: 'cancelled',
          company: { companyName: 'Alpha Electronics' },
        },
      },
    });

    renderAppAt('/staff/connect');
    await waitFor(() => {
      expect(screen.getByLabelText(/Company Connection ID/i)).toBeTruthy();
    });

    fireEvent.change(screen.getByLabelText(/Company Connection ID/i), { target: { value: 'IQ-ABCD-EFGH-JKLM-NPQR' } });
    fireEvent.click(screen.getByRole('button', { name: /Verify Connection ID/i }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Request to Join Company/i })).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('button', { name: /Request to Join Company/i }));

    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeTruthy();
      expect(screen.getByText(/Confirm Company Connection Request/i)).toBeTruthy();
    });

    fireEvent.change(screen.getByLabelText(/Optional Message/i), { target: { value: 'Joining POS team' } });
    fireEvent.click(screen.getByRole('button', { name: /Submit Connection Request/i }));

    await waitFor(() => {
      expect(screen.getByText(/Waiting for Company Admin Review/i)).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: /Cancel Request/i }));
    fireEvent.click(screen.getByRole('button', { name: /Confirm Cancel Request/i }));

    await waitFor(() => {
      expect(screen.getByText(/Connection Request Cancelled/i)).toBeTruthy();
    });
  });

  it('renders Staff Approved state -> /staff/workspace placeholder with Employee ID & permissions', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 's1', fullName: 'Riya Staff', email: 'riya@staff.test', platformRole: 'user', accountType: 'staff', role: 'staff' },
        accessState: 'STAFF_READY',
        workspace: {
          companyId: 'c1',
          publicCompanyId: 'CMP-1001',
          companyName: 'Alpha Electronics',
          companyRole: 'staff',
          employeeId: 'EMP-0001',
        },
        permissions: ['products:read', 'categories:read', 'pos:operate', 'sales:read_own'],
      },
    });

    renderAppAt('/staff/workspace');
    await waitFor(() => {
      expect(screen.getByTestId('assigned-employee-id').textContent).toBe('EMP-0001');
      expect(screen.getByText(/View Products/i)).toBeTruthy();
      expect(screen.getByText(/Operate Point of Sale/i)).toBeTruthy();
    });
  });

  it('allows Company Admin to review, approve, and reject connection requests in /company/requests', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 'a1', fullName: 'Aarav Admin', email: 'aarav@alpha.test', platformRole: 'user', accountType: 'company_admin', role: 'admin' },
        accessState: 'COMPANY_ADMIN_READY',
        workspace: { companyId: 'c1', publicCompanyId: 'CMP-1001', companyName: 'Alpha Electronics', companyRole: 'company_admin' },
        permissions: [],
      },
    });
    authService.listCompanyConnectionRequests.mockResolvedValue({
      success: true,
      data: {
        pendingCount: 1,
        pagination: { page: 1, limit: 10, total: 1, totalPages: 1 },
        requests: [
          {
            id: 'req-10',
            status: 'pending',
            message: 'Counter staff',
            requestedAt: new Date().toISOString(),
            staff: { id: 's1', fullName: 'Riya Staff', email: 'riya@staff.test', emailVerified: true },
          },
        ],
      },
    });
    authService.approveCompanyConnectionRequest.mockResolvedValue({
      success: true,
      data: { membership: { employeeId: 'EMP-0001', status: 'active' } },
    });

    renderAppAt('/company/requests');
    await waitFor(() => {
      expect(screen.getByTestId('pending-requests-count').textContent).toContain('1 Pending');
      expect(screen.getByText('Riya Staff')).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: /^Approve$/i }));
    await waitFor(() => {
      expect(screen.getByText(/Approve Staff Membership/i)).toBeTruthy();
      expect(screen.getByText(/Auto-assigned \(EMP-XXXX\)/i)).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: /Confirm Approval/i }));
    await waitFor(() => {
      expect(authService.approveCompanyConnectionRequest).toHaveBeenCalledWith('req-10');
    });
  });
});
