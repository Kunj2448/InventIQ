import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter } from 'react-router-dom';
import { getAuthorizedNavGroups, getAuthorizedNavItems } from '@/config/navigation';
import { AuthProvider, ACCESS_STATES } from '@/context/AuthContext';
import { ThemeProvider } from '@/context/ThemeContext';
import { ToastProvider } from '@/context/ToastContext';
import { AppRoutes } from '@/routes/AppRoutes';
import { DashboardPage } from '@/pages/dashboard/DashboardPage';
import { CompanyEmployeesPage } from '@/pages/company/CompanyEmployeesPage';
import { StaffWorkspacePlaceholderPage } from '@/pages/staff/StaffWorkspacePlaceholderPage';
import { CompanyWorkspacePlaceholderPage } from '@/pages/company/CompanyWorkspacePlaceholderPage';
import authService from '@/services/authService';
import dashboardService from '@/services/dashboardService';

vi.mock('@/services/authService', () => ({
  default: {
    getMe: vi.fn(),
    login: vi.fn(),
    logout: vi.fn(),
    leaveCompany: vi.fn(),
    listCompanyMembers: vi.fn(),
  },
}));

vi.mock('@/services/dashboardService', () => ({
  default: {
    getSummary: vi.fn(),
  },
}));

vi.mock('@/services/notificationService', () => ({
  default: {
    getNotifications: vi.fn().mockResolvedValue({
      success: true,
      data: { notifications: [], unreadCount: 0 },
    }),
  },
}));

vi.mock('@/services/settingService', () => ({
  default: {
    getSettings: vi.fn().mockResolvedValue({
      success: true,
      data: { settings: { businessName: 'InventIQ Co' } },
    }),
  },
}));

vi.mock('@/services/connectionService', () => ({
  default: {
    getCompanyConnectionId: vi.fn().mockResolvedValue({
      success: true,
      data: { hasActiveCode: true, maskedCode: 'IQ-••••-9999', status: 'active' },
    }),
  },
}));

function renderWithAuth(ui, initialRoute = '/') {
  return render(
    <MemoryRouter initialEntries={[initialRoute]}>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>{ui}</AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </MemoryRouter>
  );
}

describe('InventIQ 3.0 Phase 13 — Frontend Permission Navigation, Operational Guards & Error States (36 tests)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  // 1-10: navigation.js permission filtering
  it('1. navigation.js shows full admin menu for company_admin', () => {
    const items = getAuthorizedNavItems({ isAdmin: true, companyRole: 'company_admin', permissions: ['products:read', 'settings:manage', 'staff:manage'] });
    expect(items.some((i) => i.id === 'settings')).toBe(true);
    expect(items.some((i) => i.id === 'company-employees')).toBe(true);
  });

  it('2. navigation.js shows POS, Products, Sales, Dashboard, Notifications for sales_staff permissions', () => {
    const items = getAuthorizedNavItems({
      isAdmin: false,
      companyRole: 'staff',
      permissions: ['products:read', 'categories:read', 'pos:operate', 'sales:read_own'],
    });
    const ids = items.map((i) => i.id);
    expect(ids).toContain('dashboard');
    expect(ids).toContain('products');
    expect(ids).toContain('categories');
    expect(ids).toContain('pos');
    expect(ids).toContain('sales');
    expect(ids).toContain('notifications');
    expect(ids).not.toContain('purchases');
    expect(ids).not.toContain('reports');
    expect(ids).not.toContain('settings');
    expect(ids).not.toContain('company-employees');
  });

  it('3. navigation.js hides POS & Sales for inventory_staff without pos:operate or sales permissions', () => {
    const items = getAuthorizedNavItems({
      isAdmin: false,
      companyRole: 'staff',
      permissions: ['products:read', 'products:write', 'categories:read', 'suppliers:read'],
    });
    const ids = items.map((i) => i.id);
    expect(ids).toContain('products');
    expect(ids).toContain('suppliers');
    expect(ids).not.toContain('pos');
    expect(ids).not.toContain('sales');
    expect(ids).not.toContain('reports');
  });

  it('4. navigation.js shows Reports & Purchases for manager_staff permissions while hiding Settings and Employees', () => {
    const items = getAuthorizedNavItems({
      isAdmin: false,
      companyRole: 'staff',
      permissions: ['products:read', 'purchases:read', 'purchases:write', 'reports:read', 'sales:read_all'],
    });
    const ids = items.map((i) => i.id);
    expect(ids).toContain('purchases');
    expect(ids).toContain('reports');
    expect(ids).toContain('sales');
    expect(ids).not.toContain('settings');
    expect(ids).not.toContain('company-employees');
  });

  it('5. navigation.js returns zero items for staff with empty permissions array', () => {
    const groups = getAuthorizedNavGroups({ isAdmin: false, companyRole: 'staff', permissions: [] });
    expect(groups).toHaveLength(0);
  });

  it('6. navigation.js preserves backward compatibility when called with legacy "admin" string', () => {
    const items = getAuthorizedNavItems('admin');
    expect(items.some((i) => i.id === 'reports')).toBe(true);
    expect(items.some((i) => i.id === 'settings')).toBe(true);
  });

  it('7. navigation.js preserves backward compatibility when called with legacy "staff" string', () => {
    const items = getAuthorizedNavItems('staff');
    const ids = items.map((i) => i.id);
    expect(ids).toContain('pos');
    expect(ids).not.toContain('settings');
  });

  it('8. navigation.js includes activity-logs only when activity_logs:read is granted', () => {
    const without = getAuthorizedNavItems({ isAdmin: false, companyRole: 'staff', permissions: ['products:read'] });
    const withPerm = getAuthorizedNavItems({ isAdmin: false, companyRole: 'staff', permissions: ['activity_logs:read'] });
    expect(without.some((i) => i.id === 'activity-logs')).toBe(false);
    expect(withPerm.some((i) => i.id === 'activity-logs')).toBe(true);
  });

  it('9. navigation.js removes legacy /staff route in favor of /company/employees', () => {
    const items = getAuthorizedNavItems({ isAdmin: true, companyRole: 'company_admin', permissions: [] });
    expect(items.some((i) => i.path === '/staff')).toBe(false);
    expect(items.some((i) => i.path === '/company/employees')).toBe(true);
  });

  it('10. navigation.js shows Suppliers when suppliers:read OR suppliers:write is granted', () => {
    const items = getAuthorizedNavItems({ isAdmin: false, companyRole: 'staff', permissions: ['suppliers:read'] });
    expect(items.some((i) => i.id === 'suppliers')).toBe(true);
  });

  // 11-18: Route access enforcement (ProtectedRoute + AppRoutes)
  it('11. blocks Staff without reports:read from /reports with Access Restricted', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 'u1', fullName: 'Staff 11', email: 's11@test.local', role: 'staff' },
        accessState: ACCESS_STATES.STAFF_READY,
        workspace: { companyId: 'c1', companyName: 'Alpha Co', companyRole: 'staff' },
        permissions: ['products:read', 'pos:operate'],
      },
    });
    renderWithAuth(<AppRoutes />, '/reports');
    await waitFor(() => expect(screen.getByText(/Access Restricted/i)).toBeInTheDocument());
  });

  it('12. blocks Staff without pos:operate from /pos with Access Restricted', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 'u2', fullName: 'Staff 12', email: 's12@test.local', role: 'staff' },
        accessState: ACCESS_STATES.STAFF_READY,
        workspace: { companyId: 'c1', companyName: 'Alpha Co', companyRole: 'staff' },
        permissions: ['products:read'],
      },
    });
    renderWithAuth(<AppRoutes />, '/pos');
    await waitFor(() => expect(screen.getByText(/Access Restricted/i)).toBeInTheDocument());
  });

  it('13. blocks Staff without purchases permissions from /purchases with Access Restricted', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 'u3', fullName: 'Staff 13', email: 's13@test.local', role: 'staff' },
        accessState: ACCESS_STATES.STAFF_READY,
        workspace: { companyId: 'c1', companyName: 'Alpha Co', companyRole: 'staff' },
        permissions: ['products:read', 'pos:operate'],
      },
    });
    renderWithAuth(<AppRoutes />, '/purchases');
    await waitFor(() => expect(screen.getByText(/Access Restricted/i)).toBeInTheDocument());
  });

  it('14. blocks Staff without products:write from /products/new with Access Restricted', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 'u4', fullName: 'Staff 14', email: 's14@test.local', role: 'staff' },
        accessState: ACCESS_STATES.STAFF_READY,
        workspace: { companyId: 'c1', companyName: 'Alpha Co', companyRole: 'staff' },
        permissions: ['products:read'],
      },
    });
    renderWithAuth(<AppRoutes />, '/products/new');
    await waitFor(() => expect(screen.getByText(/Access Restricted/i)).toBeInTheDocument());
  });

  it('15. blocks Staff without activity_logs:read from /activity-logs with Access Restricted', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 'u5', fullName: 'Staff 15', email: 's15@test.local', role: 'staff' },
        accessState: ACCESS_STATES.STAFF_READY,
        workspace: { companyId: 'c1', companyName: 'Alpha Co', companyRole: 'staff' },
        permissions: ['products:read'],
      },
    });
    renderWithAuth(<AppRoutes />, '/activity-logs');
    await waitFor(() => expect(screen.getByText(/Access Restricted/i)).toBeInTheDocument());
  });

  it('16. redirects Super Admin away from /dashboard to /platform', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 'sa1', fullName: 'Owner', email: 'sa@test.local', platformRole: 'super_admin' },
        accessState: ACCESS_STATES.PLATFORM_READY,
        workspace: null,
        permissions: [],
      },
    });
    renderWithAuth(<AppRoutes />, '/dashboard');
    await waitFor(() => expect(screen.queryByText(/Business Overview/i)).not.toBeInTheDocument());
  });

  it('17. redirects unconnected Staff away from /products to /staff/connect', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 'u7', fullName: 'Unc Staff', email: 'unc@test.local', accountType: 'staff' },
        accessState: ACCESS_STATES.COMPANY_CONNECTION_REQUIRED,
        workspace: null,
        permissions: [],
      },
    });
    renderWithAuth(<AppRoutes />, '/products');
    await waitFor(() => expect(screen.getByText(/Connect to a Company/i)).toBeInTheDocument());
  });

  it('18. allows Staff with reports:read to access /reports', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 'u8', fullName: 'Mgr Staff', email: 'mgr@test.local', role: 'staff' },
        accessState: ACCESS_STATES.STAFF_READY,
        workspace: { companyId: 'c1', companyName: 'Alpha Co', companyRole: 'staff' },
        permissions: ['reports:read'],
      },
    });
    renderWithAuth(<AppRoutes />, '/reports');
    await waitFor(() => expect(screen.queryByText(/Access Restricted/i)).not.toBeInTheDocument());
  });

  // 19-24: DashboardPage V3 role & permission awareness
  it('19. DashboardPage renders Business Overview for COMPANY_ADMIN_READY', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 'a19', fullName: 'Admin 19', email: 'a19@test.local' },
        accessState: ACCESS_STATES.COMPANY_ADMIN_READY,
        workspace: { companyId: 'c1', companyName: 'Alpha Electronics', companyRole: 'company_admin' },
        permissions: ['pos:operate', 'reports:read'],
      },
    });
    dashboardService.getSummary.mockResolvedValue({
      success: true,
      data: {
        metadata: { currency: 'INR', currencySymbol: '₹', timeZone: 'Asia/Kolkata', hasUnverifiedCost: false },
        operational: { totalActiveProducts: 5, inStockCount: 4, lowStockCount: 1, outOfStockCount: 0, todaySalesCount: 2, todaySalesRevenue: 2000, periodSalesCount: 2, periodSalesRevenue: 2000, periodUnitsSold: 2, averageOrderValue: 1000 },
        financial: { periodGrossSales: 2000, periodDiscounts: 0, periodNetSalesExclTax: 2000, periodTaxCollected: 0, periodTotalPayable: 2000, periodCollectedAmount: 2000, periodOutstandingAmount: 0, periodCogs: 1200, periodGrossProfit: 800, periodGrossMarginPct: 40, todayPurchasesCount: 0, todayPurchasesAmount: 0, periodPurchasesCount: 0, periodPurchasesAmount: 0, periodPurchasedUnits: 0, inventoryCostValue: 5000, inventoryRetailValue: 8000, hasUnverifiedCost: false, unverifiedSalesCount: 0, paymentBreakdown: { paidCount: 2, partialCount: 0, pendingCount: 0, legacyWithoutPaidAmountCount: 0 } },
        charts: { salesPurchaseTrend: [], categoryBreakdown: [] },
        productPerformance: { topByQuantity: [], topByRevenue: [] },
        lowStockProducts: [],
        recentSales: [],
        recentActivities: [],
        business: { activeCategories: 2, activeSuppliers: 1, activeStaff: 3 },
      },
    });
    renderWithAuth(<DashboardPage />);
    await waitFor(() => expect(screen.getByText(/Business Overview/i)).toBeInTheDocument());
    expect(screen.getByText(/Open POS/i)).toBeInTheDocument();
  });

  it('20. DashboardPage hides Open POS button when Staff lacks pos:operate permission', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 's20', fullName: 'Viewer Staff', email: 's20@test.local' },
        accessState: ACCESS_STATES.STAFF_READY,
        workspace: { companyId: 'c1', companyName: 'Alpha Electronics', companyRole: 'staff' },
        permissions: ['products:read'],
      },
    });
    dashboardService.getSummary.mockResolvedValue({
      success: true,
      data: {
        metadata: { currency: 'INR', currencySymbol: '₹', timeZone: 'Asia/Kolkata' },
        operational: { totalActiveProducts: 5, inStockCount: 5, lowStockCount: 0, outOfStockCount: 0, todaySalesCount: 0, todaySalesRevenue: 0, periodSalesCount: 0, periodSalesRevenue: 0, periodUnitsSold: 0, averageOrderValue: 0 },
        charts: { salesPurchaseTrend: [], categoryBreakdown: [] },
        productPerformance: { topByQuantity: [], topByRevenue: [] },
        lowStockProducts: [],
        recentSales: [],
        recentActivities: [],
      },
    });
    renderWithAuth(<DashboardPage />);
    await waitFor(() => expect(screen.getByText(/Staff Operations/i)).toBeInTheDocument());
    expect(screen.queryByText(/Open POS/i)).not.toBeInTheDocument();
  });

  it('21. DashboardPage renders ErrorCard instead of zero metrics when API fails', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 'a21', fullName: 'Admin 21', email: 'a21@test.local' },
        accessState: ACCESS_STATES.COMPANY_ADMIN_READY,
        workspace: { companyId: 'c1', companyName: 'Alpha', companyRole: 'company_admin' },
        permissions: ['pos:operate'],
      },
    });
    dashboardService.getSummary.mockRejectedValue(new Error('Too many requests from this IP.'));
    renderWithAuth(<DashboardPage />);
    await waitFor(() => expect(screen.getByText(/Unable to load dashboard analytics/i)).toBeInTheDocument());
  });

  it('22. CompanyWorkspacePlaceholderPage links directly to /dashboard Open Operations Dashboard', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 'a22', fullName: 'Admin 22', email: 'a22@test.local' },
        accessState: ACCESS_STATES.COMPANY_ADMIN_READY,
        workspace: { companyId: 'c1', companyName: 'Alpha Corp', companyRole: 'company_admin', publicCompanyId: 'CO-001' },
        permissions: ['pos:operate'],
      },
    });
    renderWithAuth(<CompanyWorkspacePlaceholderPage />);
    await waitFor(() => expect(screen.getByText(/Open Operations Dashboard/i)).toBeInTheDocument());
  });

  it('23. StaffWorkspacePlaceholderPage shows Open Company Operations button for authorized Staff', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 's23', fullName: 'Staff 23', email: 's23@test.local' },
        accessState: ACCESS_STATES.STAFF_READY,
        workspace: { companyId: 'c1', companyName: 'Alpha Corp', companyRole: 'staff', employeeId: 'EMP-0001' },
        permissions: ['products:read', 'pos:operate'],
      },
    });
    renderWithAuth(<StaffWorkspacePlaceholderPage />);
    await waitFor(() => expect(screen.getByText(/Open Company Operations/i)).toBeInTheDocument());
  });

  it('24. StaffWorkspacePlaceholderPage hides Open Company Operations when Staff has no operational permissions', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 's24', fullName: 'Staff 24', email: 's24@test.local' },
        accessState: ACCESS_STATES.STAFF_READY,
        workspace: { companyId: 'c1', companyName: 'Alpha Corp', companyRole: 'staff', employeeId: 'EMP-0002' },
        permissions: [],
      },
    });
    renderWithAuth(<StaffWorkspacePlaceholderPage />);
    await waitFor(() => expect(screen.getByText(/Membership Summary/i)).toBeInTheDocument());
    expect(screen.queryByText(/Open Company Operations/i)).not.toBeInTheDocument();
  });

  // 25-32: Phase 12 UI corrections verified
  it('25. StaffWorkspacePlaceholderPage contains zero internal Phase 13 wording', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 's25', fullName: 'Staff 25', email: 's25@test.local' },
        accessState: ACCESS_STATES.STAFF_READY,
        workspace: { companyId: 'c1', companyName: 'Alpha Corp', companyRole: 'staff', employeeId: 'EMP-0003' },
        permissions: ['products:read'],
      },
    });
    renderWithAuth(<StaffWorkspacePlaceholderPage />);
    await waitFor(() => expect(screen.getByText(/Membership Summary/i)).toBeInTheDocument());
    expect(screen.queryByText(/Phase 13/i)).not.toBeInTheDocument();
  });

  it('26. CompanyEmployeesPage renders Unavailable (—) instead of 0 when employee fetch fails with 429', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 'a26', fullName: 'Admin 26', email: 'a26@test.local' },
        accessState: ACCESS_STATES.COMPANY_ADMIN_READY,
        workspace: { companyId: 'c1', companyName: 'Alpha Corp', companyRole: 'company_admin' },
        permissions: ['staff:manage'],
      },
    });
    authService.listCompanyMembers.mockRejectedValue({
      response: { status: 429, data: { message: 'Too many requests' } },
    });
    renderWithAuth(<CompanyEmployeesPage />);
    await waitFor(() => expect(screen.getByText(/Too many requests/i)).toBeInTheDocument());
    expect(screen.getAllByText('—').length).toBeGreaterThanOrEqual(4);
    expect(screen.getByRole('button', { name: /Retry/i })).toBeInTheDocument();
  });

  it('27. CompanyEmployeesPage retry button refetches employee list cleanly', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 'a27', fullName: 'Admin 27', email: 'a27@test.local' },
        accessState: ACCESS_STATES.COMPANY_ADMIN_READY,
        workspace: { companyId: 'c1', companyName: 'Alpha Corp', companyRole: 'company_admin' },
        permissions: ['staff:manage'],
      },
    });
    authService.listCompanyMembers
      .mockRejectedValueOnce(new Error('Network error'))
      .mockResolvedValueOnce({
        success: true,
        data: {
          items: [],
          summary: { totalMembers: 1, activeMembers: 1, suspendedMembers: 0, pendingRequests: 0 },
          pagination: { total: 0, page: 1, totalPages: 1, limit: 10 },
        },
      });
    renderWithAuth(<CompanyEmployeesPage />);
    await waitFor(() => expect(screen.getByRole('button', { name: /Retry/i })).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: /Retry/i }));
    await waitFor(() => expect(authService.listCompanyMembers).toHaveBeenCalledTimes(2));
  });

  it('28. Sidebar renders active company name instead of generic brand for Company Admin', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 'a28', fullName: 'Admin 28', email: 'a28@test.local' },
        accessState: ACCESS_STATES.COMPANY_ADMIN_READY,
        workspace: { companyId: 'c1', companyName: 'Nova Retail Pvt Ltd', companyRole: 'company_admin' },
        permissions: ['products:read', 'pos:operate', 'sales:read_all', 'reports:read', 'staff:manage', 'settings:manage'],
      },
    });
    renderWithAuth(<AppRoutes />, '/reports');
    await waitFor(() => expect(screen.getByText('Nova Retail Pvt Ltd')).toBeInTheDocument());
    expect(screen.getByText('Admin Console')).toBeInTheDocument();
  });

  it('29. Sidebar hides Reports and Settings for Staff with sales_staff permissions', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 's29', fullName: 'Staff 29', email: 's29@test.local' },
        accessState: ACCESS_STATES.STAFF_READY,
        workspace: { companyId: 'c1', companyName: 'Nova Retail Pvt Ltd', companyRole: 'staff' },
        permissions: ['products:read', 'categories:read', 'pos:operate', 'sales:read_own'],
      },
    });
    renderWithAuth(<AppRoutes />, '/products');
    await waitFor(() => expect(screen.getByText('Nova Retail Pvt Ltd')).toBeInTheDocument());
    expect(screen.queryByRole('link', { name: /^Reports$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /^Settings$/i })).not.toBeInTheDocument();
  });

  it('30. StaffWorkspacePlaceholderPage renders Leave Company button with destructive variant', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 's30', fullName: 'Staff 30', email: 's30@test.local' },
        accessState: ACCESS_STATES.STAFF_READY,
        workspace: { companyId: 'c1', companyName: 'Alpha Corp', companyRole: 'staff', employeeId: 'EMP-0004' },
        permissions: ['products:read'],
      },
    });
    renderWithAuth(<StaffWorkspacePlaceholderPage />);
    const btn = await screen.findByRole('button', { name: /Leave Company/i });
    expect(btn.className).toContain('bg-destructive');
  });

  it('31. CompanyEmployeesPage renders real employee counts when loaded', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 'a31', fullName: 'Admin 31', email: 'a31@test.local' },
        accessState: ACCESS_STATES.COMPANY_ADMIN_READY,
        workspace: { companyId: 'c1', companyName: 'Alpha', companyRole: 'company_admin' },
        permissions: ['staff:manage'],
      },
    });
    authService.listCompanyMembers.mockResolvedValue({
      success: true,
      data: {
        items: [
          {
            id: 'm1',
            employeeId: 'EMP-0001',
            fullName: 'Riya Patel',
            email: 'riya@alpha.test',
            companyRole: 'staff',
            designation: 'Cashier',
            status: 'active',
            joinedAt: new Date().toISOString(),
            permissions: ['pos:operate'],
          },
        ],
        summary: { totalMembers: 2, activeMembers: 2, suspendedMembers: 0, pendingRequests: 1 },
        pagination: { total: 1, page: 1, totalPages: 1, limit: 10 },
      },
    });
    renderWithAuth(<CompanyEmployeesPage />);
    await waitFor(() => expect(screen.getAllByText('Riya Patel').length).toBeGreaterThanOrEqual(1));
    expect(screen.getAllByText('EMP-0001').length).toBeGreaterThanOrEqual(1);
  });

  it('32. navigation.js filters Categories out when neither categories:read nor categories:write is granted', () => {
    const items = getAuthorizedNavItems({ isAdmin: false, companyRole: 'staff', permissions: ['products:read'] });
    expect(items.some((i) => i.id === 'categories')).toBe(false);
  });

  it('33. navigation.js includes Purchases when purchases:read is granted', () => {
    const items = getAuthorizedNavItems({ isAdmin: false, companyRole: 'staff', permissions: ['purchases:read'] });
    expect(items.some((i) => i.id === 'purchases')).toBe(true);
  });

  it('34. navigation.js includes Notifications when sales:read_all is granted', () => {
    const items = getAuthorizedNavItems({ isAdmin: false, companyRole: 'staff', permissions: ['sales:read_all'] });
    expect(items.some((i) => i.id === 'notifications')).toBe(true);
  });

  it('35. ProtectedRoute shows missing permission key when Staff lacks permission', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 's35', fullName: 'Staff 35', email: 's35@test.local' },
        accessState: ACCESS_STATES.STAFF_READY,
        workspace: { companyId: 'c1', companyName: 'Alpha', companyRole: 'staff' },
        permissions: ['products:read'],
      },
    });
    renderWithAuth(<AppRoutes />, '/settings');
    await waitFor(() => expect(screen.getByText(/settings:manage/i)).toBeInTheDocument());
  });

  it('36. DashboardPage shows financial margin badge only for Company Admin', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 's36', fullName: 'Staff 36', email: 's36@test.local' },
        accessState: ACCESS_STATES.STAFF_READY,
        workspace: { companyId: 'c1', companyName: 'Alpha', companyRole: 'staff' },
        permissions: ['products:read', 'pos:operate'],
      },
    });
    dashboardService.getSummary.mockResolvedValue({
      success: true,
      data: {
        metadata: { currency: 'INR', currencySymbol: '₹', timeZone: 'Asia/Kolkata' },
        operational: { totalActiveProducts: 1, inStockCount: 1, lowStockCount: 0, outOfStockCount: 0, todaySalesCount: 0, todaySalesRevenue: 0, periodSalesCount: 0, periodSalesRevenue: 0, periodUnitsSold: 0, averageOrderValue: 0 },
        charts: { salesPurchaseTrend: [], categoryBreakdown: [] },
        productPerformance: { topByQuantity: [], topByRevenue: [] },
        lowStockProducts: [],
        recentSales: [],
        recentActivities: [],
      },
    });
    renderWithAuth(<DashboardPage />);
    await waitFor(() => expect(screen.getByText(/Staff Operations/i)).toBeInTheDocument());
    expect(screen.queryByText(/Verified Cost/i)).not.toBeInTheDocument();
  });
});
