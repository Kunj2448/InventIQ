import API from './api';

/**
 * Category API Service
 */
export const categoryService = {
  /**
   * Get paginated categories with search & filter params
   * @param {Object} params - { page, limit, search, status, sortBy, sortOrder }
   */
  async getCategories(params = {}) {
    const response = await API.get('/categories', { params });
    return response.data;
  },

  async getCategoryOptions(params = {}) {
    const response = await API.get('/categories/options', { params });
    return response.data;
  },

  /**
   * Get category by ID
   * @param {string} id
   */
  async getCategoryById(id) {
    const response = await API.get(`/categories/${id}`);
    return response.data;
  },

  /**
   * Create new category
   * @param {Object} categoryData - { categoryName, description, isActive }
   */
  async createCategory(categoryData) {
    const response = await API.post('/categories', categoryData);
    return response.data;
  },

  /**
   * Update existing category
   * @param {string} id
   * @param {Object} categoryData
   */
  async updateCategory(id, categoryData) {
    const response = await API.put(`/categories/${id}`, categoryData);
    return response.data;
  },

  /**
   * Delete category by ID
   * @param {string} id
   */
  async deleteCategory(id) {
    const response = await API.delete(`/categories/${id}`);
    return response.data;
  },
};

export default categoryService;
