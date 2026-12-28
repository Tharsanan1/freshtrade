import { useState, useEffect, useCallback, type ReactNode } from 'react';
import type { User } from './types';
import * as api from './api';
import { AuthContext } from './auth-context';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authConfig, setAuthConfig] = useState({
    google_enabled: false,
    dev_auth_enabled: false,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const [configRes, sessionRes] = await Promise.all([
        api.getAuthConfig(),
        api.getSession().catch(() => ({ data: null })),
      ]);
      if (configRes?.data) {
        setAuthConfig(configRes.data);
      }
      setUser(sessionRes?.data ?? null);
      setError(null);
    } catch {
      setUser(null);
      setError(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const devLogin = useCallback(async (userId: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.devLogin(userId);
      setUser(res.data);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Login failed';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  const handleLogout = useCallback(async () => {
    setLoading(true);
    try {
      await api.logout();
      setUser(null);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, authConfig, loading, error, devLogin, logout: handleLogout, refresh }}
    >
      {children}
    </AuthContext.Provider>
  );
}
