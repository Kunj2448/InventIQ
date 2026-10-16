import API from './api';

/**
 * Product API Service
 */
export const productService = {
  /**
   * Get paginated products with search & filter params
   * @param {Object} params - { page, limit, search, category, supplier, status, sortBy, sortOrder }
   */
  async getProducts(params = {}) {
    const response = await API.get('/products', { params });
    return response.data;
  },

  /**
   * Get product by ID
   * @param {string} id
   */
  async getProductById(id) {
    const response = await API.get(`/products/${id}`);
    return response.data;
  },

  /**
   * Create new product
   * @param {Object} productData
   */
  async createProduct(productData) {
    const response = await API.post('/products', productData);
    return response.data;
  },

  /**
   * Update existing product
   * @param {string} id
   * @param {Object} productData
   */
  async updateProduct(id, productData) {
    const response = await API.put(`/products/${id}`, productData);
    return response.data;
  },

  /**
   * Delete product by ID
   * @param {string} id
   */
  async deleteProduct(id) {
    const response = await API.delete(`/products/${id}`);
    return response.data;
  },
};

export default productService;
