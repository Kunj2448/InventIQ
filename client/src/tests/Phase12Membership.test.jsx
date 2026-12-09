import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ThemeProvider } from '@/context/ThemeContext';
import { AuthProvider } from '@/context/AuthContext';
import { AppRoutes } from '@/routes/AppRoutes';
import authService from '@/services/authService';
import { findMissingDependencies, detectPresetId } from '@/utils/permissions';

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
    listCompanyMembers: vi.fn(),
    getCompanyMember: vi.fn(),
    updateCompanyMemberProfile: vi.fn(),
    updateCompanyMemberPermissions: vi.fn(),
    suspendCompanyMember: vi.fn(),
    reactivateCompanyMember: vi.fn(),
    removeCompanyMember: vi.fn(),
    getCompanyMemberHistory: vi.fn(),
    getMyStaffMembership: vi.fn(),
    leaveCompany: vi.fn(),
    setupMfa: vi.fn(),
    confirmMfaSetup: vi.fn(),
    verifyMfa: vi.fn(),
    verifyRecoveryCode: vi.fn(),
    regenerateRecoveryCodes: vi.fn(),
    changeOwnerPassword: vi.fn(),
    getPlatformSecurityStatus: vi.fn(),
  },
}));

const ADMIN_AUTH = {
  success: true,
  data: {
    user: { id: 'a1', fullName: 'Aarav Admin', email: 'aarav@co.test', platformRole: 'user', accountType: 'company_admin', role: 'admin' },
    accessState: 'COMPANY_ADMIN_READY',
    workspace: { companyId: 'c1', companyName: 'Alpha Co', companyRole: 'company_admin', publicCompanyId: 'CMP-123' },
    permissions: ['products:read', 'staff:manage'],
  },
};

const STAFF_MEMBER_DATA = {
  member: {
    id: 'm1',
    membershipId: 'm1',
    fullName: 'Riya Patel',
    email: 'riya@co.test',
    employeeId: 'EMP-0001',
    companyRole: 'staff',
    isOwner: false,
    designation: 'Cashier',
    department: 'POS',
    status: 'active',
    permissions: ['products:read', 'categories:read', 'pos:operate', 'sales:read_own'],
    joinedAt: '2026-12-09T10:00:00.000Z',
  },
  company: { id: 'c1', companyName: 'Alpha Co' },
  history: [
    {
      id: 'h1',
      eventType: 'membership_approved',
      previousStatus: '',
      newStatus: 'active',
      reason: 'Approved connection request',
      actorName: 'Aarav Admin',
      createdAt: '2026-12-09T10:00:00.000Z',
    },
  ],
};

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

describe('InventIQ 3.0 Phase 12 — Staff Membership & Permission Management Frontend', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('1. renders CompanyEmployeesPage summary cards and employee rows', async () => {
    authService.getMe.mockResolvedValue(ADMIN_AUTH);
    authService.listCompanyMembers.mockResolvedValue({
      success: true,
      data: {
        items: [STAFF_MEMBER_DATA.member],
        summary: { totalMembers: 2, activeMembers: 2, suspendedMembers: 0, activeStaff: 1, pendingRequests: 1 },
        pagination: { page: 1, limit: 10, total: 1, totalPages: 1 },
      },
    });
    renderAppAt('/company/employees');
    await waitFor(() => {
      expect(screen.getByText(/Team Management — Employees/i)).toBeTruthy();
      expect(screen.getAllByText('Riya Patel').length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText('EMP-0001').length).toBeGreaterThanOrEqual(1);
    });
  });

  it('2. renders loading skeleton while employees are loading', async () => {
    authService.getMe.mockResolvedValue(ADMIN_AUTH);
    authService.listCompanyMembers.mockReturnValue(new Promise(() => {}));
    renderAppAt('/company/employees');
    await waitFor(() => {
      expect(screen.getByLabelText(/Loading employees/i)).toBeTruthy();
    });
  });

  it('3. renders empty state when no employees match filter', async () => {
    authService.getMe.mockResolvedValue(ADMIN_AUTH);
    authService.listCompanyMembers.mockResolvedValue({
      success: true,
      data: { items: [], summary: { totalMembers: 1, activeMembers: 1, suspendedMembers: 0, activeStaff: 0, pendingRequests: 0 }, pagination: { page: 1, limit: 10, total: 0, totalPages: 1 } },
    });
    renderAppAt('/company/employees');
    await waitFor(() => {
      expect(screen.getByText(/No employees match the selected filters/i)).toBeTruthy();
    });
  });

  it('4. renders error banner when employee listing fails', async () => {
    authService.getMe.mockResolvedValue(ADMIN_AUTH);
    authService.listCompanyMembers.mockRejectedValue({ response: { data: { message: 'Directory failed' } } });
    renderAppAt('/company/employees');
    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeTruthy();
      expect(screen.getByText(/Directory failed/i)).toBeTruthy();
    });
  });

  it('5. filters employees by status tab and search input', async () => {
    authService.getMe.mockResolvedValue(ADMIN_AUTH);
    authService.listCompanyMembers.mockResolvedValue({
      success: true,
      data: { items: [], summary: { totalMembers: 1, activeMembers: 1, suspendedMembers: 0, activeStaff: 0, pendingRequests: 0 }, pagination: { page: 1, limit: 10, total: 0, totalPages: 1 } },
    });
    renderAppAt('/company/employees');
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Suspended' })).toBeTruthy());
    fireEvent.click(screen.getByRole('tab', { name: 'Suspended' }));
    fireEvent.change(screen.getByLabelText(/Search employees/i), { target: { value: 'Riya' } });
    await waitFor(() => {
      expect(authService.listCompanyMembers).toHaveBeenCalledWith(expect.objectContaining({ status: 'suspended', search: 'Riya' }));
    });
  });

  it('6. renders employee details page with identity summary and membership history', async () => {
    authService.getMe.mockResolvedValue(ADMIN_AUTH);
    authService.getCompanyMember.mockResolvedValue({ success: true, data: STAFF_MEMBER_DATA });
    renderAppAt('/company/employees/m1');
    await waitFor(() => {
      expect(screen.getByText('Riya Patel')).toBeTruthy();
      expect(screen.getByText('EMP-0001')).toBeTruthy();
      expect(screen.getByText(/Membership Audit History/i)).toBeTruthy();
      expect(screen.getByText(/Membership Approved/i)).toBeTruthy();
    });
  });

  it('7. updates employee designation and department on detail page', async () => {
    authService.getMe.mockResolvedValue(ADMIN_AUTH);
    authService.getCompanyMember.mockResolvedValue({ success: true, data: STAFF_MEMBER_DATA });
    authService.updateCompanyMemberProfile.mockResolvedValue({ success: true, data: { member: { ...STAFF_MEMBER_DATA.member, designation: 'Store Manager' } } });
    renderAppAt('/company/employees/m1');
    await waitFor(() => expect(screen.getByLabelText(/Designation/i)).toBeTruthy());
    fireEvent.change(screen.getByLabelText(/Designation/i), { target: { value: 'Store Manager' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Designation/i }));
    await waitFor(() => {
      expect(authService.updateCompanyMemberProfile).toHaveBeenCalledWith('m1', { designation: 'Store Manager', department: 'POS' });
    });
  });

  it('8. detects unsaved permission changes and allows Reset Changes', async () => {
    authService.getMe.mockResolvedValue(ADMIN_AUTH);
    authService.getCompanyMember.mockResolvedValue({ success: true, data: STAFF_MEMBER_DATA });
    renderAppAt('/company/employees/m1');
    await waitFor(() => expect(screen.getByText(/Permission Management/i)).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Inventory Staff' }));
    expect(screen.getByText(/Unsaved Permission Changes/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Reset Changes/i }));
    expect(screen.queryByText(/Unsaved Permission Changes/i)).toBeNull();
  });

  it('9. applies permission preset and opens confirmation dialog when financial permissions are added', async () => {
    authService.getMe.mockResolvedValue(ADMIN_AUTH);
    authService.getCompanyMember.mockResolvedValue({ success: true, data: STAFF_MEMBER_DATA });
    authService.updateCompanyMemberPermissions.mockResolvedValue({ success: true, data: { member: STAFF_MEMBER_DATA.member } });
    renderAppAt('/company/employees/m1');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Sales Staff' })).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Sales Staff' }));
    fireEvent.click(screen.getByRole('button', { name: /Save Permissions/i }));
    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeTruthy();
      expect(screen.getByText(/Confirm Sensitive Permission Changes/i)).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('button', { name: /Confirm & Save Permissions/i }));
    await waitFor(() => {
      expect(authService.updateCompanyMemberPermissions).toHaveBeenCalled();
    });
  });

  it('10. validates permission dependencies and preset detection utilities', () => {
    expect(findMissingDependencies(['pos:operate'])).toHaveLength(2);
    expect(findMissingDependencies(['products:read', 'categories:read', 'pos:operate'])).toHaveLength(0);
    expect(detectPresetId(['products:read', 'categories:read', 'pos:operate', 'sales:read_own'])).toBe('basic_staff');
    expect(detectPresetId(['products:read'])).toBe('custom');
  });

  it('11. warns when prerequisite permission is unchecked leaving dependent permission active', async () => {
    authService.getMe.mockResolvedValue(ADMIN_AUTH);
    authService.getCompanyMember.mockResolvedValue({ success: true, data: STAFF_MEMBER_DATA });
    renderAppAt('/company/employees/m1');
    await waitFor(() => expect(screen.getByText(/Permission Management/i)).toBeTruthy());
    const viewProductsCheckbox = screen.getByRole('checkbox', { name: /View Products/i });
    fireEvent.click(viewProductsCheckbox);
    await waitFor(() => {
      expect(screen.getByText(/Missing Prerequisite Permissions/i)).toBeTruthy();
    });
  });

  it('12. opens Suspend dialog with explanation and submits suspension reason', async () => {
    authService.getMe.mockResolvedValue(ADMIN_AUTH);
    authService.getCompanyMember.mockResolvedValue({ success: true, data: STAFF_MEMBER_DATA });
    authService.suspendCompanyMember.mockResolvedValue({ success: true, data: { member: { ...STAFF_MEMBER_DATA.member, status: 'suspended' } } });
    renderAppAt('/company/employees/m1');
    await waitFor(() => expect(screen.getByRole('button', { name: /^Suspend$/i })).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /^Suspend$/i }));
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/Suspension Reason/i), { target: { value: 'Audit review' } });
    fireEvent.click(screen.getByRole('button', { name: /Confirm Suspension/i }));
    await waitFor(() => {
      expect(authService.suspendCompanyMember).toHaveBeenCalledWith('m1', { reason: 'Audit review' });
    });
  });

  it('13. opens Reactivate dialog for suspended Staff and submits reactivation', async () => {
    authService.getMe.mockResolvedValue(ADMIN_AUTH);
    authService.getCompanyMember.mockResolvedValue({
      success: true,
      data: { ...STAFF_MEMBER_DATA, member: { ...STAFF_MEMBER_DATA.member, status: 'suspended' } },
    });
    authService.reactivateCompanyMember.mockResolvedValue({ success: true, data: { member: STAFF_MEMBER_DATA.member } });
    renderAppAt('/company/employees/m1');
    await waitFor(() => expect(screen.getByRole('button', { name: /^Reactivate$/i })).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /^Reactivate$/i }));
    fireEvent.click(screen.getByRole('button', { name: /Confirm Reactivation/i }));
    await waitFor(() => {
      expect(authService.reactivateCompanyMember).toHaveBeenCalled();
    });
  });

  it('14. opens Remove dialog and submits removal reason', async () => {
    authService.getMe.mockResolvedValue(ADMIN_AUTH);
    authService.getCompanyMember.mockResolvedValue({ success: true, data: STAFF_MEMBER_DATA });
    authService.removeCompanyMember.mockResolvedValue({
      success: true,
      data: { member: { ...STAFF_MEMBER_DATA.member, status: 'revoked' } },
    });
    renderAppAt('/company/employees/m1');
    await waitFor(() => expect(screen.getByRole('button', { name: /^Remove$/i })).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /^Remove$/i }));
    fireEvent.change(screen.getByLabelText(/Removal Reason/i), { target: { value: 'Offboarded' } });
    fireEvent.click(screen.getByRole('button', { name: /Confirm Removal/i }));
    await waitFor(() => {
      expect(authService.removeCompanyMember).toHaveBeenCalledWith('m1', { reason: 'Offboarded' });
    });
  });

  it('15. renders protected owner notice and hides suspend/remove buttons for company owner', async () => {
    authService.getMe.mockResolvedValue(ADMIN_AUTH);
    authService.getCompanyMember.mockResolvedValue({
      success: true,
      data: {
        ...STAFF_MEMBER_DATA,
        member: { ...STAFF_MEMBER_DATA.member, companyRole: 'company_admin', isOwner: true, employeeId: '' },
      },
    });
    renderAppAt('/company/employees/m1');
    await waitFor(() => {
      expect(screen.getByText(/Protected Company Owner/i)).toBeTruthy();
      expect(screen.queryByRole('button', { name: /^Suspend$/i })).toBeNull();
      expect(screen.queryByRole('button', { name: /^Remove$/i })).toBeNull();
    });
  });

  it('16. renders dedicated Membership Suspended screen on /workspace-status with reason and personal links', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 's1', fullName: 'Riya Patel', email: 'riya@co.test', platformRole: 'user', accountType: 'staff', role: 'staff' },
        accessState: 'MEMBERSHIP_SUSPENDED',
        workspace: null,
        membershipContext: {
          companyName: 'Alpha Co',
          status: 'suspended',
          suspendedAt: '2026-12-09T11:00:00.000Z',
          suspensionReason: 'Temporary audit hold',
        },
        permissions: [],
      },
    });
    renderAppAt('/workspace-status');
    await waitFor(() => {
      expect(screen.getByText(/Company Membership Suspended/i)).toBeTruthy();
      expect(screen.getByText('Alpha Co')).toBeTruthy();
      expect(screen.getByText('Temporary audit hold')).toBeTruthy();
      expect(screen.getByRole('button', { name: /Personal Profile/i })).toBeTruthy();
    });
  });

  it('17. renders Staff workspace with designation, joined date, and Leave Company voluntary departure dialog', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 's1', fullName: 'Riya Patel', email: 'riya@co.test', platformRole: 'user', accountType: 'staff', role: 'staff' },
        accessState: 'STAFF_READY',
        workspace: {
          companyId: 'c1',
          companyName: 'Alpha Co',
          companyRole: 'staff',
          employeeId: 'EMP-0001',
          designation: 'Store Manager',
          department: 'Retail',
          joinedAt: '2026-12-09T10:00:00.000Z',
        },
        permissions: ['products:read', 'categories:read'],
      },
    });
    authService.leaveCompany.mockResolvedValue({ success: true, data: { leftCompanyName: 'Alpha Co' } });
    renderAppAt('/staff/workspace');
    await waitFor(() => {
      expect(screen.getByText('Store Manager')).toBeTruthy();
      expect(screen.getByRole('button', { name: /Leave Company/i })).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('button', { name: /Leave Company/i }));
    fireEvent.change(screen.getByLabelText(/Confirm Current Password/i), { target: { value: 'StaffPass!2026' } });
    fireEvent.click(screen.getByRole('button', { name: /Confirm Leave Company/i }));
    await waitFor(() => {
      expect(authService.leaveCompany).toHaveBeenCalledWith({ currentPassword: 'StaffPass!2026', reason: '' });
    });
  });

  it('18. displays removed/departed notice on /staff/connect when membershipContext.status is revoked', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 's1', fullName: 'Riya Patel', email: 'riya@co.test', platformRole: 'user', accountType: 'staff', role: 'staff' },
        accessState: 'COMPANY_CONNECTION_REQUIRED',
        workspace: null,
        membershipContext: { companyName: 'Alpha Co', status: 'revoked', removalType: 'admin_removed' },
        permissions: [],
      },
    });
    authService.listMyConnectionRequests.mockResolvedValue({ success: true, data: { currentRequest: null, requests: [] } });
    renderAppAt('/staff/connect');
    await waitFor(() => {
      expect(screen.getByText(/Membership removed from Alpha Co/i)).toBeTruthy();
    });
  });

  it('19. blocks Staff from navigating to /company/employees', async () => {
    authService.getMe.mockResolvedValue({
      success: true,
      data: {
        user: { id: 's1', fullName: 'Riya Patel', email: 'riya@co.test', platformRole: 'user', accountType: 'staff', role: 'staff' },
        accessState: 'STAFF_READY',
        workspace: { companyId: 'c1', companyName: 'Alpha Co', companyRole: 'staff', employeeId: 'EMP-0001' },
        permissions: ['products:read'],
      },
    });
    renderAppAt('/company/employees');
    await waitFor(() => {
      expect(screen.getByText(/Access Restricted/i)).toBeTruthy();
    });
  });

  it('20. renders Company Admin workspace link to Team Employees', async () => {
    authService.getMe.mockResolvedValue(ADMIN_AUTH);
    authService.getCompanyConnectionId.mockResolvedValue({ success: true, data: { invite: null } });
    renderAppAt('/workspace');
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Team Employees/i })).toBeTruthy();
    });
  });
});
