import axios from 'axios';

const API = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api',
  timeout: 15000,
});

// Request Interceptor to attach JWT Token
API.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response Interceptor for centralized 401/403 handling
API.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const requestUrl = error.config?.url || '';

    // Clear stale session on 401 except for login attempts (which display inline errors)
    if (status === 401 && !requestUrl.includes('/auth/login')) {
      const hadToken = Boolean(localStorage.getItem('token'));
      localStorage.removeItem('token');
      if (hadToken) {
        window.dispatchEvent(new CustomEvent('inventiq:auth-expired'));
      }
    }

    return Promise.reject(error);
  }
);

export default API;
