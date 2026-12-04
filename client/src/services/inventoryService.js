import API from './api';

export const inventoryService = {
  async getLedger(params = {}) {
    const response = await API.get('/inventory/ledger', { params });
    return response.data;
  },
};

export default inventoryService;
