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

vi.mock('@/services/dashboardService', () => {
  const getSummary = vi.fn();
  return {
    dashboardService: { getSummary },
    default: { getSummary },
  };
});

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
      granularity: 'day',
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
      periodNetSalesExclTax: 0,
      periodTotalPayable: 0,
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
      paymentBreakdown: {
        paidCount: 0,
        partialCount: 0,
        pendingCount: 0,
        legacyWithoutPaidAmountCount: 0,
      },
    },
    business: {
      activeCategories: 0,
      activeSuppliers: 0,
      activeStaff: 0,
    },
    charts: {
      salesPurchaseTrend: [
        {
          date: '2026-12-04',
          label: '04 Dec',
          salesRevenue: 0,
          netSalesExclTax: 0,
          purchaseExpenditure: 0,
          grossProfit: 0,
          orders: 0,
        },
      ],
      categoryBreakdown: [],
    },
    productPerformance: { topByRevenue: [], topByQuantity: [] },
    lowStockProducts: [],
    recentSales: [],
    recentPurchases: [],
    recentActivities: [],
  },
};

const populatedAdminResponse = {
  success: true,
  data: {
    ...emptyAdminResponse.data,
    operational: {
      totalActiveProducts: 12,
      inStockCount: 9,
      lowStockCount: 2,
      outOfStockCount: 1,
      todaySalesCount: 3,
      todaySalesRevenue: 4500,
      periodSalesCount: 10,
      periodSalesRevenue: 23600,
      periodUnitsSold: 18,
      averageOrderValue: 2360,
      salesGrowthPct: 14.5,
    },
    financial: {
      periodNetSalesExclTax: 20000,
      periodTotalPayable: 23600,
      periodPurchasesAmount: 12000,
      periodPurchasesCount: 2,
      todayPurchasesAmount: 5000,
      periodCogs: 14000,
      periodGrossProfit: 6000,
      periodGrossMarginPct: 30,
      profitGrowthPct: 12.0,
      inventoryCostValue: 45000,
      inventoryRetailValue: 68000,
      periodCollectedAmount: 20000,
      periodOutstandingAmount: 3600,
      hasUnverifiedCost: false,
      unverifiedSalesCount: 0,
      paymentBreakdown: {
        paidCount: 8,
        partialCount: 1,
        pendingCount: 1,
        legacyWithoutPaidAmountCount: 0,
      },
    },
    charts: {
      salesPurchaseTrend: [
        {
          date: '2026-12-03',
          label: '03 Dec',
          salesRevenue: 11800,
          netSalesExclTax: 10000,
          purchaseExpenditure: 7000,
          grossProfit: 3000,
          orders: 5,
        },
        {
          date: '2026-12-04',
          label: '04 Dec',
          salesRevenue: 11800,
          netSalesExclTax: 10000,
          purchaseExpenditure: 5000,
          grossProfit: 3000,
          orders: 5,
        },
      ],
      categoryBreakdown: [
        {
          _id: 'cat-1',
          categoryName: 'Smartphones',
          productCount: 5,
          totalStock: 15,
          inventoryRetailValue: 45000,
          salesRevenue: 15000,
          unitsSold: 10,
        },
      ],
    },
    productPerformance: {
      topByRevenue: [
        {
          _id: 'p-1',
          productName: 'Pixel Buds Pro',
          sku: 'SKU-PBP',
          unit: 'pcs',
          unitsSold: 6,
          revenue: 15000,
          grossProfit: 4500,
        },
      ],
      topByQuantity: [
        {
          _id: 'p-2',
          productName: 'USB-C Fast Cable',
          sku: 'SKU-USBC',
          unit: 'pcs',
          unitsSold: 12,
          revenue: 5000,
          grossProfit: 1500,
        },
      ],
    },
    lowStockProducts: [
      {
        _id: 'p-low',
        productName: 'MagSafe Charger',
        sku: 'SKU-MAG',
        stockQuantity: 0,
        minimumStock: 3,
        unit: 'pcs',
      },
    ],
    recentSales: [
      {
        _id: 's-1',
        invoiceNumber: 'INV-1001',
        totalAmount: 2500,
        paymentStatus: 'paid',
        saleDate: '2026-12-04T01:30:00.000Z',
        soldBy: { fullName: 'Asha Mehta' },
      },
    ],
    recentPurchases: [
      {
        _id: 'pur-1',
        invoiceNumber: 'PUR-2001',
        totalAmount: 5000,
        paymentStatus: 'paid',
        purchaseDate: '2026-12-04T01:00:00.000Z',
        supplier: { supplierName: 'VoltCorp' },
      },
    ],
    recentActivities: [
      {
        _id: 'act-1',
        description: 'Created sale INV-1001',
        createdAt: '2026-12-04T01:31:00.000Z',
        user: { fullName: 'Asha Mehta' },
      },
    ],
  },
};

describe('DashboardPage Phase 8 Business Intelligence', () => {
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

  it('renders skeleton loading state then genuine zero empty database state without fabricated numbers', async () => {
    dashboardService.getSummary.mockResolvedValueOnce(emptyAdminResponse);

    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>
    );

    expect(screen.getByLabelText('Loading dashboard analytics')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('Business Overview')).toBeInTheDocument();
    });

    expect(screen.getAllByText('Net Sales (Excl. Tax)').length).toBeGreaterThan(0);
    expect(screen.getByText(/No (daily|monthly) transactions recorded for this period/i)).toBeInTheDocument();
    expect(screen.getByText(/All active SKUs are above their low-stock thresholds/i)).toBeInTheDocument();
    expect(screen.getByText('No recent sales')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Recent Purchases' }));
    expect(screen.getByText('No recent purchases')).toBeInTheDocument();
    expect(screen.getByText('Costs Verified')).toBeInTheDocument();
  });

  it('renders populated Admin BI widgets, interactive chart series, and top product toggles', async () => {
    dashboardService.getSummary.mockResolvedValueOnce(populatedAdminResponse);

    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Payment & Receivables')).toBeInTheDocument();
    });

    expect(screen.getByText('Category Performance')).toBeInTheDocument();
    expect(screen.getByText('Smartphones')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Business Insights' }));
    expect(screen.getByText('Operational Insights')).toBeInTheDocument();
    expect(screen.getByText('1 product is out of stock')).toBeInTheDocument();

    // Switch chart series mode
    fireEvent.click(screen.getByRole('button', { name: 'Gross Profit' }));
    fireEvent.click(screen.getByRole('button', { name: 'Orders' }));

    // Toggle product performance ranking
    expect(screen.getByText('Pixel Buds Pro')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'By Quantity' }));
    expect(screen.getByText('USB-C Fast Cable')).toBeInTheDocument();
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
      expect(screen.getAllByText('Net Sales (Excl. Tax)').length).toBeGreaterThan(0);
    });
    expect(dashboardService.getSummary).toHaveBeenCalledTimes(2);
  });

  it('displays Unavailable and DataQualityIndicator warning when historical cost information is missing', async () => {
    const unverifiedRes = structuredClone(emptyAdminResponse);
    unverifiedRes.data.metadata.hasUnverifiedCost = true;
    unverifiedRes.data.metadata.unverifiedSalesCount = 2;
    unverifiedRes.data.operational.periodSalesRevenue = 5000;
    unverifiedRes.data.financial.hasUnverifiedCost = true;
    unverifiedRes.data.financial.unverifiedSalesCount = 2;
    unverifiedRes.data.financial.periodGrossProfit = null;
    unverifiedRes.data.financial.periodGrossMarginPct = null;

    dashboardService.getSummary.mockResolvedValueOnce(unverifiedRes);

    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(
        /Historical cost data incomplete \(2 sales\)/i
      );
    });
    expect(screen.getAllByText('Unavailable').length).toBeGreaterThan(0);
  });

  it('renders Staff operational dashboard without Admin financial widgets and handles date preset changes', async () => {
    mockUseAuth.mockReturnValue({
      user: { fullName: 'Ravi Kumar', role: 'staff' },
      isAdmin: false,
      isStaff: true,
    });

    dashboardService.getSummary.mockResolvedValue({
      success: true,
      data: {
        metadata: { datePreset: '7days', granularity: 'day', timeZone: 'Asia/Kolkata', currency: 'INR' },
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
          averageOrderValue: 800,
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
      expect(screen.getByText('My Sales (Today)')).toBeInTheDocument();
    });
    expect(screen.queryByText('Gross Profit')).not.toBeInTheDocument();
    expect(screen.queryByText('Inventory Cost Value')).not.toBeInTheDocument();
    expect(screen.queryByText('Payment & Receivables')).not.toBeInTheDocument();
    expect(screen.queryByText('Category Performance')).not.toBeInTheDocument();
    expect(screen.queryByText('Record Purchase')).not.toBeInTheDocument();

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
