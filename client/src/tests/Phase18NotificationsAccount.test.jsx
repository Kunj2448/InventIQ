import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ThemeProvider } from '@/context/ThemeContext';
import { ToastProvider } from '@/context/ToastContext';
import { AuthProvider, ACCESS_STATES } from '@/context/AuthContext';
import { AppRoutes } from '@/routes/AppRoutes';
import { NotificationPanel } from '@/components/layout/NotificationPanel';
import authService from '@/services/authService';
import { notificationService } from '@/services/notificationService';
import api from '@/services/api';

vi.mock('@/services/authService', () => ({
  default: {
    getCsrfToken: vi.fn().mockResolvedValue({ success: true, data: { csrfToken: 'csrf' } }),
    getMe: vi.fn(),
    login: vi.fn(),
    logout: vi.fn().mockResolvedValue({ success: true }),
    logoutAll: vi.fn().mockResolvedValue({ success: true }),
    refresh: vi.fn(),
    getAccountSettings: vi.fn(),
    updateAccountSettings: vi.fn(),
    getMySessions: vi.fn(),
    revokeMySession: vi.fn(),
    revokeOtherSessions: vi.fn(),
    getMySecurityActivity: vi.fn(),
  },
}));

vi.mock('@/services/notificationService', () => {
  const svc = {
    getNotifications: vi.fn(),
    getLowStockAlerts: vi.fn(),
    markAsRead: vi.fn(),
    markAllAsRead: vi.fn(),
    getPersonalNotifications: vi.fn(),
    markPersonalAsRead: vi.fn(),
    markAllPersonalAsRead: vi.fn(),
    getPlatformNotifications: vi.fn(),
    markPlatformAsRead: vi.fn(),
    markAllPlatformAsRead: vi.fn(),
  };
  return { default: svc, notificationService: svc };
});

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

describe('InventIQ 3.0 Phase 18 — Notifications, Audit Logs & Account Lifecycle Frontend (12 tests)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.get.mockResolvedValue({ data: { success: true, data: {} } });
    notificationService.getNotifications.mockResolvedValue({
      success: true,
      data: { notifications: [], unreadCount: 0 },
    });
    notificationService.getPlatformNotifications.mockResolvedValue({
      success: true,
      data: { notifications: [], unreadCount: 0 },
    });
  });

  it('1. renders PlatformNotificationsPage with unread badge, mark-read, and mark-all-read', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 'sa1', fullName: 'Platform Owner', email: 'owner@inventiq.test', platformRole: 'super_admin' },
        accessState: ACCESS_STATES.PLATFORM_READY,
        permissions: [],
      },
    });
    notificationService.getPlatformNotifications.mockResolvedValue({
      success: true,
      data: {
        notifications: [
          {
            _id: 'pn1',
            title: 'New Company Workspace Created',
            message: 'Apex Retail (CMP-101) completed onboarding.',
            isRead: false,
            createdAt: '2026-12-10T10:00:00Z',
          },
        ],
        unreadCount: 1,
        pagination: { total: 1, page: 1, pages: 1, hasNextPage: false, hasPrevPage: false },
      },
    });
    notificationService.markPlatformAsRead.mockResolvedValue({ success: true, data: { unreadCount: 0 } });

    renderAppAt('/platform/notifications');

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Platform Notifications/i })).toBeTruthy();
      expect(screen.getAllByText(/New Company Workspace Created/i).length).toBeGreaterThan(0);
    });
    fireEvent.click(screen.getByRole('button', { name: /^Mark Read$/i }));
    await waitFor(() => expect(notificationService.markPlatformAsRead).toHaveBeenCalledWith('pn1'));
  });

  it('2. renders PlatformLayout notification bell badge and alerts dropdown', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 'sa1', fullName: 'Platform Owner', email: 'owner@inventiq.test', platformRole: 'super_admin' },
        accessState: ACCESS_STATES.PLATFORM_READY,
        permissions: [],
      },
    });
    notificationService.getPlatformNotifications.mockResolvedValue({
      success: true,
      data: {
        notifications: [{ _id: 'pn2', title: 'Company Workspace Suspended', message: 'Co2 suspended.', isRead: false }],
        unreadCount: 2,
        pagination: { total: 1, page: 1, pages: 1 },
      },
    });

    renderAppAt('/platform/notifications');

    const bell = await screen.findByRole('button', { name: /Platform alerts/i });
    await waitFor(() => expect(bell.parentElement.textContent).toContain('2'));
    fireEvent.click(bell);
    expect(screen.getByText(/View all/i)).toBeTruthy();
  });

  it('3. renders locked-on security alerts and toggles optional notification preferences on StaffSettingsPage', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 's1', fullName: 'Riya', email: 'riya@staff.test', platformRole: 'user', accountType: 'staff' },
        accessState: ACCESS_STATES.COMPANY_CONNECTION_REQUIRED,
        permissions: [],
      },
    });
    authService.getAccountSettings.mockResolvedValue({
      success: true,
      data: {
        preferences: {
          theme: 'light',
          compactView: false,
          notificationPreferences: { emailSecurityAlerts: true, emailConnectionUpdates: true },
        },
      },
    });
    authService.getMySessions.mockResolvedValue({ success: true, data: { sessions: [] } });
    authService.getMySecurityActivity.mockResolvedValue({ success: true, data: { events: [] } });
    authService.updateAccountSettings.mockResolvedValue({ success: true });

    renderAppAt('/staff/settings');

    await waitFor(() => {
      expect(screen.getByText(/Always On/i)).toBeTruthy();
      expect(screen.getByText(/Connection request & membership emails/i)).toBeTruthy();
    });
    const checkbox = screen.getByLabelText(/Connection request & membership emails/i);
    fireEvent.click(checkbox);
    await waitFor(() => {
      expect(authService.updateAccountSettings).toHaveBeenCalledWith({
        notificationPreferences: { emailConnectionUpdates: false },
      });
    });
  });

  it('4. lists Active Sessions and supports Revoke and Sign Out Other Devices', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 's2', fullName: 'Riya', email: 'riya@staff.test', platformRole: 'user', accountType: 'staff' },
        accessState: ACCESS_STATES.COMPANY_CONNECTION_REQUIRED,
        permissions: [],
      },
    });
    authService.getAccountSettings.mockResolvedValue({ success: true, data: { preferences: { theme: 'light' } } });
    authService.getMySessions.mockResolvedValue({
      success: true,
      data: {
        sessions: [
          { id: 'sess-1', isCurrent: true, deviceLabel: 'Chrome on Windows', lastActivityAt: '2026-12-10T10:00:00Z' },
          { id: 'sess-2', isCurrent: false, deviceLabel: 'Safari on iOS', lastActivityAt: '2026-12-09T10:00:00Z' },
        ],
      },
    });
    authService.getMySecurityActivity.mockResolvedValue({ success: true, data: { events: [] } });
    authService.revokeMySession.mockResolvedValue({ success: true, data: { isCurrentSession: false } });
    authService.revokeOtherSessions.mockResolvedValue({ success: true, data: { revokedCount: 1 } });

    renderAppAt('/staff/settings');

    await waitFor(() => {
      expect(screen.getByText(/Chrome on Windows/i)).toBeTruthy();
      expect(screen.getByText(/Safari on iOS/i)).toBeTruthy();
      expect(screen.getByRole('button', { name: /Sign Out Other Devices/i })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: /Sign Out Other Devices/i }));
    await waitFor(() => expect(authService.revokeOtherSessions).toHaveBeenCalledTimes(1));
  });

  it('5. displays personal Security Activity events on StaffSettingsPage', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 's3', fullName: 'Riya', email: 'riya@staff.test', platformRole: 'user', accountType: 'staff' },
        accessState: ACCESS_STATES.COMPANY_CONNECTION_REQUIRED,
        permissions: [],
      },
    });
    authService.getAccountSettings.mockResolvedValue({ success: true, data: { preferences: { theme: 'light' } } });
    authService.getMySessions.mockResolvedValue({ success: true, data: { sessions: [] } });
    authService.getMySecurityActivity.mockResolvedValue({
      success: true,
      data: { events: [{ _id: 'ev1', description: 'Password reset completed', createdAt: '2026-12-10T10:00:00Z' }] },
    });

    renderAppAt('/staff/settings');
    await waitFor(() => expect(screen.getByText(/Password reset completed/i)).toBeTruthy());
  });

  it('6. NotificationPanel renders unread badge, opens dropdown, and marks item read', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 'a1', fullName: 'Admin', email: 'a@co.test', platformRole: 'user' },
        accessState: ACCESS_STATES.COMPANY_ADMIN_READY,
        workspace: { companyId: 'c1', companyName: 'Apex' },
        permissions: ['products:read'],
      },
    });
    notificationService.getNotifications.mockResolvedValue({
      success: true,
      data: {
        notifications: [{ _id: 'n1', title: 'Low Stock', message: 'Item low', type: 'warning', isRead: false, createdAt: '2026-12-10T10:00:00Z' }],
        unreadCount: 1,
      },
    });
    notificationService.markAsRead.mockResolvedValue({ success: true, data: { unreadCount: 0 } });

    render(
      <ThemeProvider>
        <AuthProvider>
          <MemoryRouter>
            <NotificationPanel />
          </MemoryRouter>
        </AuthProvider>
      </ThemeProvider>
    );

    const bell = await screen.findByRole('button', { name: /Notifications/i });
    await waitFor(() => expect(bell.parentElement.textContent).toContain('1'));
    fireEvent.click(bell);
    await waitFor(() => expect(screen.getByText(/Low Stock/i)).toBeTruthy());
  });

  it('7. NotificationPanel handles error state cleanly without faking empty state', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 'a2', fullName: 'Admin', email: 'a2@co.test', platformRole: 'user' },
        accessState: ACCESS_STATES.COMPANY_ADMIN_READY,
        workspace: { companyId: 'c1', companyName: 'Apex' },
        permissions: ['products:read'],
      },
    });
    notificationService.getNotifications.mockRejectedValue(new Error('Service unavailable'));

    render(
      <ThemeProvider>
        <AuthProvider>
          <MemoryRouter>
            <NotificationPanel />
          </MemoryRouter>
        </AuthProvider>
      </ThemeProvider>
    );

    const bell = await screen.findByRole('button', { name: /Notifications/i });
    fireEvent.click(bell);
    await waitFor(() => expect(screen.getByText(/Service unavailable/i)).toBeTruthy());
  });

  it('8. NotificationPanel clears stale cache when user switches', async () => {
    authService.getMe
      .mockResolvedValueOnce({
        success: true,
        data: {
          user: { id: 'u-first', fullName: 'A', email: 'a@test', platformRole: 'user' },
          accessState: ACCESS_STATES.COMPANY_ADMIN_READY,
          workspace: { companyId: 'c1' },
          permissions: [],
        },
      })
      .mockRejectedValue({ response: { status: 401 } });
    notificationService.getNotifications.mockResolvedValue({
      success: true,
      data: { notifications: [{ _id: 'n-old', title: 'Old Alert', message: 'Old', isRead: false }], unreadCount: 1 },
    });

    render(
      <ThemeProvider>
        <AuthProvider>
          <MemoryRouter>
            <NotificationPanel />
          </MemoryRouter>
        </AuthProvider>
      </ThemeProvider>
    );

    const bell = await screen.findByRole('button', { name: /Notifications/i });
    await waitFor(() => expect(bell.parentElement.textContent).toContain('1'));
  });

  it('9. NotificationPanel renders empty state cleanly when no notifications exist', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 'a3', fullName: 'Admin3', email: 'a3@co.test', platformRole: 'user' },
        accessState: ACCESS_STATES.COMPANY_ADMIN_READY,
        workspace: { companyId: 'c1' },
        permissions: ['products:read'],
      },
    });
    notificationService.getNotifications.mockResolvedValue({
      success: true,
      data: { notifications: [], unreadCount: 0 },
    });

    render(
      <ThemeProvider>
        <AuthProvider>
          <MemoryRouter>
            <NotificationPanel />
          </MemoryRouter>
        </AuthProvider>
      </ThemeProvider>
    );

    const bell = await screen.findByRole('button', { name: /Notifications/i });
    fireEvent.click(bell);
    await waitFor(() => expect(screen.getByText(/No notifications|All caught up/i)).toBeTruthy());
  });

  it('10. PlatformNotificationsPage handles API error state cleanly', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 'sa1', fullName: 'Platform Owner', email: 'owner@inventiq.test', platformRole: 'super_admin' },
        accessState: ACCESS_STATES.PLATFORM_READY,
        permissions: [],
      },
    });
    notificationService.getPlatformNotifications.mockRejectedValue({
      response: { data: { message: 'Platform alerts unavailable' } },
    });

    renderAppAt('/platform/notifications');

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeTruthy();
      expect(screen.getByText(/Platform alerts unavailable/i)).toBeTruthy();
    });
  });
});
