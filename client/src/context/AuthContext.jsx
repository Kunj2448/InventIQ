import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import authService from '@/services/authService';

export const ACCESS_STATES = Object.freeze({
  ACCOUNT_DISABLED: 'ACCOUNT_DISABLED',
  EMAIL_VERIFICATION_REQUIRED: 'EMAIL_VERIFICATION_REQUIRED',
  MFA_ENROLLMENT_REQUIRED: 'MFA_ENROLLMENT_REQUIRED',
  MFA_VERIFICATION_REQUIRED: 'MFA_VERIFICATION_REQUIRED',
  PLATFORM_READY: 'PLATFORM_READY',
  COMPANY_ONBOARDING_REQUIRED: 'COMPANY_ONBOARDING_REQUIRED',
  COMPANY_CONNECTION_REQUIRED: 'COMPANY_CONNECTION_REQUIRED',
  CONNECTION_PENDING: 'CONNECTION_PENDING',
  COMPANY_SUSPENDED: 'COMPANY_SUSPENDED',
  MEMBERSHIP_SUSPENDED: 'MEMBERSHIP_SUSPENDED',
  COMPANY_ADMIN_READY: 'COMPANY_ADMIN_READY',
  STAFF_READY: 'STAFF_READY',
});

export function resolveDefaultRouteForAccessState(accessState) {
  switch (accessState) {
    case ACCESS_STATES.EMAIL_VERIFICATION_REQUIRED:
      return '/verify-email';
    case ACCESS_STATES.MFA_ENROLLMENT_REQUIRED:
      return '/mfa/setup';
    case ACCESS_STATES.MFA_VERIFICATION_REQUIRED:
      return '/mfa/verify';
    case ACCESS_STATES.PLATFORM_READY:
      return '/platform';
    case ACCESS_STATES.COMPANY_ONBOARDING_REQUIRED:
      return '/onboarding/company';
    case ACCESS_STATES.COMPANY_CONNECTION_REQUIRED:
    case ACCESS_STATES.CONNECTION_PENDING:
      return '/staff/connect';
    case ACCESS_STATES.COMPANY_SUSPENDED:
    case ACCESS_STATES.MEMBERSHIP_SUSPENDED:
    case ACCESS_STATES.ACCOUNT_DISABLED:
      return '/workspace-status';
    case ACCESS_STATES.COMPANY_ADMIN_READY:
      return '/dashboard';
    case ACCESS_STATES.STAFF_READY:
      return '/dashboard';
    default:
      return '/dashboard';
  }
}

export function sanitizeReturnUrl(returnUrl) {
  if (!returnUrl || typeof returnUrl !== 'string') return null;
  const trimmed = returnUrl.trim();
  if (!/^\/(?!\/)[^\r\n]*$/.test(trimmed)) return null;
  const blockedPrefixes = ['/login', '/register', '/forgot-password', '/reset-password'];
  if (blockedPrefixes.some((prefix) => trimmed === prefix || trimmed.startsWith(`${prefix}/`) || trimmed.startsWith(`${prefix}?`))) {
    return null;
  }
  return trimmed;
}

export function resolvePostAuthDestination(accessState, returnUrl = null) {
  const readyStates = [
    ACCESS_STATES.COMPANY_ADMIN_READY,
    ACCESS_STATES.STAFF_READY,
    ACCESS_STATES.PLATFORM_READY,
  ];
  if (readyStates.includes(accessState)) {
    const safe = sanitizeReturnUrl(returnUrl);
    if (safe) return safe;
  }
  return resolveDefaultRouteForAccessState(accessState);
}

function normalizeAuthPayload(data = {}) {
  const userData = data.user || null;
  if (!userData) {
    return { user: null, accessState: null, workspace: null, membershipContext: null, permissions: [] };
  }
  // Support both full v3.0 payload (explicit accessState) and legacy unit-test mocks
  const accessState =
    data.accessState ||
    (userData.role === 'admin' ? ACCESS_STATES.COMPANY_ADMIN_READY : ACCESS_STATES.STAFF_READY);

  return {
    user: userData,
    accessState,
    workspace: data.workspace || null,
    membershipContext: data.membershipContext || null,
    permissions: Array.isArray(data.permissions) ? data.permissions : [],
  };
}

const AuthContext = createContext();

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [accessState, setAccessState] = useState(null);
  const [workspace, setWorkspace] = useState(null);
  const [membershipContext, setMembershipContext] = useState(null);
  const [permissions, setPermissions] = useState([]);
  const [authLoading, setAuthLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState(null);
  const initInFlightRef = useRef(true);

  const applyAuthData = useCallback((data) => {
    const normalized = normalizeAuthPayload(data);
    setUser(normalized.user);
    setAccessState(normalized.accessState);
    setWorkspace(normalized.workspace);
    setMembershipContext(normalized.membershipContext);
    setPermissions(normalized.permissions);
    return normalized;
  }, []);

  const clearAuthData = useCallback(() => {
    setUser(null);
    setAccessState(null);
    setWorkspace(null);
    setMembershipContext(null);
    setPermissions([]);
  }, []);

  const initAuth = useCallback(async () => {
    initInFlightRef.current = true;
    try {
      const res = await authService.getMe();
      if (res.success && res.data?.user) {
        applyAuthData(res.data);
      } else {
        clearAuthData();
      }
    } catch {
      clearAuthData();
    } finally {
      initInFlightRef.current = false;
      setAuthLoading(false);
    }
  }, [applyAuthData, clearAuthData]);

  useEffect(() => {
    initAuth();
  }, [initAuth]);

  useEffect(() => {
    const handlePageShow = (event) => {
      if (event.persisted) {
        initAuth();
      }
    };
    window.addEventListener('pageshow', handlePageShow);
    return () => window.removeEventListener('pageshow', handlePageShow);
  }, [initAuth]);

  useEffect(() => {
    const handleAuthExpired = () => {
      clearAuthData();
      if (!initInFlightRef.current) {
        setError('Your session has expired. Please sign in again.');
      }
    };

    window.addEventListener('inventiq:auth-expired', handleAuthExpired);
    return () => window.removeEventListener('inventiq:auth-expired', handleAuthExpired);
  }, [clearAuthData]);

  const login = useCallback(
    async (email, password) => {
      setError(null);
      setActionLoading(true);
      try {
        const response = await authService.login({ email, password });
        if (response.success && response.data?.user) {
          const normalized = applyAuthData(response.data);
          return {
            success: true,
            user: normalized.user,
            accessState: normalized.accessState,
            workspace: normalized.workspace,
            permissions: normalized.permissions,
          };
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
    },
    [applyAuthData]
  );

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

  const logout = useCallback(async () => {
    await authService.logout();
    clearAuthData();
    setError(null);
  }, [clearAuthData]);

  const logoutAll = useCallback(async () => {
    await authService.logoutAll();
    clearAuthData();
    setError(null);
  }, [clearAuthData]);

  const clearError = useCallback(() => setError(null), []);

  const hasPermission = useCallback(
    (perm) => permissions.includes(perm),
    [permissions]
  );

  const value = useMemo(
    () => ({
      user,
      accessState,
      workspace,
      membershipContext,
      permissions,
      defaultRoute: resolveDefaultRouteForAccessState(accessState),
      isAuthenticated: Boolean(user),
      isAdmin:
        accessState === ACCESS_STATES.COMPANY_ADMIN_READY ||
        workspace?.companyRole === 'company_admin' ||
        (!workspace && !user?.accountType && user?.platformRole !== 'super_admin' && user?.role === 'admin'),
      isStaff:
        accessState === ACCESS_STATES.STAFF_READY ||
        workspace?.companyRole === 'staff' ||
        (!workspace && !user?.accountType && user?.platformRole !== 'super_admin' && user?.role === 'staff'),
      isSuperAdmin: user?.platformRole === 'super_admin' && accessState === ACCESS_STATES.PLATFORM_READY,
      hasPermission,
      loading: authLoading,
      authLoading,
      actionLoading,
      error,
      setError,
      login,
      register,
      logout,
      logoutAll,
      clearError,
      refreshUser: initAuth,
      completeMfaAuth: applyAuthData,
    }),
    [
      user,
      accessState,
      workspace,
      membershipContext,
      permissions,
      hasPermission,
      authLoading,
      actionLoading,
      error,
      login,
      register,
      logout,
      logoutAll,
      clearError,
      initAuth,
      applyAuthData,
    ]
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
