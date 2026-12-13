import { describe, it, expect, vi, beforeEach } from 'vitest';
import '@testing-library/jest-dom';
import React from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { toPaise, fromPaise, roundMoney, calculateCartTotals } from '../utils/money';
import { formatCurrency, formatCompactCurrency } from '../utils/formatters';
import { AuthLayout } from '../components/layout/AuthLayout';
import { DashboardDateFilter } from '../components/dashboard/DashboardDateFilter';
import { TopNavbar } from '../components/common/TopNavbar';
import { SidebarProvider } from '../context/SidebarContext';
import { ThemeProvider } from '../context/ThemeContext';
import { AuthProvider } from '../context/AuthContext';
import { ToastProvider } from '../context/ToastContext';
import { LoginPage } from '../pages/auth/LoginPage';

describe('InventIQ 3.0 Phase 21 — Financial Formatting, Accessibility & Performance Regression', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('1. toPaise and fromPaise convert realistic Indian retail prices accurately', () => {
    expect(toPaise(40500)).toBe(4050000);
    expect(toPaise(54000)).toBe(5400000);
    expect(fromPaise(4050000)).toBe(40500);
    expect(fromPaise(5400000)).toBe(54000);
    expect(roundMoney(108000.004)).toBe(108000);
  });

  it('2. calculateCartTotals reconciles 2 x ₹54,000 = ₹1,08,000 without drift', () => {
    const totals = calculateCartTotals([{ sellingPrice: 54000, quantity: 2 }], 0, 0);
    expect(totals.grossAmount).toBe(108000);
    expect(totals.netSales).toBe(108000);
    expect(totals.totalPayable).toBe(108000);
  });

  it('3. calculateCartTotals handles decimal prices, discount, and tax cleanly', () => {
    const totals = calculateCartTotals([{ sellingPrice: 199.99, quantity: 3 }], 50, 98.99);
    expect(totals.grossAmount).toBe(599.97);
    expect(totals.netSales).toBe(549.97);
    expect(totals.totalPayable).toBe(648.96);
  });

  const currencyCases = [
    [54000, '₹54,000.00'],
    [40500, '₹40,500.00'],
    [108000, '₹1,08,000.00'],
    [324000, '₹3,24,000.00'],
    [432000, '₹4,32,000.00'],
    [0, '₹0.00'],
    [199.99, '₹199.99'],
    [1234567.89, '₹12,34,567.89'],
  ];

  it.each(currencyCases)('4-11. formatCurrency(%s) renders %s', (amount, expected) => {
    expect(formatCurrency(amount)).toBe(expected);
  });

  const compactCases = [
    [108000, '₹1.08L'],
    [324000, '₹3.24L'],
    [54000, '₹54.0K'],
    [0, '₹0'],
  ];

  it.each(compactCases)('12-15. formatCompactCurrency(%s) renders %s', (amount, expected) => {
    expect(formatCompactCurrency(amount)).toBe(expected);
  });

  it('16. AuthLayout provides semantic <main> and <aside> landmarks for screen readers', () => {
    render(
      <MemoryRouter initialEntries={['/login']}>
        <Routes>
          <Route element={<AuthLayout />}>
            <Route path="/login" element={<div>Login Content</div>} />
          </Route>
        </Routes>
      </MemoryRouter>
    );
    expect(screen.getByRole('main')).toBeInTheDocument();
    expect(screen.getByRole('complementary', { name: 'InventIQ Overview' })).toBeInTheDocument();
  });

  it('17. DashboardDateFilter Refresh button uses visible text as accessible name (no label-content-name-mismatch)', () => {
    render(
      <DashboardDateFilter
        preset="7d"
        onPresetChange={vi.fn()}
        startDate=""
        endDate=""
        onStartDateChange={vi.fn()}
        onEndDateChange={vi.fn()}
        onRefresh={vi.fn()}
        loading={false}
      />
    );
    const refreshBtn = screen.getByRole('button', { name: /Refresh/i });
    expect(refreshBtn).toBeInTheDocument();
    expect(refreshBtn).not.toHaveAttribute('aria-label', 'Refresh dashboard');
  });

  it('18. TopNavbar command palette button preserves visible text as accessible name', () => {
    render(
      <MemoryRouter>
        <ThemeProvider>
          <AuthProvider>
            <SidebarProvider>
              <TopNavbar onOpenMobileNav={vi.fn()} onOpenCommandPalette={vi.fn()} />
            </SidebarProvider>
          </AuthProvider>
        </ThemeProvider>
      </MemoryRouter>
    );
    const cmdBtn = screen.getByRole('button', { name: /Search or jump to/i });
    expect(cmdBtn).toBeInTheDocument();
    expect(cmdBtn).not.toHaveAttribute('aria-label', 'Open command palette');
  });

  it('19. AuthLayout preserves brand heading hierarchy (h1 InventIQ -> h2 headline)', () => {
    render(
      <MemoryRouter initialEntries={['/login']}>
        <Routes>
          <Route element={<AuthLayout />}>
            <Route path="/login" element={<div>Login Content</div>} />
          </Route>
        </Routes>
      </MemoryRouter>
    );
    expect(screen.getByRole('heading', { level: 1, name: 'InventIQ' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2 })).toBeInTheDocument();
  });

  it('20. calculateCartTotals handles empty cart and negative discount clamping safely', () => {
    const empty = calculateCartTotals([], 50, 10);
    expect(empty.grossAmount).toBe(0);
    expect(empty.netSales).toBe(0);
    expect(empty.totalPayable).toBe(10);
  });

  it('21. LoginPage password toggle button provides >= 36px touch target for WCAG 2.2 AA', () => {
    render(
      <MemoryRouter initialEntries={['/login']}>
        <ThemeProvider>
          <ToastProvider>
            <AuthProvider>
              <LoginPage />
            </AuthProvider>
          </ToastProvider>
        </ThemeProvider>
      </MemoryRouter>
    );
    const toggleBtn = screen.getByRole('button', { name: /Show password/i });
    expect(toggleBtn.className).toContain('min-h-[36px]');
    expect(toggleBtn.className).toContain('min-w-[36px]');
  });
});
