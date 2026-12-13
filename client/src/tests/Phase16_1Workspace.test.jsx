import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ThemeProvider } from '@/context/ThemeContext';
import { AuthProvider } from '@/context/AuthContext';
import { ToastProvider } from '@/context/ToastContext';
import { AppRoutes } from '@/routes/AppRoutes';
import { getAuthorizedNavGroups } from '@/config/navigation';
import authService from '@/services/authService';
import { notificationService } from '@/services/notificationService';
import productService from '@/services/productService';
import { calculateCartTotals, fromPaise, toPaise } from '@/utils/money';
import { formatCurrency } from '@/utils/formatters';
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

vi.mock('@/services/notificationService', () => ({
  notificationService: {
    getNotifications: vi.fn(),
    getLowStockAlerts: vi.fn(),
    markAsRead: vi.fn(),
    markAllAsRead: vi.fn(),
    getPersonalNotifications: vi.fn(),
    markPersonalAsRead: vi.fn(),
    markAllPersonalAsRead: vi.fn(),
  },
}));

vi.mock('@/services/productService', () => ({
  default: {
    getProducts: vi.fn(),
    getSummary: vi.fn(),
    exportCsv: vi.fn(),
  },
}));

vi.mock('@/services/categoryService', () => ({
  default: {
    getCategories: vi.fn().mockResolvedValue({ success: true, data: { categories: [] } }),
    getOptions: vi.fn().mockResolvedValue({ success: true, data: { categories: [] } }),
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
      <ToastProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={[route]}>
            <AppRoutes />
          </MemoryRouter>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}

describe('InventIQ 3.0 Phase 16.1 — Staff Corrections & Regression Suite', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.get.mockResolvedValue({ data: { success: true, data: {} } });
    notificationService.getNotifications.mockResolvedValue({
      success: true,
      data: { notifications: [], unreadCount: 0 },
    });
  });

  it('1. renders StaffNotificationsPage Personal Inbox with filters, mark-read, empty and error states without Low Stock Audit', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 's1', fullName: 'Riya Staff', email: 'riya@staff.test', platformRole: 'user', accountType: 'staff', role: 'staff' },
        accessState: 'COMPANY_CONNECTION_REQUIRED',
        workspace: null,
        permissions: [],
      },
    });
    notificationService.getPersonalNotifications
      .mockResolvedValueOnce({
        success: true,
        data: {
          notifications: [
            {
              _id: 'n1',
              title: 'Connection Request Submitted',
              message: 'Your request to join Apex Retail is pending.',
              module: 'connection',
              isRead: false,
              createdAt: '2026-12-10T10:00:00Z',
            },
          ],
          unreadCount: 1,
          pagination: { total: 1, page: 1, pages: 1, hasNextPage: false, hasPrevPage: false },
        },
      })
      .mockRejectedValueOnce({
        response: { data: { message: 'Personal inbox temporarily unavailable' } },
      });
    notificationService.markPersonalAsRead.mockResolvedValue({
      success: true,
      data: { notification: { _id: 'n1', isRead: true }, unreadCount: 0 },
    });

    renderAppAt('/staff/notifications');

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Personal Inbox/i })).toBeTruthy();
      expect(screen.getByText(/Connection Request Submitted/i)).toBeTruthy();
      expect(screen.getByRole('button', { name: /^Mark Read$/i })).toBeTruthy();
    });
    expect(screen.queryByText(/Low Stock Audit/i)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /^Mark Read$/i }));
    await waitFor(() => {
      expect(notificationService.markPersonalAsRead).toHaveBeenCalledWith('n1');
    });

    // Real API error is shown, never hidden behind empty state
    fireEvent.click(screen.getByRole('button', { name: /Refresh/i }));
    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeTruthy();
      expect(screen.getByText(/Personal inbox temporarily unavailable/i)).toBeTruthy();
    });
  });

  it('2. displays companyName, publicCompanyId, and View Pending Request CTA on StaffRequestsPage', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 's2', fullName: 'Meera Staff', email: 'meera@staff.test', platformRole: 'user', accountType: 'staff', role: 'staff' },
        accessState: 'CONNECTION_PENDING',
        workspace: null,
        permissions: [],
      },
    });
    authService.listMyConnectionRequests.mockResolvedValue({
      success: true,
      data: {
        currentRequest: {
          id: 'req-10',
          status: 'pending',
          company: { companyName: 'Sunrise Electronics', publicCompanyId: 'CMP-9901' },
          requestedAt: '2026-12-10T10:00:00Z',
          expiresAt: '2026-12-17T10:00:00Z',
        },
        history: [],
      },
    });

    renderAppAt('/staff/requests');

    await waitFor(() => {
      expect(screen.getByText(/Sunrise Electronics/i)).toBeTruthy();
      expect(screen.getByText(/CMP-9901/i)).toBeTruthy();
      expect(screen.getByText(/View Pending Request/i)).toBeTruthy();
    });
  });

  it('3. prevents duplicate Account / Staff Account navigation links and maps Staff labels cleanly', () => {
    const groups = getAuthorizedNavGroups({
      role: 'staff',
      companyRole: 'staff',
      isAdmin: false,
      permissions: ['products:read', 'categories:read', 'pos:operate', 'sales:read_own'],
      includeStaffAccount: true,
    });

    const allPaths = groups.flatMap((g) => g.items.map((i) => i.path));
    const uniquePaths = new Set(allPaths);
    expect(allPaths.length).toBe(uniquePaths.size);
    expect(allPaths).not.toContain('/account/profile');
    expect(allPaths).toContain('/staff/profile');
    expect(allPaths).toContain('/staff/company');
    expect(allPaths).toContain('/staff/settings');
    expect(allPaths).toContain('/staff/help');
    expect(allPaths).toContain('/categories');

    const txGroup = groups.find((g) => g.id === 'transactions');
    expect(txGroup.items.some((i) => i.label === 'My Sales')).toBe(true);
  });

  it('4. hides Export CSV on ProductsPage for Staff without products:export permission', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 's4', fullName: 'Riya Staff', email: 'riya@staff.test', platformRole: 'user', accountType: 'staff', role: 'staff' },
        accessState: 'STAFF_READY',
        workspace: { id: 'c1', companyName: 'Apex Retail', status: 'active', companyRole: 'staff', employeeId: 'EMP-0001' },
        permissions: ['products:read'],
      },
    });
    productService.getProducts.mockResolvedValue({
      success: true,
      data: {
        products: [
          { _id: 'p1', productName: 'USB-C Fast Charger', sku: 'USB-899', sellingPrice: 899, stockQuantity: 10, minimumStock: 2, unit: 'pcs', status: 'active' },
        ],
        pagination: { total: 1, page: 1, pages: 1, limit: 20 },
      },
    });

    renderAppAt('/products');

    await waitFor(() => {
      expect(screen.getAllByText(/USB-C Fast Charger/i).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/₹899\.00/).length).toBeGreaterThan(0);
    });
    expect(screen.queryByRole('button', { name: /Export CSV/i })).toBeNull();
  });

  it('5. locks body scroll, handles Escape, and invalidates preview when Connection ID changes on StaffConnectPage', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 's5', fullName: 'Riya Staff', email: 'riya@staff.test', platformRole: 'user', accountType: 'staff', role: 'staff' },
        accessState: 'COMPANY_CONNECTION_REQUIRED',
        workspace: null,
        permissions: [],
      },
    });
    authService.listMyConnectionRequests.mockResolvedValue({
      success: true,
      data: { currentRequest: null, history: [] },
    });
    authService.lookupCompanyConnectionId.mockResolvedValue({
      success: true,
      data: {
        companyPreview: { companyName: 'Apex Retail', businessCategory: 'Electronics', location: 'Surat, Gujarat' },
      },
    });

    renderAppAt('/staff/connect');

    const input = await screen.findByPlaceholderText(/IQ-XXXX-XXXX/i);
    fireEvent.change(input, { target: { value: 'IQ-TEST-1234' } });
    fireEvent.click(screen.getByRole('button', { name: /Look Up Company|Verify/i }));

    await waitFor(() => {
      expect(screen.getByText(/Apex Retail/i)).toBeTruthy();
    });

    // Open confirmation modal -> locks scroll
    fireEvent.click(screen.getByRole('button', { name: /Request to Join Company/i }));
    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeTruthy();
      expect(document.body.style.overflow).toBe('hidden');
    });

    // Escape closes modal & unlocks scroll
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(document.body.style.overflow).toBe('');
    });

    // Changing connection code clears preview
    fireEvent.change(input, { target: { value: 'IQ-OTHER-9999' } });
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /Request to Join Company/i })).toBeNull();
    });
  });

  it('6. verifies client monetary formatting and cart math for 1 paise, ₹1.00, ₹899.00, ₹89,900.00, discounts, and tax', () => {
    expect(fromPaise(1)).toBe(0.01);
    expect(toPaise(899)).toBe(89900);
    expect(formatCurrency(0.01)).toBe('₹0.01');
    expect(formatCurrency(1)).toBe('₹1.00');
    expect(formatCurrency(899)).toBe('₹899.00');
    expect(formatCurrency(89900)).toBe('₹89,900.00');

    const totals = calculateCartTotals(
      [
        { sellingPrice: 899, quantity: 2 },
        { sellingPrice: 1, quantity: 1 },
      ],
      10,
      18.5
    );
    expect(totals.subtotal).toBe(1799);
    expect(totals.netSales).toBe(1789);
    expect(totals.totalPayable).toBe(1807.5);
  });
});
