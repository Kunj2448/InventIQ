import API from './api';

/**
 * Reports & Analytics API Service
 */
export const reportService = {
  /**
   * Fetch Sales Audit Report
   * @param {Object} params - { datePreset, startDate, endDate, paymentMethod, paymentStatus }
   */
  async getSalesReport(params = {}) {
    const response = await API.get('/reports/sales', { params });
    return response.data;
  },

  /**
   * Fetch Purchase Orders Report
   * @param {Object} params - { datePreset, startDate, endDate, supplier, paymentStatus }
   */
  async getPurchaseReport(params = {}) {
    const response = await API.get('/reports/purchases', { params });
    return response.data;
  },

  /**
   * Fetch Inventory Valuation & Stock Report
   * @param {Object} params - { category, supplier, stockStatus }
   */
  async getInventoryReport(params = {}) {
    const response = await API.get('/reports/inventory', { params });
    return response.data;
  },

  /**
   * Fetch Profit & Loss Financial Report
   * @param {Object} params - { datePreset, startDate, endDate }
   */
  async getProfitReport(params = {}) {
    const response = await API.get('/reports/profit', { params });
    return response.data;
  },

  /**
   * Fetch Product Performance Report (Best Sellers vs Slow Moving)
   * @param {Object} params - { datePreset, startDate, endDate }
   */
  async getProductPerformanceReport(params = {}) {
    const response = await API.get('/reports/product-performance', { params });
    return response.data;
  },

  /**
   * Fetch Supplier Vendor Audit Report
   */
  async getSupplierReport() {
    const response = await API.get('/reports/supplier-performance');
    return response.data;
  },

  /**
   * Trigger Direct CSV / Excel Download
   * @param {string} reportType - 'sales' | 'purchases' | 'inventory' | 'profit' | 'product' | 'supplier'
   * @param {string} format - 'csv' | 'excel'
   */
  async exportReport(reportType = 'sales', format = 'csv', filters = {}) {
    const response = await API.get('/reports/export', {
      params: { reportType, format, ...filters },
      responseType: 'blob',
    });
    return response;
  },
};

export default reportService;
