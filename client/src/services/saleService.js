import API from './api';

/**
 * Sales Transaction API Service
 */
export const saleService = {
  /**
   * Get paginated sales transactions with search & filter params
   * @param {Object} params - { page, limit, search, paymentMethod, paymentStatus, sortBy, sortOrder }
   */
  async getSales(params = {}) {
    const response = await API.get('/sales', { params });
    return response.data;
  },

  /**
   * Get detailed sale invoice by ID
   * @param {string} id
   */
  async getSaleById(id) {
    const response = await API.get(`/sales/${id}`);
    return response.data;
  },

  /**
   * Create new sale transaction (Automatically reduces product stock)
   * @param {Object} saleData - { invoiceNumber, saleDate, items, paymentMethod, paymentStatus, notes }
   */
  async createSale(saleData) {
    const idempotencyKey =
      saleData?.idempotencyKey ||
      (typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `sale-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`);

    const response = await API.post('/sales', saleData, {
      headers: { 'Idempotency-Key': idempotencyKey },
    });
    return response.data;
  },

  /**
   * Update existing sale invoice
   * @param {string} id
   * @param {Object} saleData
   */
  async updateSale(id, saleData) {
    const response = await API.put(`/sales/${id}`, saleData);
    return response.data;
  },

  /**
   * Delete sale invoice by ID (Restores product stock)
   * @param {string} id
   */
  async deleteSale(id) {
    const response = await API.delete(`/sales/${id}`);
    return response.data;
  },
};

export default saleService;
