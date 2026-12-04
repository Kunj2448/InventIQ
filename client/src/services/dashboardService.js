import API from './api';

export const dashboardService = {
  async getSummary(params = {}, signal) {
    const response = await API.get('/dashboard/summary', { params, signal });
    return response.data;
  },
};

export default dashboardService;
