import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter } from 'react-router-dom';
import { DashboardPage } from '@/pages/dashboard/DashboardPage';
import dashboardService from '@/services/dashboardService';
import { formatCurrency } from '@/utils/formatters';

const mockUseAuth = vi.fn();

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('@/services/dashboardService', () => ({
  default: {
    getSummary: vi.fn(),
  },
}));

// Mock Recharts ResponsiveContainer for jsdom
vi.mock('recharts', async () => {
  const actual = await vi.importActual('recharts');
  return {
    ...actual,
    ResponsiveContainer: ({ children }) => <div data-testid="recharts-container">{children}</div>,
  };
});

const emptyAdminResponse = {
  success: true,
  data: {
    metadata: {
      datePreset: '7days',
      timeZone: 'Asia/Kolkata',
      currency: 'INR',
      currencySymbol: '₹',
      generatedAt: '2026-12-04T02:00:00.000Z',
      hasUnverifiedCost: false,
      unverifiedSalesCount: 0,
    },
    operational: {
      totalActiveProducts: 0,
      inStockCount: 0,
      lowStockCount: 0,
      outOfStockCount: 0,
      todaySalesCount: 0,
      todaySalesRevenue: 0,
      periodSalesCount: 0,
      periodSalesRevenue: 0,
      periodUnitsSold: 0,
      averageOrderValue: 0,
      salesGrowthPct: null,
    },
    financial: {
      periodPurchasesAmount: 0,
      periodPurchasesCount: 0,
      todayPurchasesAmount: 0,
      periodCogs: 0,
      periodGrossProfit: 0,
      periodGrossMarginPct: 0,
      profitGrowthPct: null,
      inventoryCostValue: 0,
      inventoryRetailValue: 0,
      periodCollectedAmount: 0,
      periodOutstandingAmount: 0,
      hasUnverifiedCost: false,
      unverifiedSalesCount: 0,
    },
    business: {
      activeCategories: 0,
      activeSuppliers: 0,
      activeStaff: 0,
    },
    charts: {
      salesPurchaseTrend: [{ date: '2026-12-04', label: '04 Dec', salesRevenue: 0, purchaseExpenditure: 0 }],
      categoryBreakdown: [],
    },
    productPerformance: { topByRevenue: [], topByQuantity: [] },
    lowStockProducts: [],
    recentSales: [],
    recentPurchases: [],
    recentActivities: [],
  },
};

describe('DashboardPage Real Data Behavior', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAuth.mockReturnValue({
      user: { fullName: 'Asha Mehta', role: 'admin' },
      isAdmin: true,
      isStaff: false,
    });
  });

  it('formats Indian currency accurately', () => {
    expect(formatCurrency(125000)).toContain('1,25,000.00');
    expect(formatCurrency(null)).toBe('Unavailable');
  });

  it('renders loading state then genuine zero empty database state without fabricated numbers', async () => {
    dashboardService.getSummary.mockResolvedValueOnce(emptyAdminResponse);

    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Period Sales Revenue')).toBeInTheDocument();
    });

    expect(screen.getByText('Asha Mehta')).toBeInTheDocument();
    expect(screen.getByText('No completed transactions recorded for this period.')).toBeInTheDocument();
    expect(screen.getByText('No stock alerts. All active products are healthy.')).toBeInTheDocument();
    expect(screen.getByText('No recent sales recorded.')).toBeInTheDocument();
    expect(screen.getByText('No recent purchases recorded.')).toBeInTheDocument();
    expect(screen.queryByText('4 Active')).not.toBeInTheDocument();
  });

  it('displays error state on API failure and retries cleanly', async () => {
    dashboardService.getSummary
      .mockRejectedValueOnce(new Error('Database timeout'))
      .mockResolvedValueOnce(emptyAdminResponse);

    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Unable to load dashboard analytics')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /try again/i }));

    await waitFor(() => {
      expect(screen.getByText('Period Sales Revenue')).toBeInTheDocument();
    });
    expect(dashboardService.getSummary).toHaveBeenCalledTimes(2);
  });

  it('displays Unavailable and notice when historical cost information is missing', async () => {
    const unverifiedRes = structuredClone(emptyAdminResponse);
    unverifiedRes.data.operational.periodSalesRevenue = 5000;
    unverifiedRes.data.financial.hasUnverifiedCost = true;
    unverifiedRes.data.financial.unverifiedSalesCount = 2;
    unverifiedRes.data.financial.periodGrossProfit = null;

    dashboardService.getSummary.mockResolvedValueOnce(unverifiedRes);

    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(/Historical cost information is unavailable/i);
    });
    expect(screen.getByText('Unavailable')).toBeInTheDocument();
  });

  it('renders Staff operational dashboard without Admin financial cards and handles date preset changes', async () => {
    mockUseAuth.mockReturnValue({
      user: { fullName: 'Ravi Kumar', role: 'staff' },
      isAdmin: false,
      isStaff: true,
    });

    dashboardService.getSummary.mockResolvedValue({
      success: true,
      data: {
        metadata: { datePreset: '7days', timeZone: 'Asia/Kolkata', currency: 'INR' },
        operational: {
          totalActiveProducts: 8,
          inStockCount: 6,
          lowStockCount: 1,
          outOfStockCount: 1,
          todaySalesCount: 2,
          todaySalesRevenue: 1500,
          periodSalesCount: 4,
          periodSalesRevenue: 3200,
          periodUnitsSold: 5,
          salesGrowthPct: 10,
        },
        charts: { salesPurchaseTrend: [], categoryBreakdown: [] },
        productPerformance: { topByRevenue: [], topByQuantity: [] },
        lowStockProducts: [],
        recentSales: [],
        recentActivities: [],
      },
    });

    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Your Today's Sales")).toBeInTheDocument();
    });
    expect(screen.queryByText('Period Gross Profit')).not.toBeInTheDocument();
    expect(screen.queryByText('Inventory Cost Valuation')).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Dashboard Date Range'), {
      target: { value: '30days' },
    });

    await waitFor(() => {
      expect(dashboardService.getSummary).toHaveBeenLastCalledWith(
        { datePreset: '30days' },
        expect.any(Object)
      );
    });
  });
});
