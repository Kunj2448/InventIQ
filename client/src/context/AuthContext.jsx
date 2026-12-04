import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import authService from '@/services/authService';

const AuthContext = createContext();

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => localStorage.getItem('token') || null);
  const [authLoading, setAuthLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState(null);

  // Restore authenticated session on initial app render
  const initAuth = useCallback(async () => {
    const storedToken = localStorage.getItem('token');
    if (!storedToken) {
      setUser(null);
      setToken(null);
      setAuthLoading(false);
      return;
    }

    try {
      const res = await authService.getMe();
      if (res.success && res.data?.user) {
        setUser(res.data.user);
        setToken(storedToken);
      } else {
        localStorage.removeItem('token');
        setUser(null);
        setToken(null);
      }
    } catch (err) {
      localStorage.removeItem('token');
      setUser(null);
      setToken(null);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    initAuth();
  }, [initAuth]);

  // Listen for centralized 401 expiration events from Axios interceptor
  useEffect(() => {
    const handleAuthExpired = () => {
      localStorage.removeItem('token');
      setUser(null);
      setToken(null);
      setError('Your session has expired. Please sign in again.');
    };

    window.addEventListener('inventiq:auth-expired', handleAuthExpired);
    return () => window.removeEventListener('inventiq:auth-expired', handleAuthExpired);
  }, []);

  /**
   * User Login Handler
   */
  const login = useCallback(async (email, password) => {
    setError(null);
    setActionLoading(true);
    try {
      const response = await authService.login({ email, password });
      if (response.success && response.data) {
        const { user: userData, token: jwtToken } = response.data;
        localStorage.setItem('token', jwtToken);
        setToken(jwtToken);
        setUser(userData);
        return { success: true, user: userData };
      }
      throw new Error(response.message || 'Login failed');
    } catch (err) {
      let errorMessage = err.response?.data?.message || err.message || 'Authentication failed';
      if (err.code === 'ERR_NETWORK' || err.message === 'Network Error' || err.code === 'ECONNABORTED') {
        errorMessage = 'Unable to reach the server. Please check your connection and try again.';
      }
      setError(errorMessage);
      return { success: false, message: errorMessage };
    } finally {
      setActionLoading(false);
    }
  }, []);

  /**
   * Admin Registration Handler (Admin creating a new account)
   */
  const register = useCallback(async (userData) => {
    setError(null);
    setActionLoading(true);
    try {
      const response = await authService.register(userData);
      if (response.success && response.data) {
        const { user: newUser, token: jwtToken } = response.data;
        if (!localStorage.getItem('token') && jwtToken) {
          localStorage.setItem('token', jwtToken);
          setToken(jwtToken);
          setUser(newUser);
        }
        return { success: true, user: newUser };
      }
      throw new Error(response.message || 'Registration failed');
    } catch (err) {
      let errorMessage = err.response?.data?.message || err.message || 'Registration failed';
      if (err.code === 'ERR_NETWORK' || err.message === 'Network Error' || err.code === 'ECONNABORTED') {
        errorMessage = 'Unable to reach the server. Please check your connection and try again.';
      }
      setError(errorMessage);
      return { success: false, message: errorMessage };
    } finally {
      setActionLoading(false);
    }
  }, []);

  /**
   * Logout Handler
   */
  const logout = useCallback(async () => {
    setActionLoading(true);
    try {
      await authService.logout();
    } catch {
      // Proceed with local session teardown even if network logout fails
    } finally {
      localStorage.removeItem('token');
      setUser(null);
      setToken(null);
      setError(null);
      setActionLoading(false);
    }
  }, []);

  const value = useMemo(
    () => ({
      user,
      token,
      loading: authLoading,
      actionLoading,
      error,
      setError,
      login,
      register,
      logout,
      isAuthenticated: Boolean(user),
      isAdmin: user?.role === 'admin',
      isStaff: user?.role === 'staff',
    }),
    [user, token, authLoading, actionLoading, error, login, register, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
