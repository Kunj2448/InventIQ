import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { formatCurrency, formatCompactCurrency } from '@/utils/formatters';
import { PaymentOverview } from '@/components/dashboard/PaymentOverview';
import { TopProductsTable } from '@/components/dashboard/TopProductsTable';
import { InventoryHealthCard } from '@/components/dashboard/InventoryHealthCard';
import { ActivityFeedCard } from '@/components/dashboard/ActivityFeedCard';
import { APP_INFO } from '@/config/appInfo';

describe('InventIQ 3.0 Phase 15.1 — Financial Accuracy, Formatting & Dashboard Refinements', () => {
  it('1. formats full Indian currency and compact chart currency accurately', () => {
    expect(formatCurrency(54000, true, 'INR')).toBe('₹54,000.00');
    expect(formatCurrency(10889900, true, 'INR')).toBe('₹1,08,89,900.00');
    expect(formatCompactCurrency(54000, 'INR')).toBe('₹54.0K');
    expect(formatCompactCurrency(125000, 'INR')).toBe('₹1.25L');
    expect(formatCompactCurrency(25000000, 'INR')).toBe('₹2.50Cr');
    expect(formatCompactCurrency(-125000, 'INR')).toBe('-₹1.25L');
    expect(formatCompactCurrency(0, 'INR')).toBe('₹0');
  });

  it('2. renders PaymentOverview cleanly for large values and calculates collection rate', () => {
    render(
      <PaymentOverview
        financial={{
          periodTotalPayable: 10889900,
          periodCollectedAmount: 10889900,
          periodOutstandingAmount: 0,
          paymentBreakdown: { paidCount: 2, partialCount: 0, pendingCount: 0 },
        }}
      />
    );
    expect(screen.getAllByText('₹1,08,89,900.00').length).toBe(2);
    expect(screen.getByText('100%')).toBeTruthy();
  });

  it('3. renders TopProductsTable mobile cards and desktop rows without hiding financial data', () => {
    render(
      <TopProductsTable
        isAdmin
        topByRevenue={[
          { _id: 'p1', productName: 'Pixel Phone Pro', sku: 'PXL-PRO-1', unitsSold: 2, revenue: 108000, grossProfit: 18000 },
        ]}
      />
    );
    expect(screen.getAllByText('Pixel Phone Pro').length).toBe(2); // mobile card + desktop table
    expect(screen.getAllByText('₹1,08,000.00').length).toBe(2);
    expect(screen.getAllByText('₹18,000.00').length).toBe(2);
  });

  it('4. distinguishes empty catalog (0 SKUs) from healthy inventory in InventoryHealthCard', () => {
    render(
      <MemoryRouter>
        <InventoryHealthCard
          isAdmin
          operational={{ totalActiveProducts: 0, inStockCount: 0, lowStockCount: 0, outOfStockCount: 0 }}
          financial={{ inventoryCostValue: 0, inventoryRetailValue: 0 }}
          lowStockProducts={[]}
        />
      </MemoryRouter>
    );
    expect(screen.getByText(/No products in catalog yet/i)).toBeTruthy();
    expect(screen.getByRole('link', { name: /Add your first product/i })).toBeTruthy();
    expect(screen.queryByText(/All active SKUs are above their low-stock thresholds/i)).toBeNull();
  });

  it('5. humanizes technical internal activity descriptions in ActivityFeedCard', () => {
    render(
      <MemoryRouter>
        <ActivityFeedCard
          isAdmin
          activities={[
            { _id: '1', description: 'User owner@co.test signed in (COMPANY_ADMIN_READY)', createdAt: new Date().toISOString() },
            { _id: '2', description: 'Created active Staff membership for staff@co.test', createdAt: new Date().toISOString() },
            { _id: '3', description: 'Generated new Company Connection ID', createdAt: new Date().toISOString() },
          ]}
        />
      </MemoryRouter>
    );
    expect(screen.getByText('Signed in to the company workspace')).toBeTruthy();
    expect(screen.getByText('Staff member joined the company')).toBeTruthy();
    expect(screen.getByText('Company connection ID generated')).toBeTruthy();
  });

  it('6. uses centralized InventIQ 3.0 development version metadata', () => {
    expect(APP_INFO.edition).toBe('InventIQ 3.0 Dev');
    expect(APP_INFO.version).toBe('v3.0.0-dev');
  });
});
