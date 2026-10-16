import API from './api';

/**
 * Activity Log API Service
 */
export const activityLogService = {
  /**
   * Fetch activity logs with search & filter params
   * @param {Object} params - { page, limit, module, action, search, user }
   */
  async getActivityLogs(params = {}) {
    const response = await API.get('/activity-logs', { params });
    return response.data;
  },
};

export default activityLogService;
