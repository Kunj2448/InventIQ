import api from './api';

const platformService = {
  getMe: async (signal) => {
    const res = await api.get('/platform/me', { signal });
    return res.data;
  },
  updateProfile: async (payload) => {
    const res = await api.put('/platform/profile', payload);
    return res.data;
  },
  getSecurityStatus: async (signal) => {
    const res = await api.get('/platform/security/status', { signal });
    return res.data;
  },
  getDashboard: async (range = '30d', signal) => {
    const res = await api.get('/platform/dashboard', { params: { range }, signal });
    return res.data;
  },
  getCompanies: async (params = {}, signal) => {
    const res = await api.get('/platform/companies', { params, signal });
    return res.data;
  },
  getCompanyById: async (companyId, signal) => {
    const res = await api.get(`/platform/companies/${companyId}`, { signal });
    return res.data;
  },
  suspendCompany: async (companyId, reason, extra = {}) => {
    const res = await api.post(`/platform/companies/${companyId}/suspend`, { reason, ...extra });
    return res.data;
  },
  reactivateCompany: async (companyId, reason = '') => {
    const res = await api.post(`/platform/companies/${companyId}/reactivate`, { reason });
    return res.data;
  },
  getUsers: async (params = {}, signal) => {
    const res = await api.get('/platform/users', { params, signal });
    return res.data;
  },
  getUserById: async (userId, signal) => {
    const res = await api.get(`/platform/users/${userId}`, { signal });
    return res.data;
  },
  suspendUser: async (userId, reason) => {
    const res = await api.post(`/platform/users/${userId}/suspend`, { reason });
    return res.data;
  },
  reactivateUser: async (userId, reason = '') => {
    const res = await api.post(`/platform/users/${userId}/reactivate`, { reason });
    return res.data;
  },
  revokeUserSessions: async (userId, reason = '') => {
    const res = await api.post(`/platform/users/${userId}/revoke-sessions`, { reason });
    return res.data;
  },
  getMemberships: async (params = {}, signal) => {
    const res = await api.get('/platform/memberships', { params, signal });
    return res.data;
  },
  getAnalytics: async (range = '30d', signal) => {
    const res = await api.get('/platform/analytics', { params: { range }, signal });
    return res.data;
  },
  getSystemHealth: async (signal) => {
    const res = await api.get('/platform/system-health', { signal });
    return res.data;
  },
  getSecurityEvents: async (params = {}, signal) => {
    const res = await api.get('/platform/security-events', { params, signal });
    return res.data;
  },
  getSessions: async (params = {}, signal) => {
    const res = await api.get('/platform/sessions', { params, signal });
    return res.data;
  },
  revokeSession: async (sessionId, payload = {}) => {
    const res = await api.post(`/platform/sessions/${sessionId}/revoke`, payload);
    return res.data;
  },
  revokeSessionsBulk: async (payload) => {
    const res = await api.post('/platform/sessions/revoke-bulk', payload);
    return res.data;
  },
  getAuditLogs: async (params = {}, signal) => {
    const res = await api.get('/platform/audit-logs', { params, signal });
    return res.data;
  },
  getSettings: async (signal) => {
    const res = await api.get('/platform/settings', { signal });
    return res.data;
  },
  updateSettings: async (payload) => {
    const res = await api.put('/platform/settings', payload);
    return res.data;
  },
  publishAnnouncement: async (payload) => {
    const res = await api.post('/platform/announcements', payload);
    return res.data;
  },
};

export default platformService;
