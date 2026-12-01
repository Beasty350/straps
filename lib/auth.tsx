'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';

type UserRole = 'ADMIN' | 'COACH' | 'CLIENT';

interface User {
  id: string;
  email?: string | null;
  name: string;
  role: UserRole;
  age?: number | null;
  gender?: string | null;
  patient_id?: string | null;
  coach_id?: string | null;
  coach?: {
    id: string;
    name: string;
  } | null;
}

interface LoginResult {
  user: User | null;
  error?: string;
}

interface AuthContextType {
  user: User | null;
  login: (email: string, password?: string) => Promise<User | null>;
  // Same as login, but also returns the server's error message (e.g. "Account is suspended...")
  loginDetailed: (email: string, password?: string) => Promise<LoginResult>;
  logout: () => void;
  isLoading: boolean;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  login: async () => null,
  loginDetailed: async () => ({ user: null }),
  logout: () => {},
  isLoading: true,
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const storedUser = sessionStorage.getItem('straps_user');
    if (storedUser) {
      try {
        setUser(JSON.parse(storedUser));
      } catch {
        sessionStorage.removeItem('straps_user');
      }
    }
    setIsLoading(false);
  }, []);

  const loginDetailed = async (email: string, password?: string): Promise<LoginResult> => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });

      let data: any = null;
      try {
        data = await res.json();
      } catch {
        // non-JSON response, handled below
      }

      if (res.ok && data) {
        // Handle both wrapped { user: ... } and direct user object responses safely
        const loggedInUser = data.user || data;
        setUser(loggedInUser);
        sessionStorage.setItem('straps_user', JSON.stringify(loggedInUser));
        return { user: loggedInUser };
      }

      return { user: null, error: data?.error || 'Invalid credentials. Access Denied.' };
    } catch (error) {
      console.error('Login failed', error);
      return { user: null, error: 'Network error. Please try again.' };
    } finally {
      setIsLoading(false);
    }
  };

  const login = async (email: string, password?: string): Promise<User | null> => {
    const result = await loginDetailed(email, password);
    return result.user;
  };

  const logout = () => {
    setUser(null);
    sessionStorage.removeItem('straps_user');
    // The session lives in an HttpOnly cookie, so only the server can clear it
    fetch('/api/login', { method: 'DELETE' }).catch(() => {});
  };

  return (
    <AuthContext.Provider value={{ user, login, loginDetailed, logout, isLoading }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);