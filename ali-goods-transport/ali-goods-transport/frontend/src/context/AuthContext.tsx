import React, { createContext, useContext, useEffect, useState } from 'react';
import { api } from '../lib/api';

export interface AuthUser {
  id: number;
  username: string;
  email?: string;
  fullName: string;
  role: 'ADMIN' | 'ACCOUNTANT' | 'MANAGER' | 'VIEWER';
}

export interface CompanySettings {
  companyName: string;
  logoPath?: string | null;
  address: string;
  phone: string;
  email?: string;
  currency: string;
  invoicePrefix: string;
  financialYearStart: string;
  financialYearEnd: string;
  autoBackupEnabled: boolean;
  lastBackupAt?: string | null;
}

interface AuthContextType {
  user: AuthUser | null;
  company: CompanySettings | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => void;
  refreshCompany: () => Promise<void>;
  canWrite: boolean;
  isAdmin: boolean;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(() => {
    const raw = localStorage.getItem('agt_user');
    return raw ? JSON.parse(raw) : null;
  });
  const [company, setCompany] = useState<CompanySettings | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshCompany = async () => {
    try {
      const { data } = await api.get('/settings');
      setCompany(data);
    } catch {
      // Ignore if unauthenticated
    }
  };

  useEffect(() => {
    const token = localStorage.getItem('agt_token');
    if (!token) {
      setLoading(false);
      return;
    }
    Promise.all([api.get('/auth/me'), api.get('/settings')])
      .then(([meRes, setRes]) => {
        setUser(meRes.data.user);
        localStorage.setItem('agt_user', JSON.stringify(meRes.data.user));
        setCompany(setRes.data);
      })
      .catch(() => {
        localStorage.removeItem('agt_token');
        localStorage.removeItem('agt_user');
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, []);

  const login = async (username: string, password: string) => {
    const { data } = await api.post('/auth/login', { username, password });
    localStorage.setItem('agt_token', data.token);
    localStorage.setItem('agt_user', JSON.stringify(data.user));
    setUser(data.user);
    await refreshCompany();
  };

  const logout = () => {
    localStorage.removeItem('agt_token');
    localStorage.removeItem('agt_user');
    setUser(null);
    setCompany(null);
  };

  const canWrite = Boolean(user && ['ADMIN', 'MANAGER', 'ACCOUNTANT'].includes(user.role));
  const isAdmin = user?.role === 'ADMIN';

  return (
    <AuthContext.Provider value={{ user, company, loading, login, logout, refreshCompany, canWrite, isAdmin }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
