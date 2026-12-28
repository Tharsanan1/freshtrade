import { createContext, useContext } from 'react';
import type { AuthConfig, User } from './types';

type AuthState = {
  user: User | null;
  authConfig: AuthConfig;
  loading: boolean;
  error: string | null;
};

export type AuthContextValue = AuthState & {
  devLogin: (userId: string) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
};

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
