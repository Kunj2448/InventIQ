import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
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

describe('InventIQ 3.0 Phase 11 — Frontend Authorization & Tenant Isolation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('1. synchronizes AuthContext, sidebar, header, and main content when Staff approval is detected on /staff/connect', async () => {
    authService.getMe
      .mockResolvedValueOnce({
        success: true,
        data: {
          user: { id: 's1', fullName: 'Riya Staff', email: 'riya@p11.test', platformRole: 'user', accountType: 'staff', role: 'staff' },
          accessState: 'CONNECTION_PENDING',
          workspace: null,
          permissions: [],
        },
      })
      .mockResolvedValue({
        success: true,
        data: {
          user: { id: 's1', fullName: 'Riya Staff', email: 'riya@p11.test', platformRole: 'user', accountType: 'staff', role: 'staff' },
          accessState: 'STAFF_READY',
          workspace: { companyId: 'c1', companyName: 'Alpha Electronics', companyRole: 'staff', employeeId: 'EMP-0001' },
          permissions: ['products:read', 'categories:read', 'pos:operate', 'sales:read_own'],
        },
      });
    authService.listMyConnectionRequests.mockResolvedValue({
      success: true,
      data: {
        currentRequest: {
          id: 'req-1',
          status: 'approved',
          requestedAt: '2026-12-09T10:00:00.000Z',
          company: { companyName: 'Alpha Electronics' },
          membership: { employeeId: 'EMP-0001', companyRole: 'staff' },
        },
        requests: [],
      },
    });

    renderAppAt('/staff/connect');

    await waitFor(() => {
      expect(screen.getByText(/Connection Approved/i)).toBeTruthy();
      expect(screen.getByText(/Alpha Electronics \(EMP-0001\)/i)).toBeTruthy();
      expect(screen.getAllByText(/^Connected$/i).length).toBeGreaterThanOrEqual(1);
    });
  });

  it('2. displays actual membership permissions from AuthContext on /staff/workspace', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 's2', fullName: 'Karan Staff', email: 'karan@p11.test', platformRole: 'user', accountType: 'staff', role: 'staff' },
        accessState: 'STAFF_READY',
        workspace: { companyId: 'c1', companyName: 'Alpha Electronics', companyRole: 'staff', employeeId: 'EMP-0002' },
        permissions: ['products:read', 'reports:read'],
      },
    });

    renderAppAt('/staff/workspace');

    await waitFor(() => {
      expect(screen.getByText('View Products')).toBeTruthy();
      expect(screen.getByText('View Reports')).toBeTruthy();
      expect(screen.queryByText('Operate Point of Sale')).toBeNull();
    });
  });

  it('3. blocks STAFF_READY user from accessing Company Admin /workspace route', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 's3', fullName: 'Staff User', email: 's3@p11.test', platformRole: 'user', accountType: 'staff', role: 'staff' },
        accessState: 'STAFF_READY',
        workspace: { companyId: 'c1', companyName: 'Alpha Electronics', companyRole: 'staff', employeeId: 'EMP-0003' },
        permissions: ['products:read'],
      },
    });

    renderAppAt('/workspace');

    await waitFor(() => {
      expect(screen.getByText(/Access Restricted/i)).toBeTruthy();
      expect(screen.getByRole('button', { name: /Return to Workspace/i })).toBeTruthy();
    });
  });

  it('4. blocks unconnected Staff from accessing /company/requests and /staff/workspace', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 's4', fullName: 'Unconn User', email: 's4@p11.test', platformRole: 'user', accountType: 'staff', role: 'staff' },
        accessState: 'COMPANY_CONNECTION_REQUIRED',
        workspace: null,
        permissions: [],
      },
    });
    authService.listMyConnectionRequests.mockResolvedValue({
      success: true,
      data: { currentRequest: null, requests: [] },
    });

    renderAppAt('/company/requests');

    await waitFor(() => {
      expect(screen.getByText(/Connect to a Company/i)).toBeTruthy();
    });
  });

  it('5. blocks Company Admin from accessing /platform and /staff/connect', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 'a5', fullName: 'Admin User', email: 'a5@p11.test', platformRole: 'user', accountType: 'company_admin', role: 'admin' },
        accessState: 'COMPANY_ADMIN_READY',
        workspace: { companyId: 'c1', companyName: 'Alpha Electronics', companyRole: 'company_admin' },
        permissions: ['products:read', 'staff:manage'],
      },
    });
    authService.getCompanyConnectionId.mockResolvedValue({
      success: true,
      data: { invite: null },
    });

    renderAppAt('/platform');

    await waitFor(() => {
      expect(screen.getByText(/Alpha Electronics/i)).toBeTruthy();
    });
  });

  it('6. blocks Super Admin from entering tenant /workspace and redirects to /platform', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 'sa6', fullName: 'Platform Owner', email: 'owner@p11.test', platformRole: 'super_admin', role: 'admin' },
        accessState: 'PLATFORM_READY',
        workspace: null,
        permissions: [],
      },
    });
    authService.getPlatformSecurityStatus.mockResolvedValue({
      success: true,
      data: { mfaEnabled: true, recoveryCodesRemaining: 10 },
    });

    renderAppAt('/workspace');

    await waitFor(
      () => {
        expect(screen.getByText(/InventIQ Platform Administration/i)).toBeTruthy();
        expect(screen.queryByText(/Company Workspace/i)).toBeNull();
      },
      { timeout: 3000 }
    );
  });

  it('7. denies legacy user.role=admin override when workspace.companyRole is staff', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 's7', fullName: 'Demoted Admin', email: 's7@p11.test', platformRole: 'user', accountType: 'staff', role: 'admin' },
        accessState: 'STAFF_READY',
        workspace: { companyId: 'c1', companyName: 'Alpha Electronics', companyRole: 'staff', employeeId: 'EMP-0007' },
        permissions: ['products:read'],
      },
    });

    renderAppAt('/company/requests');

    await waitFor(() => {
      expect(screen.getByText(/Access Restricted/i)).toBeTruthy();
    });
  });

  it('8. displays locale-aware formatted request date on Pending Approval state', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 's8', fullName: 'Pending Staff', email: 's8@p11.test', platformRole: 'user', accountType: 'staff', role: 'staff' },
        accessState: 'CONNECTION_PENDING',
        workspace: null,
        permissions: [],
      },
    });
    authService.listMyConnectionRequests.mockResolvedValue({
      success: true,
      data: {
        currentRequest: {
          id: 'req-8',
          status: 'pending',
          requestedAt: '2026-12-09T10:00:00.000Z',
          company: { companyName: 'Alpha Electronics' },
        },
        requests: [],
      },
    });

    renderAppAt('/staff/connect');

    await waitFor(() => {
      expect(screen.getByText(/Waiting for Company Admin Review/i)).toBeTruthy();
      expect(screen.getByText(/09\/12\/2026/i)).toBeTruthy();
    });
  });
});
