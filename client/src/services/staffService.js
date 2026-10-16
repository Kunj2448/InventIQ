import API from './api';

/**
 * Staff Management API Service
 */
export const staffService = {
  /**
   * Get paginated staff accounts with search & filter params
   * @param {Object} params - { page, limit, search, role, status, sortBy, sortOrder }
   */
  async getStaffList(params = {}) {
    const response = await API.get('/staff', { params });
    return response.data;
  },

  /**
   * Get detailed staff profile & activity log by ID
   * @param {string} id
   */
  async getStaffById(id) {
    const response = await API.get(`/staff/${id}`);
    return response.data;
  },

  /**
   * Create new staff user account
   * @param {Object} staffData - { fullName, email, password, phone, role, employeeId, isActive }
   */
  async createStaff(staffData) {
    const response = await API.post('/staff', staffData);
    return response.data;
  },

  /**
   * Update existing staff profile
   * @param {string} id
   * @param {Object} staffData
   */
  async updateStaff(id, staffData) {
    const response = await API.put(`/staff/${id}`, staffData);
    return response.data;
  },

  /**
   * Reset staff user password
   * @param {string} id
   * @param {string} newPassword
   */
  async resetStaffPassword(id, newPassword) {
    const response = await API.put(`/staff/${id}/reset-password`, { newPassword });
    return response.data;
  },

  /**
   * Toggle staff status (Active / Inactive)
   * @param {string} id
   */
  async toggleStaffStatus(id) {
    const response = await API.put(`/staff/${id}/toggle-status`);
    return response.data;
  },

  /**
   * Delete staff user account
   * @param {string} id
   */
  async deleteStaff(id) {
    const response = await API.delete(`/staff/${id}`);
    return response.data;
  },
};

export default staffService;
