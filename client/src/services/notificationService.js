import API from './api';

/**
 * Notifications & Inventory Alerts API Service
 */
export const notificationService = {
  /**
   * Fetch system notifications
   * @param {Object} params - { page, limit, type, priority, isRead, search }
   */
  async getNotifications(params = {}) {
    const response = await API.get('/notifications', { params });
    return response.data;
  },

  async getPersonalNotifications(params = {}) {
    const response = await API.get('/account/notifications', { params });
    return response.data;
  },

  async markPersonalAsRead(id) {
    const response = await API.put(`/account/notifications/${id}/read`);
    return response.data;
  },

  async markAllPersonalAsRead() {
    const response = await API.put('/account/notifications/read-all');
    return response.data;
  },

  async getPlatformNotifications(params = {}) {
    const response = await API.get('/platform/notifications', { params });
    return response.data;
  },

  async markPlatformAsRead(id) {
    const response = await API.put(`/platform/notifications/${id}/read`);
    return response.data;
  },

  async markAllPlatformAsRead() {
    const response = await API.put('/platform/notifications/read-all');
    return response.data;
  },

  /**
   * Fetch Low Stock & Out of Stock inventory alerts
   */
  async getLowStockAlerts() {
    const response = await API.get('/notifications/low-stock');
    return response.data;
  },

  /**
   * Mark single notification as read
   * @param {string} id
   */
  async markAsRead(id) {
    const response = await API.put(`/notifications/${id}/read`);
    return response.data;
  },

  /**
   * Mark all notifications as read
   */
  async markAllAsRead() {
    const response = await API.put('/notifications/read-all');
    return response.data;
  },

  /**
   * Delete single notification
   * @param {string} id
   */
  async deleteNotification(id) {
    const response = await API.delete(`/notifications/${id}`);
    return response.data;
  },

  /**
   * Clear all read notifications
   */
  async clearAllNotifications() {
    const response = await API.delete('/notifications/clear-all');
    return response.data;
  },
};

export default notificationService;
