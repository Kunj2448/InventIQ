import API from './api';

/**
 * Supplier API Service
 */
export const supplierService = {
  async getSuppliers(params = {}, signal) {
    const response = await API.get('/suppliers', { params, signal });
    return response.data;
  },

  async getSupplierOptions(params = {}, signal) {
    const response = await API.get('/suppliers/options', { params, signal });
    return response.data;
  },

  async getSupplierById(id, params = {}, signal) {
    const response = await API.get(`/suppliers/${id}`, { params, signal });
    return response.data;
  },

  async createSupplier(supplierData) {
    const response = await API.post('/suppliers', supplierData);
    return response.data;
  },

  async updateSupplier(id, supplierData) {
    const response = await API.put(`/suppliers/${id}`, supplierData);
    return response.data;
  },

  async deleteSupplier(id) {
    const response = await API.delete(`/suppliers/${id}`);
    return response.data;
  },
};

export default supplierService;
