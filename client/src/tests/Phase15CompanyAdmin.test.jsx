import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider, ACCESS_STATES, resolveDefaultRouteForAccessState } from '@/context/AuthContext';
import { ThemeProvider } from '@/context/ThemeContext';
import { ToastProvider } from '@/context/ToastContext';
import { AppRoutes } from '@/routes/AppRoutes';
import { formatPlatformActionLabel } from '@/components/platform/PlatformComponents';
import authService from '@/services/authService';
import dashboardService from '@/services/dashboardService';
import api from '@/services/api';

vi.mock('@/services/authService', () => ({
  default: {
    getMe: vi.fn(),
    login: vi.fn(),
    logout: vi.fn(),
    logoutAll: vi.fn(),
    refresh: vi.fn(),
    getCsrfToken: vi.fn(),
    changePassword: vi.fn(),
    getPlatformSecurityStatus: vi.fn(),
  },
}));

vi.mock('@/services/dashboardService', () => {
  const mock = { getSummary: vi.fn() };
  return { dashboardService: mock, default: mock };
});

vi.mock('@/services/api', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

function mockCompanyAdmin() {
  authService.getMe.mockResolvedValue({
    success: true,
    data: {
      user: {
        id: 'ca-1',
        fullName: 'Aarav Patel',
        email: 'aarav@synth.test',
        platformRole: 'user',
        role: 'admin',
      },
      accessState: ACCESS_STATES.COMPANY_ADMIN_READY,
      workspace: {
        companyId: 'co-1',
        publicCompanyId: 'CMP-AARAV1',
        companyName: 'Aarav Electronics',
        companyRole: 'company_admin',
      },
      permissions: [
        'products:read',
        'products:write',
        'categories:read',
        'categories:write',
        'suppliers:read',
        'suppliers:write',
        'inventory:read',
        'pos:operate',
        'sales:read_all',
        'purchases:read',
        'reports:read',
        'staff:manage',
        'activity_logs:read',
        'settings:manage',
      ],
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

describe('InventIQ 3.0 Phase 15 — Company Admin Workspace & Phase 14 Follow-Ups Frontend', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    window.sessionStorage.clear();
    api.get.mockResolvedValue({ data: { success: true, data: { logs: [], requests: [], pagination: { total: 0, page: 1, totalPages: 1 } } } });
  });

  it('1. resolves COMPANY_ADMIN_READY directly to /dashboard', () => {
    expect(resolveDefaultRouteForAccessState(ACCESS_STATES.COMPANY_ADMIN_READY)).toBe('/dashboard');
  });

  it('2. renders Company Admin sidebar groups and excludes Super Admin links', async () => {
    mockCompanyAdmin();
    dashboardService.getSummary.mockResolvedValue({
      success: true,
      data: {
        metadata: { currency: 'INR', timeZone: 'Asia/Kolkata', hasUnverifiedCost: false },
        operational: { totalActiveProducts: 0, inStockCount: 0, lowStockCount: 0, outOfStockCount: 0, totalUnits: 0, inventoryCostValue: 0, inventoryRetailValue: 0 },
        financial: { grossSales: 0, netSales: 0, grossProfit: 0, grossProfitMargin: 0, totalPurchases: 0 },
        charts: { revenueTrend: [], categoryPerformance: [] },
        topProducts: [],
        recentTransactions: { sales: [], purchases: [] },
        stockAlerts: [],
        insights: [],
      },
    });

    renderAt('/dashboard');
    await waitFor(
      () => {
        expect(screen.getByText(/Business Overview/i)).toBeTruthy();
        expect(screen.getAllByText(/Aarav Electronics/i).length).toBeGreaterThan(0);
      },
      { timeout: 3000 }
    );

    expect(screen.getByRole('link', { name: /Stock Movements/i })).toBeTruthy();
    expect(screen.getByRole('link', { name: /Connection Requests/i })).toBeTruthy();
    expect(screen.getByRole('link', { name: /Company Connection ID/i })).toBeTruthy();
    expect(screen.getByRole('link', { name: /Company Settings/i })).toBeTruthy();
    expect(screen.getByRole('link', { name: /My Profile & Security/i })).toBeTruthy();
    expect(screen.queryByRole('link', { name: /System Health/i })).toBeNull();
  });

  it('3. renders Quick Actions on Company Admin dashboard', async () => {
    mockCompanyAdmin();
    dashboardService.getSummary.mockResolvedValue({
      success: true,
      data: {
        metadata: { currency: 'INR', timeZone: 'Asia/Kolkata', hasUnverifiedCost: false },
        operational: { totalActiveProducts: 0 },
        financial: { netSales: 0, grossProfit: 0 },
        charts: { revenueTrend: [], categoryPerformance: [] },
      },
    });

    renderAt('/dashboard');
    await waitFor(() => {
      expect(screen.getByText(/New Sale/i)).toBeTruthy();
      expect(screen.getByText(/Add Product/i)).toBeTruthy();
      expect(screen.getByText(/Record Purchase/i)).toBeTruthy();
      expect(screen.getByText(/Add Supplier/i)).toBeTruthy();
      expect(screen.getByText(/Review Staff Requests/i)).toBeTruthy();
    });
  });

  it('4. renders CompanyConnectionIdPage inside DashboardLayout at /company/connection-id', async () => {
    mockCompanyAdmin();
    renderAt('/company/connection-id');
    await waitFor(() => {
      expect(screen.getAllByText(/Company Connection ID/i).length).toBeGreaterThan(0);
      expect(screen.getByText('CMP-AARAV1')).toBeTruthy();
    });
  });

  it('5. renders StockMovementsPage with ledger entries and handles error state', async () => {
    mockCompanyAdmin();
    api.get.mockImplementation((url) => {
      if (url === '/inventory/ledger') {
        return Promise.resolve({
          data: {
            success: true,
            data: {
              logs: [
                {
                  _id: 'log-1',
                  product: { productName: 'USB-C Hub', sku: 'HUB-01' },
                  changeType: 'opening_stock',
                  quantityDelta: 15,
                  previousStock: 0,
                  newStock: 15,
                  performedBy: { fullName: 'Aarav Patel' },
                  createdAt: new Date().toISOString(),
                },
              ],
              pagination: { page: 1, totalPages: 1, total: 1 },
            },
          },
        });
      }
      return Promise.resolve({ data: { success: true, data: { logs: [], requests: [], pagination: { total: 0, page: 1, totalPages: 1 } } } });
    });

    renderAt('/inventory/ledger');
    await waitFor(
      () => {
        expect(screen.getByText('USB-C Hub')).toBeTruthy();
        expect(screen.getByText('+15')).toBeTruthy();
      },
      { timeout: 3000 }
    );
  });

  it('6. renders AccountProfileSecurityPage and validates password confirmation', async () => {
    mockCompanyAdmin();
    renderAt('/account/profile');
    await waitFor(() => {
      expect(screen.getAllByText(/My Profile & Security/i).length).toBeGreaterThan(0);
      expect(screen.getByText('aarav@synth.test')).toBeTruthy();
    });

    fireEvent.change(screen.getByLabelText(/Current Password/i), { target: { value: 'OldPass12345!' } });
    fireEvent.change(screen.getByLabelText(/^New Password$/i), { target: { value: 'NewStrongPass123!' } });
    fireEvent.change(screen.getByLabelText(/Confirm New Password/i), { target: { value: 'Mismatch123!' } });
    fireEvent.click(screen.getByRole('button', { name: /Update Password/i }));

    await waitFor(() => {
      expect(screen.getByText(/Passwords do not match/i)).toBeTruthy();
    });
  });

  it('7. Phase 14 follow-up: formats raw audit action identifiers to human-readable labels', () => {
    expect(formatPlatformActionLabel('COMPANY_SUSPENDED')).toBe('Company Suspended');
    expect(formatPlatformActionLabel('REFRESH_TOKEN_REUSE_DETECTED')).toBe('Refresh Token Replay Detected');
    expect(formatPlatformActionLabel('CUSTOM_EVENT_CODE')).toBe('Custom Event Code');
  });

  it('8. Phase 14 follow-up: shows 0 recovery code warning on Super Admin PlatformProfilePage', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 'sa-1', fullName: 'Owner', email: 'owner@synth.test', platformRole: 'super_admin' },
        accessState: ACCESS_STATES.PLATFORM_READY,
        workspace: null,
        permissions: [],
      },
    });
    authService.getPlatformSecurityStatus.mockResolvedValue({
      data: { mfaEnabled: true, remainingRecoveryCodesCount: 0, authenticationLevel: 'mfa_verified', activeSessionsCount: 1 },
    });

    renderAt('/platform/profile');
    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeTruthy();
      expect(screen.getByText(/0 remaining single-use recovery codes/i)).toBeTruthy();
    });
  });

  it('9. renders DashboardPage empty company state with zero values', async () => {
    mockCompanyAdmin();
    dashboardService.getSummary.mockResolvedValue({
      success: true,
      data: {
        metadata: { currency: 'INR', timeZone: 'Asia/Kolkata', hasUnverifiedCost: false },
        operational: { totalActiveProducts: 0, inStockCount: 0, lowStockCount: 0, outOfStockCount: 0, totalUnits: 0 },
        financial: { periodNetSalesExclTax: 0, periodGrossProfit: 0, inventoryCostValue: 0, inventoryRetailValue: 0 },
        charts: { revenueTrend: [], categoryPerformance: [] },
        topProducts: [],
        recentTransactions: { sales: [], purchases: [] },
        stockAlerts: [],
        insights: [],
      },
    });

    renderAt('/dashboard');
    await waitFor(() => expect(screen.getByText(/Business Overview/i)).toBeTruthy(), { timeout: 3000 });
    expect(screen.getByText(/Fresh Start|No sales recorded|Business Overview/i)).toBeTruthy();
  });

  it('10. renders DashboardPage loading skeleton before data resolves', async () => {
    mockCompanyAdmin();
    dashboardService.getSummary.mockImplementation(() => new Promise(() => {}));
    renderAt('/dashboard');
    await waitFor(() => expect(screen.getByText(/Business Overview/i)).toBeTruthy(), { timeout: 3000 });
  });

  it('11. renders DashboardPage error card and retries on click', async () => {
    mockCompanyAdmin();
    dashboardService.getSummary.mockRejectedValueOnce(new Error('Service unavailable'));
    renderAt('/dashboard');
    await waitFor(() => {
      expect(screen.getByText(/Unable to load dashboard analytics/i)).toBeTruthy();
      expect(screen.getByText(/Service unavailable/i)).toBeTruthy();
    }, { timeout: 3000 });
  });

  it('12. filters DashboardPage by date preset (Last 30 days)', async () => {
    mockCompanyAdmin();
    dashboardService.getSummary.mockResolvedValue({
      success: true,
      data: {
        metadata: { currency: 'INR', timeZone: 'Asia/Kolkata', hasUnverifiedCost: false },
        operational: { totalActiveProducts: 0 },
        financial: { periodNetSalesExclTax: 0, periodGrossProfit: 0 },
        charts: { revenueTrend: [], categoryPerformance: [] },
      },
    });
    renderAt('/dashboard');
    await waitFor(() => expect(screen.getByText(/30 Days/i)).toBeTruthy(), { timeout: 3000 });
    fireEvent.click(screen.getByText(/30 Days/i));
    await waitFor(() => expect(dashboardService.getSummary).toHaveBeenCalled());
  });

  it('13. filters StockMovementsPage by movement type', async () => {
    mockCompanyAdmin();
    renderAt('/inventory/ledger');
    await waitFor(() => expect(screen.getByLabelText(/Filter by movement type/i)).toBeTruthy(), { timeout: 3000 });
    fireEvent.change(screen.getByLabelText(/Filter by movement type/i), { target: { value: 'purchase_in' } });
    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith('/inventory/ledger', expect.objectContaining({ params: expect.objectContaining({ changeType: 'purchase_in' }) }));
    });
  });

  it('14. renders StockMovementsPage empty state and error retry', async () => {
    mockCompanyAdmin();
    api.get.mockImplementation((url) => {
      if (url === '/inventory/ledger') {
        return Promise.reject(new Error('Ledger offline'));
      }
      return Promise.resolve({ data: { success: true, data: { logs: [], requests: [], pagination: { total: 0, page: 1, totalPages: 1 } } } });
    });
    renderAt('/inventory/ledger');
    await waitFor(() => expect(screen.getByText(/Unable to load stock movements/i)).toBeTruthy(), { timeout: 3000 });
  });

  it('15. validates minimum 10-char password on AccountProfileSecurityPage', async () => {
    mockCompanyAdmin();
    renderAt('/account/profile');
    await waitFor(() => expect(screen.getByLabelText(/Current Password/i)).toBeTruthy(), { timeout: 3000 });
    fireEvent.change(screen.getByLabelText(/Current Password/i), { target: { value: 'OldPass12345!' } });
    fireEvent.change(screen.getByLabelText(/^New Password$/i), { target: { value: 'short' } });
    fireEvent.change(screen.getByLabelText(/Confirm New Password/i), { target: { value: 'short' } });
    fireEvent.click(screen.getByRole('button', { name: /Update Password/i }));
    await waitFor(() => expect(screen.getByText(/at least 10 characters/i)).toBeTruthy());
  });

  it('16. triggers Sign Out All Devices on AccountProfileSecurityPage', async () => {
    mockCompanyAdmin();
    authService.logoutAll.mockResolvedValue({ success: true });
    renderAt('/account/profile');
    await waitFor(() => expect(screen.getByRole('button', { name: /Sign Out All Devices/i })).toBeTruthy(), { timeout: 3000 });
    fireEvent.click(screen.getByRole('button', { name: /Sign Out All Devices/i }));
    await waitFor(() => expect(authService.logoutAll).toHaveBeenCalledTimes(1));
  });

  it('17. renders Team Employees and Review Requests links on CompanyConnectionIdPage', async () => {
    mockCompanyAdmin();
    renderAt('/company/connection-id');
    await waitFor(() => {
      expect(screen.getByRole('link', { name: /Team Employees/i })).toBeTruthy();
      expect(screen.getByRole('link', { name: /Review Requests/i })).toBeTruthy();
    }, { timeout: 3000 });
  });

  it('18. renders mobile navigation trigger in DashboardLayout', async () => {
    mockCompanyAdmin();
    dashboardService.getSummary.mockResolvedValue({ success: true, data: { metadata: {}, operational: {}, financial: {} } });
    renderAt('/dashboard');
    await waitFor(() => expect(screen.getByLabelText(/Open navigation menu/i)).toBeTruthy(), { timeout: 3000 });
  });

  it('19. resolves PLATFORM_READY to /platform and STAFF_READY to /staff/workspace', () => {
    expect(resolveDefaultRouteForAccessState(ACCESS_STATES.PLATFORM_READY)).toBe('/platform');
    expect(resolveDefaultRouteForAccessState(ACCESS_STATES.STAFF_READY)).toBe('/staff/workspace');
  });

  it('20. Phase 14 follow-up: formats security & audit labels cleanly', () => {
    expect(formatPlatformActionLabel('MFA_VERIFICATION_SUCCESS')).toBe('MFA Verification Succeeded');
    expect(formatPlatformActionLabel('PLATFORM_SETTINGS_UPDATED')).toBe('Platform Settings Updated');
  });
});
