import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import authService from '@/services/authService';

const AuthContext = createContext();

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState(null);

  // Restore authenticated session via HttpOnly cookie on initial app render
  const initAuth = useCallback(async () => {
    try {
      const res = await authService.getMe();
      if (res.success && res.data?.user) {
        setUser(res.data.user);
      } else {
        setUser(null);
      }
    } catch {
      setUser(null);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    initAuth();
  }, [initAuth]);

  // Re-verify session if browser restores page from Back-Forward Cache (bfcache)
  useEffect(() => {
    const handlePageShow = (event) => {
      if (event.persisted) {
        initAuth();
      }
    };
    window.addEventListener('pageshow', handlePageShow);
    return () => window.removeEventListener('pageshow', handlePageShow);
  }, [initAuth]);

  // Listen for centralized 401 expiration events from Axios interceptor
  useEffect(() => {
    const handleAuthExpired = () => {
      setUser(null);
      setError('Your session has expired. Please sign in again.');
    };

    window.addEventListener('inventiq:auth-expired', handleAuthExpired);
    return () => window.removeEventListener('inventiq:auth-expired', handleAuthExpired);
  }, []);

  /**
   * User Login Handler (HttpOnly cookie session established by server)
   */
  const login = useCallback(async (email, password) => {
    setError(null);
    setActionLoading(true);
    try {
      const response = await authService.login({ email, password });
      if (response.success && response.data?.user) {
        const { user: userData } = response.data;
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
   * Admin Registration Handler (Admin creating a new account without switching session)
   */
  const register = useCallback(async (userData) => {
    setError(null);
    setActionLoading(true);
    try {
      const response = await authService.register(userData);
      if (response.success && response.data?.user) {
        return { success: true, user: response.data.user };
      }
      throw new Error(response.message || 'Registration failed');
    } catch (err) {
      const errorMessage = err.response?.data?.message || err.message || 'Registration failed';
      setError(errorMessage);
      return { success: false, message: errorMessage };
    } finally {
      setActionLoading(false);
    }
  }, []);

  /**
   * Logout Handler (revokes server-side session & clears HttpOnly cookies)
   */
  const logout = useCallback(async () => {
    await authService.logout();
    setUser(null);
    setError(null);
  }, []);

  const clearError = useCallback(() => setError(null), []);

  const value = useMemo(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isAdmin: user?.role === 'admin',
      isStaff: user?.role === 'staff',
      loading: authLoading,
      authLoading,
      actionLoading,
      error,
      setError,
      login,
      register,
      logout,
      clearError,
      refreshUser: initAuth,
    }),
    [user, authLoading, actionLoading, error, login, register, logout, clearError, initAuth]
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

export default AuthContext;
