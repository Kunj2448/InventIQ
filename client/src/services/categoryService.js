import API from './api';

/**
 * Category API Service
 */
export const categoryService = {
  async getCategories(params = {}, signal) {
    const response = await API.get('/categories', { params, signal });
    return response.data;
  },

  async getCategoryOptions(params = {}, signal) {
    const response = await API.get('/categories/options', { params, signal });
    return response.data;
  },

  async getCategoryById(id, params = {}, signal) {
    const response = await API.get(`/categories/${id}`, { params, signal });
    return response.data;
  },

  async createCategory(categoryData) {
    const response = await API.post('/categories', categoryData);
    return response.data;
  },

  async updateCategory(id, categoryData) {
    const response = await API.put(`/categories/${id}`, categoryData);
    return response.data;
  },

  async deleteCategory(id) {
    const response = await API.delete(`/categories/${id}`);
    return response.data;
  },
};

export default categoryService;
