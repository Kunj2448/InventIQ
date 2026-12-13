import API, { setInMemoryCsrfToken } from './api';

/**
 * Authentication API Service (HttpOnly Cookie + CSRF Session Flow)
 */
export const authService = {
  async getCsrfToken() {
    const response = await API.get('/auth/csrf');
    if (response.data?.data?.csrfToken) {
      setInMemoryCsrfToken(response.data.data.csrfToken);
    }
    return response.data;
  },

  async login(credentials) {
    const response = await API.post('/auth/login', credentials);
    if (response.data?.data?.csrfToken) {
      setInMemoryCsrfToken(response.data.data.csrfToken);
    }
    return response.data;
  },

  async register(userData) {
    const response = await API.post('/auth/register', userData);
    return response.data;
  },

  async refresh() {
    const response = await API.post('/auth/refresh');
    if (response.data?.data?.csrfToken) {
      setInMemoryCsrfToken(response.data.data.csrfToken);
    }
    return response.data;
  },

  async logout() {
    try {
      const response = await API.post('/auth/logout');
      return response.data;
    } catch {
      return { success: true };
    } finally {
      setInMemoryCsrfToken(null);
    }
  },

  async logoutAll() {
    try {
      const response = await API.post('/auth/logout-all');
      return response.data;
    } catch {
      return { success: true };
    } finally {
      setInMemoryCsrfToken(null);
    }
  },

  async getMe() {
    const response = await API.get('/auth/me');
    return response.data;
  },

  async recoverPassword({ email, recoveryCode, newPassword, confirmPassword }) {
    const response = await API.post('/auth/recover-password', {
      email,
      recoveryCode,
      newPassword,
      confirmPassword,
    });
    return response.data;
  },

  async getRecoveryCodesStatus() {
    const response = await API.get('/auth/recovery-codes/status');
    return response.data;
  },

  async acknowledgeRecoveryCodes() {
    const response = await API.post('/auth/recovery-codes/acknowledge');
    return response.data;
  },

  async regenerateRecoveryCodes(currentPassword) {
    const response = await API.post('/auth/recovery-codes/regenerate', { currentPassword });
    return response.data;
  },

  async getMySessions() {
    const response = await API.get('/account/sessions');
    return response.data;
  },

  async revokeMySession(id) {
    const response = await API.post(`/account/sessions/${id}/revoke`);
    return response.data;
  },

  async revokeOtherSessions() {
    const response = await API.post('/account/sessions/revoke-others');
    return response.data;
  },

  async getMySecurityActivity() {
    const response = await API.get('/account/security-activity');
    return response.data;
  },

  async setupMfa(enrollmentToken) {
    const response = await API.post(
      '/auth/mfa/setup',
      enrollmentToken ? { enrollmentToken } : undefined
    );
    return response.data;
  },

  async confirmMfaSetup(code) {
    const response = await API.post('/auth/mfa/setup/confirm', { code });
    if (response.data?.data?.csrfToken) {
      setInMemoryCsrfToken(response.data.data.csrfToken);
    }
    return response.data;
  },

  async verifyMfa(code) {
    const response = await API.post('/auth/mfa/verify', { code });
    if (response.data?.data?.csrfToken) {
      setInMemoryCsrfToken(response.data.data.csrfToken);
    }
    return response.data;
  },

  async verifyRecoveryCode({ password, recoveryCode }) {
    const response = await API.post('/auth/mfa/recovery', { password, recoveryCode });
    if (response.data?.data?.csrfToken) {
      setInMemoryCsrfToken(response.data.data.csrfToken);
    }
    return response.data;
  },

  async regenerateMfaRecoveryCodes({ currentPassword, code, confirm }) {
    const response = await API.post('/auth/mfa/recovery/regenerate', {
      currentPassword,
      code,
      confirm,
    });
    return response.data;
  },

  async changeOwnerPassword({ currentPassword, newPassword, code }) {
    const response = await API.post('/auth/mfa/change-password', {
      currentPassword,
      newPassword,
      code,
    });
    return response.data;
  },

  async getPlatformSecurityStatus() {
    const response = await API.get('/platform/security/status');
    return response.data;
  },

  async registerCompanyAdmin(payload) {
    const response = await API.post('/auth/register/company-admin', payload);
    return response.data;
  },

  async registerStaff(payload) {
    const response = await API.post('/auth/register/staff', payload);
    return response.data;
  },

  async getAccountProfile() {
    const response = await API.get('/account/profile');
    return response.data;
  },

  async updateAccountProfile(payload) {
    const response = await API.patch('/account/profile', payload);
    return response.data;
  },

  async getAccountSettings() {
    const response = await API.get('/account/settings');
    return response.data;
  },

  async updateAccountSettings(payload) {
    const response = await API.patch('/account/settings', payload);
    return response.data;
  },

  async changeAccountPassword(payload) {
    const response = await API.post('/account/change-password', payload);
    return response.data;
  },

  async getCompanyConnectionId() {
    const response = await API.get('/company/connection-id');
    return response.data;
  },

  async generateCompanyConnectionId(payload = {}) {
    const response = await API.post('/company/connection-id/generate', payload);
    return response.data;
  },

  async rotateCompanyConnectionId(payload = {}) {
    const response = await API.post('/company/connection-id/rotate', payload);
    return response.data;
  },

  async revokeCompanyConnectionId() {
    const response = await API.post('/company/connection-id/revoke');
    return response.data;
  },

  async lookupCompanyConnectionId(connectionCode) {
    const response = await API.post('/connections/lookup', { connectionCode });
    return response.data;
  },

  async submitConnectionRequest({ connectionCode, message = '', idempotencyKey = '' }) {
    const response = await API.post(
      '/connections/requests',
      { connectionCode, message },
      idempotencyKey ? { headers: { 'Idempotency-Key': idempotencyKey } } : undefined
    );
    return response.data;
  },

  async listMyConnectionRequests() {
    const response = await API.get('/connections/requests');
    return response.data;
  },

  async cancelMyConnectionRequest(requestId) {
    const response = await API.post(`/connections/requests/${requestId}/cancel`);
    return response.data;
  },

  async listCompanyConnectionRequests({ status = 'pending', search = '', page = 1, limit = 10 } = {}) {
    const response = await API.get('/company/connection-requests', {
      params: { status, search, page, limit },
    });
    return response.data;
  },

  async getCompanyConnectionRequest(requestId) {
    const response = await API.get(`/company/connection-requests/${requestId}`);
    return response.data;
  },

  async approveCompanyConnectionRequest(requestId) {
    const response = await API.post(`/company/connection-requests/${requestId}/approve`, {});
    return response.data;
  },

  async rejectCompanyConnectionRequest(requestId, { reason = '' } = {}) {
    const response = await API.post(`/company/connection-requests/${requestId}/reject`, { reason });
    return response.data;
  },

  async listCompanyMembers({
    search = '',
    status = 'all',
    designation = '',
    sortBy = 'joinedAt',
    sortOrder = 'desc',
    page = 1,
    limit = 10,
  } = {}) {
    const response = await API.get('/company/members', {
      params: { search, status, designation, sortBy, sortOrder, page, limit },
    });
    return response.data;
  },

  async getCompanyMember(membershipId) {
    const response = await API.get(`/company/members/${membershipId}`);
    return response.data;
  },

  async updateCompanyMemberProfile(membershipId, { designation = '', department = '' }) {
    const response = await API.patch(`/company/members/${membershipId}/profile`, {
      designation,
      department,
    });
    return response.data;
  },

  async updateCompanyMemberPermissions(membershipId, { permissions, preset }) {
    const response = await API.put(`/company/members/${membershipId}/permissions`, {
      permissions,
      ...(preset ? { preset } : {}),
    });
    return response.data;
  },

  async suspendCompanyMember(membershipId, { reason }) {
    const response = await API.post(`/company/members/${membershipId}/suspend`, { reason });
    return response.data;
  },

  async reactivateCompanyMember(membershipId, { reason = '' } = {}) {
    const response = await API.post(`/company/members/${membershipId}/reactivate`, { reason });
    return response.data;
  },

  async removeCompanyMember(membershipId, { reason }) {
    const response = await API.post(`/company/members/${membershipId}/remove`, { reason });
    return response.data;
  },

  async getCompanyMemberHistory(membershipId) {
    const response = await API.get(`/company/members/${membershipId}/history`);
    return response.data;
  },

  async getMyStaffMembership() {
    const response = await API.get('/staff/membership');
    return response.data;
  },

  async leaveCompany({ currentPassword, reason = '' }) {
    const response = await API.post('/staff/membership/leave', { currentPassword, reason });
    return response.data;
  },

  async createCompanyOnboarding(payload, idempotencyKey) {
    const response = await API.post('/onboarding/company', payload, {
      headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined,
    });
    return response.data;
  },
};

export default authService;
