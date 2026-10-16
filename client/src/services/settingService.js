import API from './api';

/**
 * Global Settings API Service
 */
export const settingService = {
  /**
   * Fetch system settings
   */
  async getSettings() {
    const response = await API.get('/settings');
    return response.data;
  },

  /**
   * Update Business Profile details
   * @param {Object} profileData
   */
  async updateBusinessProfile(profileData) {
    const response = await API.put('/settings/business-profile', profileData);
    return response.data;
  },

  /**
   * Update Invoice Settings
   * @param {Object} invoiceData
   */
  async updateInvoiceSettings(invoiceData) {
    const response = await API.put('/settings/invoice', invoiceData);
    return response.data;
  },

  /**
   * Update System Preferences
   * @param {Object} preferencesData
   */
  async updatePreferences(preferencesData) {
    const response = await API.put('/settings/preferences', preferencesData);
    return response.data;
  },

  /**
   * Update Security Policies
   * @param {Object} securityData
   */
  async updateSecuritySettings(securityData) {
    const response = await API.put('/settings/security-policies', securityData);
    return response.data;
  },

  /**
   * Change Admin Password
   * @param {Object} passwordData - { currentPassword, newPassword }
   */
  async changeAdminPassword(passwordData) {
    const response = await API.put('/settings/change-password', passwordData);
    return response.data;
  },
};

export default settingService;
