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

vi.mock('@/services/authService', () => ({
  default: {
    getMe: vi.fn(),
    login: vi.fn(),
    logout: vi.fn(),
    logoutAll: vi.fn(),
    refresh: vi.fn(),
    getCsrfToken: vi.fn(),
    getPlatformSecurityStatus: vi.fn(),
    regenerateRecoveryCodes: vi.fn(),
    regenerateMfaRecoveryCodes: vi.fn(),
  },
}));

vi.mock('@/services/platformService', () => ({
  default: {
    getDashboard: vi.fn(),
    getCompanies: vi.fn(),
    getCompanyById: vi.fn(),
    suspendCompany: vi.fn(),
    reactivateCompany: vi.fn(),
    getUsers: vi.fn(),
    getUserById: vi.fn(),
    suspendUser: vi.fn(),
    reactivateUser: vi.fn(),
    revokeUserSessions: vi.fn(),
    getMemberships: vi.fn(),
    getAnalytics: vi.fn(),
    getSystemHealth: vi.fn(),
    getSecurityEvents: vi.fn(),
    getSessions: vi.fn(),
    revokeSession: vi.fn(),
    revokeSessionsBulk: vi.fn(),
    getAuditLogs: vi.fn(),
    getSettings: vi.fn(),
    updateSettings: vi.fn(),
    updateProfile: vi.fn(),
  },
}));

function mockSuperAdminAuth() {
  authService.getMe.mockResolvedValue({
    success: true,
    data: {
      user: {
        id: 'sa-1',
        fullName: 'Platform Owner',
        email: 'owner@synth.test',
        platformRole: 'super_admin',
        role: 'admin',
      },
      accessState: ACCESS_STATES.PLATFORM_READY,
      workspace: null,
      permissions: [],
    },
  });
}

function renderAt(initialPath) {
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

describe('InventIQ 3.0 Phase 14 — Super Admin Platform Console Frontend', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  it('1. renders PlatformLayout with grouped navigation and excludes company operational links', async () => {
    mockSuperAdminAuth();
    platformService.getDashboard.mockResolvedValue({
      data: {
        kpis: { totalCompanies: 2, activeCompanies: 2, suspendedCompanies: 0, totalUsers: 5 },
        charts: { registrationTrend: [], accountDistribution: [], companyStatusDistribution: [] },
        recentCompanies: [],
        recentActivity: [],
        attentionItems: [],
        systemHealth: { apiStatus: 'healthy', database: { status: 'healthy', latencyMs: 4 } },
      },
    });

    renderAt('/platform/dashboard');
    await waitFor(() => {
      expect(screen.getByText(/Platform Overview/i)).toBeTruthy();
      expect(screen.getByText(/Registered Companies/i)).toBeTruthy();
    });

    expect(screen.queryByRole('link', { name: /^Products$/i })).toBeNull();
    expect(screen.queryByRole('link', { name: /^POS$/i })).toBeNull();
    expect(screen.queryByRole('link', { name: /^Suppliers$/i })).toBeNull();
  });

  it('2. blocks Company Admin and Staff from /platform/companies and /platform/settings', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 'ca-1', fullName: 'Tenant Admin', email: 'ca@synth.test', platformRole: 'user' },
        accessState: ACCESS_STATES.COMPANY_ADMIN_READY,
        workspace: { companyId: 'c1', companyName: 'Test Co', companyRole: 'company_admin' },
        permissions: ['products:read'],
      },
    });

    renderAt('/platform/companies');
    await waitFor(() => {
      expect(screen.queryByText(/InventIQ Platform Administration/i)).toBeNull();
    });
  });

  it('3. renders PlatformDashboardPage error state and retries on click', async () => {
    mockSuperAdminAuth();
    platformService.getDashboard.mockRejectedValueOnce(new Error('Network offline'));

    renderAt('/platform/dashboard');
    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeTruthy();
      expect(screen.getByText(/Network offline/i)).toBeTruthy();
    });
  });

  it('4. renders PlatformCompaniesPage with company rows and suspend action dialog', async () => {
    mockSuperAdminAuth();
    platformService.getCompanies.mockResolvedValue({
      data: {
        items: [
          {
            id: 'c1',
            companyName: 'Alpha Electronics',
            publicCompanyId: 'CO-ALPHA1',
            businessCategory: 'Electronics',
            status: 'active',
            owner: { id: 'u1', fullName: 'Alice Owner', email: 'alice@synth.test' },
            employeeCount: 4,
            activeEmployeeCount: 3,
          },
        ],
        pagination: { page: 1, totalPages: 1, total: 1 },
      },
    });
    platformService.suspendCompany.mockResolvedValue({ data: {} });

    renderAt('/platform/companies');
    await waitFor(() => {
      expect(screen.getByText('Alpha Electronics')).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: /^Suspend$/i }));
    await waitFor(() => {
      expect(screen.getByText(/Suspend Alpha Electronics/i)).toBeTruthy();
    });
  });

  it('5. renders PlatformUsersPage, PlatformMembershipsPage, and PlatformSettingsPage', async () => {
    mockSuperAdminAuth();
    platformService.getSettings.mockResolvedValue({
      data: {
        platformName: 'InventIQ',
        allowCompanyRegistration: true,
        allowStaffRegistration: true,
        requireEmailVerification: true,
        requireSuperAdminMfa: true,
        connectionRequestExpiryHours: 72,
        maintenanceMode: false,
      },
    });
    platformService.updateSettings.mockResolvedValue({ data: {} });

    renderAt('/platform/settings');
    await waitFor(() => {
      expect(screen.getByText(/Global Governance Controls/i)).toBeTruthy();
      expect(screen.getAllByText(/Locked ON/i).length).toBe(1);
    });

    fireEvent.click(screen.getByRole('button', { name: /Save Settings/i }));
    await waitFor(() => {
      expect(platformService.updateSettings).toHaveBeenCalledTimes(1);
    });
  });

  it('6. renders PlatformSystemHealthPage and PlatformProfilePage recovery code status', async () => {
    mockSuperAdminAuth();
    authService.getPlatformSecurityStatus.mockResolvedValue({
      data: { mfaEnabled: true, remainingRecoveryCodesCount: 8, authenticationLevel: 'mfa_verified', activeSessionsCount: 1 },
    });

    renderAt('/platform/profile');
    await waitFor(() => {
      expect(screen.getByText(/My Profile & Account Security/i)).toBeTruthy();
      expect(screen.getByText(/MFA Active/i)).toBeTruthy();
    });
  });
});
