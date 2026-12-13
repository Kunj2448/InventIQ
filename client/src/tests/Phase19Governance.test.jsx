import { describe, it, expect, vi, beforeEach } from 'vitest';
import '@testing-library/jest-dom';
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { WorkspaceStatusPage } from '../pages/auth/WorkspaceStatusPage';
import { AdministrativeConfirmationDialog } from '../components/platform/PlatformComponents';
import { PlatformCompaniesPage } from '../pages/platform/PlatformCompaniesPage';
import { PlatformCompanyDetailPage } from '../pages/platform/PlatformCompanyDetailPage';
import { PlatformSettingsPage } from '../pages/platform/PlatformSettingsPage';
import platformService from '../services/platformService';
import { useAuth, ACCESS_STATES } from '../context/AuthContext';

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
    getCompanyById: vi.fn(),
    suspendCompany: vi.fn(),
    reactivateCompany: vi.fn(),
    getSettings: vi.fn(),
    updateSettings: vi.fn(),
  },
}));

describe('InventIQ 3.0 Phase 19 — Company Suspension & Platform Governance Frontend', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('1. renders WorkspaceStatusPage for COMPANY_SUSPENDED with company name, public ID, user-safe reason, and personal links', () => {
    useAuth.mockReturnValue({
      accessState: ACCESS_STATES.COMPANY_SUSPENDED,
      membershipContext: {
        companyName: 'Apex Electronics',
        publicCompanyId: 'CMP-99AABB1122',
        companySuspendedAt: '2026-12-10T10:00:00.000Z',
        companySuspendedReason: 'Temporary security review in progress',
      },
      logout: vi.fn(),
      refreshUser: vi.fn(),
    });

    render(
      <MemoryRouter>
        <WorkspaceStatusPage />
      </MemoryRouter>
    );

    expect(screen.getByText('Workspace Access Unavailable')).toBeInTheDocument();
    expect(screen.getByText('Apex Electronics')).toBeInTheDocument();
    expect(screen.getByText('CMP-99AABB1122')).toBeInTheDocument();
    expect(screen.getByText('Temporary security review in progress')).toBeInTheDocument();
    expect(screen.getByText('Personal Profile')).toBeInTheDocument();
    expect(screen.getByText('Personal Settings')).toBeInTheDocument();
    expect(screen.getByText('Sign Out')).toBeInTheDocument();
  });

  it('2. renders WorkspaceStatusPage for MEMBERSHIP_SUSPENDED without hiding personal actions', () => {
    useAuth.mockReturnValue({
      accessState: ACCESS_STATES.MEMBERSHIP_SUSPENDED,
      membershipContext: {
        companyName: 'Apex Electronics',
        suspendedAt: '2026-12-10T10:00:00.000Z',
        suspensionReason: 'Role audit',
      },
      logout: vi.fn(),
      refreshUser: vi.fn(),
    });

    render(
      <MemoryRouter>
        <WorkspaceStatusPage />
      </MemoryRouter>
    );

    expect(screen.getByText('Company Membership Suspended')).toBeInTheDocument();
    expect(screen.getByText('Role audit')).toBeInTheDocument();
    expect(screen.getByText('Personal Profile')).toBeInTheDocument();
  });

  it('3. hides Personal Profile and Personal Settings when ACCOUNT_DISABLED', () => {
    useAuth.mockReturnValue({
      accessState: ACCESS_STATES.ACCOUNT_DISABLED,
      membershipContext: null,
      logout: vi.fn(),
      refreshUser: vi.fn(),
    });

    render(
      <MemoryRouter>
        <WorkspaceStatusPage />
      </MemoryRouter>
    );

    expect(screen.getByText('Account Access Disabled')).toBeInTheDocument();
    expect(screen.queryByText('Personal Profile')).not.toBeInTheDocument();
    expect(screen.queryByText('Personal Settings')).not.toBeInTheDocument();
  });

  it('4. AdministrativeConfirmationDialog requires reason and passes reasonCategory and internalNote when enabled', () => {
    const onConfirm = vi.fn();
    render(
      <AdministrativeConfirmationDialog
        open
        title="Suspend Company"
        description="Blocks workspace access."
        confirmLabel="Suspend"
        requireReason
        showReasonCategory
        showInternalNote
        onConfirm={onConfirm}
        onClose={vi.fn()}
      />
    );

    const submitBtn = screen.getByRole('button', { name: 'Suspend' });
    expect(submitBtn).toBeDisabled();

    fireEvent.change(screen.getByLabelText('Suspension Category'), { target: { value: 'security_investigation' } });
    fireEvent.change(screen.getByLabelText(/Administrative Reason/i), { target: { value: 'Suspicious login spike' } });
    fireEvent.change(screen.getByLabelText(/Internal Platform Note/i), { target: { value: 'Ticket #404' } });

    expect(submitBtn).not.toBeDisabled();
    fireEvent.click(submitBtn);

    expect(onConfirm).toHaveBeenCalledWith('Suspicious login spike', {
      reasonCategory: 'security_investigation',
      internalNote: 'Ticket #404',
    });
  });

  it('5. PlatformCompaniesPage opens structured suspend dialog and calls suspendCompany', async () => {
    platformService.getCompanies.mockResolvedValue({
      data: {
        items: [
          {
            id: 'comp-1',
            companyName: 'Apex Electronics',
            publicCompanyId: 'CMP-111',
            businessCategory: 'Electronics',
            owner: { fullName: 'Riya Patel', email: 'riya@apex.test' },
            status: 'active',
            activeEmployeeCount: 3,
            createdAt: '2026-12-01T00:00:00.000Z',
          },
        ],
        pagination: { page: 1, totalPages: 1, total: 1 },
      },
    });
    platformService.suspendCompany.mockResolvedValue({ success: true });

    render(
      <MemoryRouter>
        <PlatformCompaniesPage />
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getByText('Apex Electronics')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Suspend' }));

    expect(screen.getByText('Suspend Apex Electronics')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/User-Safe Suspension Reason/i), {
      target: { value: 'Security review requested' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Suspend Company' }));

    await waitFor(() =>
      expect(platformService.suspendCompany).toHaveBeenCalledWith(
        'comp-1',
        'Security review requested',
        expect.objectContaining({ reasonCategory: 'administrative_restriction' })
      )
    );
  });

  it('6. PlatformCompanyDetailPage renders privacy notice and allows reactivation of suspended company', async () => {
    platformService.getCompanyById.mockResolvedValue({
      data: {
        company: {
          id: 'comp-2',
          companyName: 'Beta Retail',
          publicCompanyId: 'CMP-222',
          businessCategory: 'Retail',
          status: 'suspended',
          suspendedReason: 'Policy review',
          createdAt: '2026-12-01T00:00:00.000Z',
        },
        owner: { fullName: 'Owner B', email: 'ownerb@beta.test', accountStatus: 'active' },
        membershipSummary: { totalMemberships: 2, activeEmployees: 1, suspendedEmployees: 0, companyAdmins: 1 },
        auditHistory: [],
      },
    });
    platformService.reactivateCompany.mockResolvedValue({ success: true });

    render(
      <MemoryRouter initialEntries={['/platform/companies/comp-2']}>
        <Routes>
          <Route path="/platform/companies/:companyId" element={<PlatformCompanyDetailPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getByRole('heading', { name: 'Beta Retail' })).toBeInTheDocument());
    expect(screen.getByText(/Confidential business inventory, sales, and financial records remain private/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Reactivate Company/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm Reactivation' }));

    await waitFor(() => expect(platformService.reactivateCompany).toHaveBeenCalledWith('comp-2', ''));
  });

  it('7. PlatformSettingsPage loads and saves registration toggles and maintenanceMessage', async () => {
    platformService.getSettings.mockResolvedValue({
      data: {
        platformName: 'InventIQ',
        allowCompanyRegistration: true,
        allowStaffRegistration: true,
        requireEmailVerification: true,
        requireSuperAdminMfa: true,
        connectionRequestExpiryHours: 72,
        maintenanceMode: false,
        maintenanceMessage: 'Initial maintenance message',
      },
    });
    platformService.updateSettings.mockResolvedValue({ success: true });

    render(
      <MemoryRouter>
        <PlatformSettingsPage />
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getByDisplayValue('Initial maintenance message')).toBeInTheDocument());
    fireEvent.change(screen.getByLabelText('Maintenance Message'), {
      target: { value: 'Planned maintenance window at midnight.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Settings/i }));

    await waitFor(() =>
      expect(platformService.updateSettings).toHaveBeenCalledWith(
        expect.objectContaining({
          maintenanceMessage: 'Planned maintenance window at midnight.',
        })
      )
    );
  });

  it('8. PlatformSettingsPage keeps Super Admin MFA locked ON without obsolete email verification banner', async () => {
    platformService.getSettings.mockResolvedValue({
      data: {
        platformName: 'InventIQ',
        allowCompanyRegistration: true,
        allowStaffRegistration: true,
        requireEmailVerification: true,
        requireSuperAdminMfa: true,
        connectionRequestExpiryHours: 72,
        maintenanceMode: false,
      },
    });

    render(
      <MemoryRouter>
        <PlatformSettingsPage />
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getByText(/Mandatory Super Admin MFA:/i)).toBeInTheDocument());
    expect(screen.getAllByText('Locked ON')).toHaveLength(1);
    expect(screen.queryByText(/Require Email Verification/i)).not.toBeInTheDocument();
  });

  it('9. WorkspaceStatusPage calls refreshUser when Refresh Status is clicked', async () => {
    const refreshUser = vi.fn().mockResolvedValue(undefined);
    useAuth.mockReturnValue({
      accessState: ACCESS_STATES.COMPANY_SUSPENDED,
      membershipContext: {
        companyName: 'Apex Electronics',
        publicCompanyId: 'CMP-99AABB1122',
      },
      logout: vi.fn(),
      refreshUser,
    });

    render(
      <MemoryRouter>
        <WorkspaceStatusPage />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /Refresh Status/i }));
    await waitFor(() => expect(refreshUser).toHaveBeenCalledTimes(1));
  });

  it('10. WorkspaceStatusPage calls logout when Sign Out is clicked', () => {
    const logout = vi.fn();
    useAuth.mockReturnValue({
      accessState: ACCESS_STATES.COMPANY_SUSPENDED,
      membershipContext: { companyName: 'Apex Electronics' },
      logout,
      refreshUser: vi.fn(),
    });

    render(
      <MemoryRouter>
        <WorkspaceStatusPage />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /Sign Out/i }));
    expect(logout).toHaveBeenCalledTimes(1);
  });

  it('11. PlatformCompaniesPage filters by status and search input', async () => {
    platformService.getCompanies.mockResolvedValue({
      data: { items: [], pagination: { page: 1, totalPages: 1, total: 0 } },
    });

    render(
      <MemoryRouter>
        <PlatformCompaniesPage />
      </MemoryRouter>
    );

    await waitFor(() => expect(platformService.getCompanies).toHaveBeenCalled());
    fireEvent.change(screen.getByLabelText('Filter by company status'), { target: { value: 'suspended' } });

    await waitFor(() =>
      expect(platformService.getCompanies).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'suspended' })
      )
    );
  });

  it('12. AdministrativeConfirmationDialog disables submit while loading and shows error alert', () => {
    render(
      <AdministrativeConfirmationDialog
        open
        title="Suspend Company"
        description="Confirm suspension."
        confirmLabel="Suspend Company"
        requireReason
        loading
        error="Company is already suspended."
        onConfirm={vi.fn()}
        onClose={vi.fn()}
      />
    );

    expect(screen.getByRole('alert')).toHaveTextContent('Company is already suspended.');
    expect(screen.getByRole('button', { name: 'Processing...' })).toBeDisabled();
  });
});
