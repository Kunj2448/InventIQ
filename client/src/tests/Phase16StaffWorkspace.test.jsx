import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ThemeProvider } from '@/context/ThemeContext';
import { AuthProvider } from '@/context/AuthContext';
import { AppRoutes } from '@/routes/AppRoutes';
import authService from '@/services/authService';
import { PaymentOverview } from '@/components/dashboard/PaymentOverview';
import { ActivityFeedCard } from '@/components/dashboard/ActivityFeedCard';
import api from '@/services/api';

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

vi.mock('@/services/api', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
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

describe('InventIQ 3.0 Phase 16 — Connected & Unconnected Staff Workspace Frontend', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.get.mockResolvedValue({ data: { success: true, data: {} } });
  });

  it('1. renders unconnected StaffOverviewPage with name, verification badge, and 3-step connection guide', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 's1', fullName: 'Aarav Staff', email: 'aarav@staff.test', platformRole: 'user', accountType: 'staff', role: 'staff' },
        accessState: 'COMPANY_CONNECTION_REQUIRED',
        workspace: null,
        permissions: [],
      },
    });
    authService.listMyConnectionRequests.mockResolvedValue({
      success: true,
      data: { currentRequest: null, history: [] },
    });

    renderAppAt('/staff/overview');

    await waitFor(
      () => {
        expect(screen.getByText(/Welcome, Aarav Staff/i)).toBeTruthy();
        expect(screen.getByText(/Obtain a Company Connection ID/i)).toBeTruthy();
        expect(screen.getAllByText(/Connect to Company/i).length).toBeGreaterThan(0);
      },
      { timeout: 8000 }
    );
  });

  it('2. renders StaffRequestsPage with pending request and supports cancellation', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 's2', fullName: 'Meera Staff', email: 'meera@staff.test', platformRole: 'user', accountType: 'staff', role: 'staff' },
        accessState: 'CONNECTION_PENDING',
        workspace: null,
        permissions: [],
      },
    });
    authService.listMyConnectionRequests
      .mockResolvedValueOnce({
        success: true,
        data: {
          currentRequest: {
            id: 'req-1',
            status: 'pending',
            companyName: 'Zenith Retail',
            createdAt: '2026-12-10T10:00:00Z',
          },
          history: [],
        },
      })
      .mockResolvedValue({
        success: true,
        data: {
          currentRequest: null,
          history: [
            {
              id: 'req-1',
              status: 'cancelled',
              companyName: 'Zenith Retail',
              createdAt: '2026-12-10T10:00:00Z',
            },
          ],
        },
      });
    authService.cancelMyConnectionRequest.mockResolvedValue({ success: true });

    renderAppAt('/staff/requests');

    await waitFor(
      () => {
        expect(screen.getByText(/Zenith Retail/i)).toBeTruthy();
        expect(screen.getByRole('button', { name: /Cancel Request/i })).toBeTruthy();
      },
      { timeout: 8000 }
    );

    fireEvent.click(screen.getByRole('button', { name: /Cancel Request/i }));
    await waitFor(() => expect(screen.getByRole('button', { name: /Confirm Cancel/i })).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /Confirm Cancel/i }));
    await waitFor(
      () => {
        expect(authService.cancelMyConnectionRequest).toHaveBeenCalledWith('req-1');
      },
      { timeout: 8000 }
    );
  });

  it('3. renders StaffHelpPage with onboarding and workspace guidance', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 's3', fullName: 'Kiran Staff', email: 'kiran@staff.test', platformRole: 'user', accountType: 'staff', role: 'staff' },
        accessState: 'COMPANY_CONNECTION_REQUIRED',
        workspace: null,
        permissions: [],
      },
    });

    renderAppAt('/staff/help');

    await waitFor(
      () => {
        expect(screen.getByRole('heading', { name: /Help & Support/i })).toBeTruthy();
      },
      { timeout: 8000 }
    );
  });

  it('4. renders connected STAFF_READY DashboardPage with Staff Quick Actions and hides Admin financial profit', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 's4', fullName: 'Riya Connected', email: 'riya@staff.test', platformRole: 'user', accountType: 'staff', role: 'staff' },
        accessState: 'STAFF_READY',
        workspace: { id: 'c1', companyName: 'Aarav Electronics', publicId: 'CMP-1001', status: 'active', employeeId: 'EMP-0002', companyRole: 'staff' },
        company: { id: 'c1', companyName: 'Aarav Electronics', publicId: 'CMP-1001', status: 'active' },
        membership: { id: 'm1', companyRole: 'staff', employeeId: 'EMP-0002', status: 'active', designation: 'Cashier' },
        permissions: ['products:read', 'pos:operate', 'sales:read_own'],
      },
    });
    api.get.mockImplementation((url) => {
      if (url.includes('/dashboard/summary')) {
        return Promise.resolve({
          data: {
            success: true,
            data: {
              kpis: { totalProducts: 12, lowStockCount: 2, outOfStockCount: 0, periodSalesCount: 4, periodRevenue: 40000 },
              financials: { totalSalesRevenue: 40000 },
              charts: { salesTrend: [], topProductsByRevenue: [], topProductsByQuantity: [] },
              recentActivity: [],
            },
          },
        });
      }
      if (url.includes('/notifications')) {
        return Promise.resolve({ data: { success: true, data: { notifications: [], unreadCount: 0 } } });
      }
      return Promise.resolve({ data: { success: true, data: {} } });
    });

    renderAppAt('/dashboard');

    await waitFor(
      () => {
        expect(screen.getByText(/EMP-0002/i)).toBeTruthy();
        expect(screen.getAllByText(/Open POS/i).length).toBeGreaterThan(0);
        expect(screen.getByText(/Browse Products/i)).toBeTruthy();
        expect(screen.getAllByText(/My Company/i).length).toBeGreaterThan(0);
      },
      { timeout: 8000 }
    );
    // Admin-only gross profit must not be rendered for Staff without reports:read
    expect(screen.queryByText(/Gross Profit/i)).toBeNull();
  }, 10000);

  it('5. renders permission-filtered sidebar and My Company read-only details for connected Staff', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 's5', fullName: 'Nikhil Staff', email: 'nikhil@staff.test', platformRole: 'user', accountType: 'staff', role: 'staff' },
        accessState: 'STAFF_READY',
        workspace: { id: 'c1', companyName: 'Aarav Electronics', publicId: 'CMP-1001', status: 'active', employeeId: 'EMP-0005', companyRole: 'staff', businessCategory: 'Electronics' },
        company: { id: 'c1', companyName: 'Aarav Electronics', publicId: 'CMP-1001', status: 'active', businessCategory: 'Electronics' },
        membership: { id: 'm2', companyRole: 'staff', employeeId: 'EMP-0005', status: 'active', designation: 'Inventory Clerk' },
        permissions: ['products:read'],
      },
    });
    api.get.mockResolvedValue({ data: { success: true, data: { notifications: [], unreadCount: 0 } } });

    renderAppAt('/staff/company');

    await waitFor(
      () => {
        expect(screen.getAllByText(/Aarav Electronics/i).length).toBeGreaterThan(0);
        expect(screen.getByText(/Assigned & Effective Permissions/i)).toBeTruthy();
        expect(screen.getByText(/Membership Status/i)).toBeTruthy();
      },
      { timeout: 6000 }
    );
    expect(screen.queryByText(/Team Management/i)).toBeNull();
  }, 10000);

  it('6. redirects MEMBERSHIP_SUSPENDED Staff away from /dashboard to restricted state', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 's6', fullName: 'Suspended Staff', email: 'susp@staff.test', platformRole: 'user', accountType: 'staff', role: 'staff' },
        accessState: 'MEMBERSHIP_SUSPENDED',
        workspace: { id: 'c1', companyName: 'Aarav Electronics', status: 'active' },
        membership: { id: 'm6', companyRole: 'staff', status: 'suspended', suspensionReason: 'Policy review' },
        permissions: [],
      },
    });

    renderAppAt('/dashboard');

    await waitFor(
      () => {
        expect(screen.getAllByText(/Membership Suspended/i).length).toBeGreaterThan(0);
      },
      { timeout: 8000 }
    );
  });

  it('7. verifies Phase 15.1 PaymentOverview @container grid and ActivityFeedCard currency formatting', () => {
    const { container } = render(
      <>
        <PaymentOverview
          paymentStats={{ totalPayable: 100000, totalCollected: 80000, totalOutstanding: 20000, collectionRate: 80 }}
        />
        <ActivityFeedCard
          activities={[
            {
              _id: 'act-1',
              action: 'sale.created',
              description: 'Completed sale INV-101 for 108899',
              createdAt: '2026-12-10T10:00:00Z',
            },
          ]}
        />
      </>
    );

    expect(container.querySelector('.\\@container')).toBeTruthy();
    expect(screen.getByText(/₹1,08,899\.00/)).toBeTruthy();
  });
});
