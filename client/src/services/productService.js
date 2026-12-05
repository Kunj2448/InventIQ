import API from './api';

/**
 * Product API Service
 */
export const productService = {
  async getProducts(params = {}, signal) {
    const response = await API.get('/products', { params, signal });
    return response.data;
  },

  async getProductById(id, signal) {
    const response = await API.get(`/products/${id}`, { signal });
    return response.data;
  },

  async createProduct(productData) {
    const response = await API.post('/products', productData);
    return response.data;
  },

  async updateProduct(id, productData) {
    const response = await API.put(`/products/${id}`, productData);
    return response.data;
  },

  async archiveProduct(id, forceArchiveWithStock = false) {
    const response = await API.patch(`/products/${id}/archive`, { forceArchiveWithStock });
    return response.data;
  },

  async restoreProduct(id) {
    const response = await API.patch(`/products/${id}/restore`);
    return response.data;
  },

  async bulkAction(payload) {
    const response = await API.post('/products/bulk', payload);
    return response.data;
  },

  async exportCsv(params = {}) {
    const response = await API.get('/products/export', {
      params,
      responseType: 'blob',
    });
    return response.data;
  },

  async deleteProduct(id) {
    const response = await API.delete(`/products/${id}`);
    return response.data;
  },
};

export default productService;
