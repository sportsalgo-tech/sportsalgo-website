import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
} from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AdminUser, AuthSession } from '@/types';
declare global {
  interface Window {
    SA: {
      enabled: boolean;
      getSession(): Promise<{ access_token: string } | null>;
      oauth(target: string): Promise<void>;
      logout(): Promise<void>;
    };
  }
}
interface AuthContextType extends AuthSession {
  signInWithGoogle: () => Promise<boolean>;
  signInWithGoogleRedirect: () => Promise<void>;
  logout: () => Promise<void>;
  getIdToken: () => Promise<string | null>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<AdminUser | null>(null);
  const [isLoading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const isConfigured = !!window.SA?.enabled;
  const getIdToken = useCallback(
    async () =>
      window.SA?.enabled && typeof window.SA.getSession === 'function'
        ? (await window.SA.getSession())?.access_token || null
        : null,
    []
  );
  useEffect(() => {
    let active = true;
    async function verify() {
      const token = await getIdToken();
      if (!token) return;
      const res = await fetch('/api/admin/auth/verify', {
        headers: { Authorization: 'Bearer ' + token },
      });
      const json = await res.json();
      if (!res.ok || !json.success)
        throw new Error(json.error || 'Administrator access denied.');
      if (active) setUser(json.data.user);
    }
    verify()
      .catch((e) => {
        if (active) {
          queryClient.clear();
          setAuthError(e.message);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [getIdToken, queryClient]);
  const signInWithGoogleRedirect = async () => {
    try {
      if (!window.SA?.enabled || typeof window.SA.oauth !== 'function') {
        setAuthError('Google sign-in unavailable. Please try again.');
        return;
      }
      await window.SA.oauth('/admin/');
    } catch (e) {
      setAuthError('Google sign-in unavailable. Please try again.');
    }
  };
  const signInWithGoogle = async () => {
    await signInWithGoogleRedirect();
    return false;
  };
  const logout = async () => {
    try {
      const token = await getIdToken();
      if (token && 'serviceWorker' in navigator && 'PushManager' in window) {
        const reg = await navigator.serviceWorker.getRegistration('/admin/');
        const sub = await reg?.pushManager.getSubscription();
        if (sub?.endpoint) {
          await fetch('/api/admin/push/subscribe', {
            method: 'DELETE',
            headers: {
              Authorization: 'Bearer ' + token,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ endpoint: sub.endpoint }),
          }).catch(() => {});
          await sub.unsubscribe().catch(() => {});
        }
      }
    } catch {
      // Best-effort device cleanup on logout
    }
    setUser(null);
    queryClient.clear();
    if (typeof window.SA?.logout === 'function') {
      await window.SA.logout();
    }
  };
  const clearAuthError = () => setAuthError(null);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        isLoading,
        isConfigured,
        authError,
        signInWithGoogle,
        signInWithGoogleRedirect,
        logout,
        getIdToken,
        clearAuthError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
