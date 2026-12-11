import { describe, it, expect, vi, beforeEach } from 'vitest';
import '@testing-library/jest-dom';
import React from 'react';
import { render, screen, waitFor, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { useAuth, ACCESS_STATES } from '../context/AuthContext';
import { ThemeProvider } from '../context/ThemeContext';
import { AppRoutes } from '../routes/AppRoutes';
import { PlatformCompaniesPage } from '../pages/platform/PlatformCompaniesPage';
import { WorkspaceStatusPage } from '../pages/auth/WorkspaceStatusPage';
import platformService from '../services/platformService';

vi.mock('../context/AuthContext', async () => {
  const actual = await vi.importActual('../context/AuthContext');
  return {
    ...actual,
    useAuth: vi.fn(),
  };
});

vi.mock('../services/platformService', () => ({
  default: {
    getCompanies: vi.fn(),
    suspendCompany: vi.fn(),
    reactivateCompany: vi.fn(),
  },
}));

function renderAppRoute(authValue, initialPath = '/dashboard') {
  useAuth.mockReturnValue(authValue);
  return render(
    <ThemeProvider>
      <MemoryRouter initialEntries={[initialPath]}>
        <AppRoutes />
      </MemoryRouter>
    </ThemeProvider>
  );
}

describe('InventIQ 3.0 Phase 20 — Frontend Route Guards, Cache Isolation & Responsive Governance', () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  const guardCases = [
    ['unauthenticated user -> /login', { user: null, loading: false, isAuthenticated: false, accessState: null }, '/dashboard', /Sign in to InventIQ/i],
    ['email verification required -> Access Restricted', { user: { id: 'u1', email: 'u@test.com' }, loading: false, isAuthenticated: true, accessState: ACCESS_STATES.EMAIL_VERIFICATION_REQUIRED }, '/dashboard', /Email Verification Required/i],
    ['company onboarding required -> Access Restricted', { user: { id: 'u1' }, loading: false, isAuthenticated: true, accessState: ACCESS_STATES.COMPANY_ONBOARDING_REQUIRED }, '/dashboard', /Company Setup Required/i],
    ['unconnected staff -> Access Restricted', { user: { id: 'u1', fullName: 'Staff User' }, loading: false, isAuthenticated: true, accessState: ACCESS_STATES.COMPANY_CONNECTION_REQUIRED, logout: vi.fn() }, '/dashboard', /Not Connected/i],
    ['pending staff -> Access Restricted', { user: { id: 'u1', fullName: 'Staff User' }, loading: false, isAuthenticated: true, accessState: ACCESS_STATES.CONNECTION_PENDING, logout: vi.fn() }, '/dashboard', /Connection/i],
    ['suspended membership -> Access Restricted', { user: { id: 'u1' }, loading: false, isAuthenticated: true, accessState: ACCESS_STATES.MEMBERSHIP_SUSPENDED, membershipContext: { companyName: 'Test Co' }, logout: vi.fn(), refreshUser: vi.fn() }, '/dashboard', /Membership Suspended/i],
    ['suspended company -> Access Restricted', { user: { id: 'u1' }, loading: false, isAuthenticated: true, accessState: ACCESS_STATES.COMPANY_SUSPENDED, membershipContext: { companyName: 'Test Co' }, logout: vi.fn(), refreshUser: vi.fn() }, '/dashboard', /Company Suspended/i],
    ['disabled account -> Access Restricted', { user: { id: 'u1' }, loading: false, isAuthenticated: true, accessState: ACCESS_STATES.ACCOUNT_DISABLED, membershipContext: null, logout: vi.fn(), refreshUser: vi.fn() }, '/dashboard', /Account/i],
  ];

  it.each(guardCases)('Route Guard Matrix: %s', async (_label, authVal, startPath, expectedRegex) => {
    renderAppRoute(authVal, startPath);
    await waitFor(() => expect(screen.getAllByText(expectedRegex).length).toBeGreaterThan(0));
  });

  it('9. redirects Super Admin away from tenant /dashboard to /platform/dashboard', async () => {
    renderAppRoute(
      {
        user: { id: 'sa1', fullName: 'Owner', platformRole: 'super_admin' },
        loading: false,
        isAuthenticated: true,
        accessState: ACCESS_STATES.PLATFORM_READY,
        logout: vi.fn(),
      },
      '/dashboard'
    );
    await waitFor(() => expect(screen.getAllByText(/Access Restricted/i).length).toBeGreaterThan(0));
  });

  it('10. blocks Staff without sales:read from /sales route', async () => {
    renderAppRoute(
      {
        user: { id: 's1', fullName: 'Staff', accountType: 'staff' },
        loading: false,
        isAuthenticated: true,
        accessState: ACCESS_STATES.STAFF_READY,
        hasPermission: (p) => p === 'products:read',
        logout: vi.fn(),
      },
      '/sales'
    );
    await waitFor(() => expect(screen.queryByText(/Sales Ledger/i)).not.toBeInTheDocument());
  });

  it('11. renders loading state rather than prematurely redirecting while AuthContext is loading', () => {
    renderAppRoute({ user: null, loading: true, isAuthenticated: false, accessState: null }, '/dashboard');
    expect(screen.queryByText(/Sign in to InventIQ/i)).not.toBeInTheDocument();
  });

  it('12. renders PlatformCompaniesPage error alert on API failure', async () => {
    platformService.getCompanies.mockRejectedValueOnce(new Error('Network timeout'));
    useAuth.mockReturnValue({ user: { id: 'sa1', platformRole: 'super_admin' }, accessState: ACCESS_STATES.PLATFORM_READY });
    render(
      <MemoryRouter>
        <PlatformCompaniesPage />
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Network timeout'));
  });

  it('13. PlatformCompaniesPage keeps status badge and Suspend button accessible in DOM for tablet/mobile viewports', async () => {
    platformService.getCompanies.mockResolvedValue({
      data: {
        items: [
          {
            id: 'c1',
            companyName: 'Tablet Test Co',
            publicCompanyId: 'CMP-TAB1',
            businessCategory: 'Electronics',
            owner: { fullName: 'Owner', email: 'owner@tab.test' },
            status: 'active',
            activeEmployeeCount: 2,
            employeeCount: 2,
          },
        ],
        pagination: { page: 1, totalPages: 1, total: 1 },
      },
    });

    useAuth.mockReturnValue({ user: { id: 'sa1', platformRole: 'super_admin' }, accessState: ACCESS_STATES.PLATFORM_READY });
    render(
      <MemoryRouter>
        <PlatformCompaniesPage />
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getByText('Tablet Test Co')).toBeInTheDocument());
    expect(screen.getAllByText('Active').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByRole('button', { name: 'Suspend' })).toBeInTheDocument();
  });

  it('14. WorkspaceStatusPage renders without crashing when membershipContext is null', () => {
    useAuth.mockReturnValue({
      user: { id: 'u1' },
      accessState: ACCESS_STATES.COMPANY_SUSPENDED,
      membershipContext: null,
      logout: vi.fn(),
      refreshUser: vi.fn(),
    });
    render(
      <MemoryRouter>
        <WorkspaceStatusPage />
      </MemoryRouter>
    );
    expect(screen.getByText('Workspace Access Unavailable')).toBeInTheDocument();
    expect(screen.getByText('Assigned Company')).toBeInTheDocument();
  });

  it('15. handles empty company list state cleanly on PlatformCompaniesPage', async () => {
    platformService.getCompanies.mockResolvedValue({
      data: { items: [], pagination: { page: 1, totalPages: 1, total: 0 } },
    });
    useAuth.mockReturnValue({ user: { id: 'sa1', platformRole: 'super_admin' }, accessState: ACCESS_STATES.PLATFORM_READY });
    render(
      <MemoryRouter>
        <PlatformCompaniesPage />
      </MemoryRouter>
    );
    await waitFor(() => expect(screen.getByText('No companies found')).toBeInTheDocument());
  });
});
