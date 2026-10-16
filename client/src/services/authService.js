import API from './api';

/**
 * Authentication API Service
 */
export const authService = {
  /**
   * Authenticate user with credentials
   * @param {Object} credentials - { email, password }
   */
  async login(credentials) {
    const response = await API.post('/auth/login', credentials);
    return response.data;
  },

  /**
   * Register a new user account
   * @param {Object} userData - { fullName, email, password, phone, role }
   */
  async register(userData) {
    const response = await API.post('/auth/register', userData);
    return response.data;
  },

  /**
   * Logout current user session
   */
  async logout() {
    try {
      const response = await API.post('/auth/logout');
      return response.data;
    } catch {
      // Ignore network errors on logout
      return { success: true };
    }
  },

  /**
   * Fetch current authenticated user profile
   */
  async getMe() {
    const response = await API.get('/auth/me');
    return response.data;
  },
};

export default authService;
