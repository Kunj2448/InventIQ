import API from './api';

export const saleService = {
  async getSales(params = {}, signal) {
    const response = await API.get('/sales', { params, signal });
    return response.data;
  },

  async getSaleById(id, signal) {
    const response = await API.get(`/sales/${id}`, { signal });
    return response.data;
  },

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

  async updateSale(id, saleData) {
    const response = await API.put(`/sales/${id}`, saleData);
    return response.data;
  },

  async recordPayment(id, paymentData) {
    const response = await API.post(`/sales/${id}/payments`, paymentData);
    return response.data;
  },

  async cancelSale(id, reason) {
    const response = await API.post(`/sales/${id}/cancel`, { reason });
    return response.data;
  },

  async exportCsv(params = {}) {
    const response = await API.get('/sales/export', { params, responseType: 'blob' });
    return response.data;
  },

  async deleteSale(id) {
    const response = await API.delete(`/sales/${id}`);
    return response.data;
  },
};

export default saleService;
