import API from './api';

/**
 * Purchase Order API Service
 */
export const purchaseService = {
  /**
   * Get paginated purchase orders with search & filter params
   * @param {Object} params - { page, limit, search, supplier, paymentStatus, sortBy, sortOrder }
   */
  async getPurchases(params = {}) {
    const response = await API.get('/purchases', { params });
    return response.data;
  },

  /**
   * Get detailed purchase invoice by ID
   * @param {string} id
   */
  async getPurchaseById(id) {
    const response = await API.get(`/purchases/${id}`);
    return response.data;
  },

  /**
   * Create new purchase order (Increases product stock automatically)
   * @param {Object} purchaseData - { invoiceNumber, supplier, purchaseDate, items, paymentStatus, notes }
   */
  async createPurchase(purchaseData) {
    const idempotencyKey =
      purchaseData?.idempotencyKey ||
      (typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `po-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`);

    const response = await API.post('/purchases', purchaseData, {
      headers: { 'Idempotency-Key': idempotencyKey },
    });
    return response.data;
  },

  /**
   * Update existing purchase order
   * @param {string} id
   * @param {Object} purchaseData
   */
  async updatePurchase(id, purchaseData) {
    const response = await API.put(`/purchases/${id}`, purchaseData);
    return response.data;
  },

  /**
   * Delete purchase order by ID (Reverses product stock addition)
   * @param {string} id
   */
  async deletePurchase(id) {
    const response = await API.delete(`/purchases/${id}`);
    return response.data;
  },
};

export default purchaseService;
