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
};

export default authService;
