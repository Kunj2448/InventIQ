import API from './api';

/**
 * Supplier API Service
 */
export const supplierService = {
  /**
   * Get paginated suppliers with search & filter params
   * @param {Object} params - { page, limit, search, status, sortBy, sortOrder }
   */
  async getSuppliers(params = {}) {
    const response = await API.get('/suppliers', { params });
    return response.data;
  },

  async getSupplierOptions(params = {}) {
    const response = await API.get('/suppliers/options', { params });
    return response.data;
  },

  /**
   * Get detailed supplier profile by ID
   * @param {string} id
   */
  async getSupplierById(id) {
    const response = await API.get(`/suppliers/${id}`);
    return response.data;
  },

  /**
   * Create new supplier profile
   * @param {Object} supplierData
   */
  async createSupplier(supplierData) {
    const response = await API.post('/suppliers', supplierData);
    return response.data;
  },

  /**
   * Update existing supplier profile
   * @param {string} id
   * @param {Object} supplierData
   */
  async updateSupplier(id, supplierData) {
    const response = await API.put(`/suppliers/${id}`, supplierData);
    return response.data;
  },

  /**
   * Delete supplier profile by ID
   * @param {string} id
   */
  async deleteSupplier(id) {
    const response = await API.delete(`/suppliers/${id}`);
    return response.data;
  },
};

export default supplierService;
