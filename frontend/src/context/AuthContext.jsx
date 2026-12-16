import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { authApi } from '../api/auth.api';
import { refreshAccessToken, setActiveBusinessHeader, setAuthTokens } from '../api/client';

const AuthContext = createContext(null);

export const ROLE_DASHBOARD_PATHS = {
  super_admin: '/admin/dashboard',
  manufacturer: '/manufacturer/dashboard',
  retailer: '/retailer/dashboard',
  service_center: '/service-center/dashboard',
  customer: '/customer/dashboard',
};

export function getDashboardPathForRole(role) {
  return ROLE_DASHBOARD_PATHS[role] || '/customer/dashboard';
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [memberships, setMemberships] = useState([]);
  const [activeBusiness, setActiveBusiness] = useState(null);
  const [initializing, setInitializing] = useState(true);

  const applySession = useCallback((sessionData) => {
    const nextUser = sessionData?.user || null;
    const nextMemberships = sessionData?.memberships || [];
    const nextBusiness = sessionData?.activeBusiness || nextMemberships[0]?.business || null;

    setAuthTokens({
      token: sessionData?.accessToken || null,
      businessId: nextBusiness?.id || null,
    });

    setUser(nextUser);
    setMemberships(nextMemberships);
    setActiveBusiness(nextBusiness);
  }, []);

  const clearSession = useCallback(() => {
    setAuthTokens({ token: null, businessId: null });
    setUser(null);
    setMemberships([]);
    setActiveBusiness(null);
  }, []);

  useEffect(() => {
    let mounted = true;
    async function restoreSession() {
      try {
        const data = await refreshAccessToken();
        if (mounted) {
          applySession(data);
        }
      } catch {
        if (mounted) {
          clearSession();
        }
      } finally {
        if (mounted) {
          setInitializing(false);
        }
      }
    }
    restoreSession();
    function handleSessionExpired() {
      if (mounted) {
        clearSession();
      }
    }
    window.addEventListener('cb:session-expired', handleSessionExpired);
    return () => {
      mounted = false;
      window.removeEventListener('cb:session-expired', handleSessionExpired);
    };
  }, [applySession, clearSession]);

  const login = useCallback(
    async (credentials) => {
      const response = await authApi.login(credentials);
      applySession(response.data);
      return response.data;
    },
    [applySession]
  );

  const register = useCallback(
    async (payload) => {
      const response = await authApi.register(payload);
      applySession(response.data);
      return response.data;
    },
    [applySession]
  );

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      clearSession();
    }
  }, [clearSession]);

  const refreshProfile = useCallback(async () => {
    const response = await authApi.me();
    const { user: u, memberships: m, activeBusiness: b } = response.data;
    setUser(u);
    setMemberships(m || []);
    const nextBusiness = b || null;
    setActiveBusiness(nextBusiness);
    setActiveBusinessHeader(nextBusiness?.id || null);
    return response.data;
  }, []);

  const switchBusiness = useCallback(
    (businessId) => {
      const found = memberships.find((m) => m.businessId === businessId);
      if (found?.business) {
        setActiveBusiness(found.business);
        setActiveBusinessHeader(found.business.id);
      }
    },
    [memberships]
  );

  const value = useMemo(
    () => ({
      user,
      memberships,
      activeBusiness,
      initializing,
      isAuthenticated: Boolean(user),
      login,
      register,
      logout,
      refreshProfile,
      switchBusiness,
    }),
    [user, memberships, activeBusiness, initializing, login, register, logout, refreshProfile, switchBusiness]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }
  return ctx;
}
