import API from './api';

export const purchaseService = {
  async getPurchases(params = {}, signal) {
    const response = await API.get('/purchases', { params, signal });
    return response.data;
  },

  async getPurchaseById(id, signal) {
    const response = await API.get(`/purchases/${id}`, { signal });
    return response.data;
  },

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

  async updatePurchase(id, purchaseData) {
    const response = await API.put(`/purchases/${id}`, purchaseData);
    return response.data;
  },

  async recordPayment(id, paymentData) {
    const response = await API.post(`/purchases/${id}/payments`, paymentData);
    return response.data;
  },

  async cancelPurchase(id, reason) {
    const response = await API.post(`/purchases/${id}/cancel`, { reason });
    return response.data;
  },

  async exportCsv(params = {}) {
    const response = await API.get('/purchases/export', { params, responseType: 'blob' });
    return response.data;
  },

  async deletePurchase(id) {
    const response = await API.delete(`/purchases/${id}`);
    return response.data;
  },
};

export default purchaseService;
