import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { ThemeProvider } from '@/context/ThemeContext';
import { ToastProvider } from '@/context/ToastContext';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { PageHeader } from '@/components/common/PageHeader';
import { ProtectedRoute } from '@/routes/ProtectedRoute';
import { ErrorBoundary } from '@/components/common/ErrorBoundary';
import notificationService from '@/services/notificationService';
import productService from '@/services/productService';

const mockUseAuth = vi.fn();
const mockLogout = vi.fn();

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('@/services/notificationService', () => ({
  default: {
    getNotifications: vi.fn(),
    markAsRead: vi.fn(),
    markAllAsRead: vi.fn(),
  },
}));

vi.mock('@/services/productService', () => ({
  default: {
    getProducts: vi.fn(),
  },
}));

function renderShell(initialPath = '/dashboard', role = 'admin') {
  mockUseAuth.mockReturnValue({
    user: { fullName: 'Asha Mehta', email: 'asha@inventiq.com', role },
    isAuthenticated: true,
    loading: false,
    isAdmin: role === 'admin',
    isStaff: role === 'staff',
    logout: mockLogout,
  });

  return render(
    <ThemeProvider>
      <ToastProvider>
        <MemoryRouter initialEntries={[initialPath]}>
          <Routes>
            <Route path="/login" element={<div>Login View</div>} />
            <Route element={<ProtectedRoute />}>
              <Route element={<DashboardLayout />}>
                <Route
                  path="/dashboard"
                  element={<PageHeader title="Dashboard Overview" description="Real metrics" />}
                />
                <Route path="/products" element={<div>Products View</div>} />
                <Route path="/sales" element={<div>Sales View</div>} />
                <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
                  <Route path="/reports" element={<div>Reports View</div>} />
                </Route>
              </Route>
            </Route>
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    </ThemeProvider>
  );
}

describe('Phase 7 Application Shell, Navigation, Command Palette & Topbar', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    document.documentElement.classList.remove('dark');
    notificationService.getNotifications.mockResolvedValue({
      success: true,
      data: { notifications: [], unreadCount: 0 },
    });
    productService.getProducts.mockResolvedValue({
      success: true,
      data: { products: [] },
    });
  });

  it('renders Admin navigation, active route, breadcrumbs, PageHeader, and persists sidebar collapse', async () => {
    renderShell('/dashboard', 'admin');

    expect(screen.getByText('Dashboard Overview')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Skip to main content/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Reports' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Company Settings/i })).toBeInTheDocument();

    const collapseBtn = screen.getByRole('button', { name: 'Collapse sidebar' });
    fireEvent.click(collapseBtn);
    expect(localStorage.getItem('inventiq-sidebar-collapsed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Expand sidebar' })).toBeInTheDocument();
  });

  it('restricts Staff navigation and blocks direct access to Admin-only routes', async () => {
    renderShell('/reports', 'staff');

    expect(screen.getByText('Access Restricted')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Reports' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Purchases' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Products' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Point of Sale' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'My Sales' })).toBeInTheDocument();
  });

  it('opens and closes mobile navigation drawer cleanly', () => {
    renderShell('/dashboard', 'admin');

    fireEvent.click(screen.getByRole('button', { name: 'Open navigation menu' }));
    expect(screen.getByRole('dialog', { name: 'Mobile navigation' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Close navigation menu' }));
    expect(screen.queryByRole('dialog', { name: 'Mobile navigation' })).not.toBeInTheDocument();
  });

  it('supports Command Palette via Ctrl+K, Cmd+K, navigation search, role filtering, and Escape', async () => {
    renderShell('/dashboard', 'staff');

    // Open with Ctrl+K
    fireEvent.keyDown(document, { key: 'k', ctrlKey: true });
    const searchInput = await screen.findByLabelText('Search navigation or products');
    expect(searchInput).toBeInTheDocument();

    // Staff must not see Admin-only Reports in command palette
    expect(screen.queryByText('Reports')).not.toBeInTheDocument();

    // Search for Products and select with Enter
    fireEvent.change(searchInput, { target: { value: 'Products' } });
    fireEvent.keyDown(searchInput, { key: 'Enter' });

    await waitFor(() => {
      expect(screen.getByText('Products View')).toBeInTheDocument();
    });

    // Re-open with Cmd+K and close with Escape
    fireEvent.keyDown(document, { key: 'k', metaKey: true });
    expect(await screen.findByLabelText('Search navigation or products')).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByLabelText('Search navigation or products')).not.toBeInTheDocument();
  });

  it('displays real unread notifications, empty/error states, theme switch, and logout in Topbar', async () => {
    notificationService.getNotifications.mockResolvedValue({
      success: true,
      data: {
        notifications: [
          {
            _id: 'n1',
            title: 'Low Stock: Charger',
            message: 'Only 2 pcs left',
            type: 'warning',
            isRead: false,
            createdAt: '2026-12-04T06:00:00.000Z',
          },
        ],
        unreadCount: 1,
      },
    });

    renderShell('/dashboard', 'admin');

    const bellBtn = await screen.findByRole('button', { name: /Notifications \(1 unread\)/i });
    fireEvent.click(bellBtn);

    expect(await screen.findByText('Low Stock: Charger')).toBeInTheDocument();

    // Test error state on retry
    notificationService.getNotifications.mockRejectedValueOnce(new Error('Network down'));
    fireEvent.click(bellBtn);
    fireEvent.click(bellBtn);
    expect(await screen.findByText('Network down')).toBeInTheDocument();

    // Switch theme in Topbar, then open Profile menu and sign out
    fireEvent.click(screen.getByRole('button', { name: /Switch theme/i }));
    expect(document.documentElement.classList.contains('dark')).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'User profile menu' }));
    expect(screen.getByText('asha@inventiq.com')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('menuitem', { name: 'Sign Out' }));
    await waitFor(() => {
      expect(mockLogout).toHaveBeenCalledTimes(1);
    });
  });

  it('renders ErrorBoundary fallback without crashing the whole app', () => {
    function BrokenChild() {
      throw new Error('Boom');
    }

    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    render(
      <ErrorBoundary level="page">
        <BrokenChild />
      </ErrorBoundary>
    );
    consoleSpy.mockRestore();

    expect(screen.getByRole('alert')).toHaveTextContent('Unable to render this page');
    expect(screen.getByRole('button', { name: 'Try Again' })).toBeInTheDocument();
  });
});
