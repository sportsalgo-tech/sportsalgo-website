import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import {
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  User,
} from 'firebase/auth';
import { useQueryClient } from '@tanstack/react-query';
import { AdminUser, AuthSession } from '@/types';
import {
  getFirebaseAuth,
  createGoogleProvider,
  isFirebaseClientConfigured,
} from '@/config/firebase';

interface AuthContextType extends AuthSession {
  signInWithGoogle: () => Promise<boolean>;
  signInWithGoogleRedirect: () => Promise<void>;
  logout: () => Promise<void>;
  getIdToken: () => Promise<string | null>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const rawApiBase = import.meta.env.VITE_API_BASE_URL || '/api/admin';
const API_BASE = rawApiBase === '/api' ? '/api/admin' : rawApiBase;

function getFirebaseErrorCode(err: unknown): string | undefined {
  if (typeof err === 'object' && err !== null && 'code' in err) {
    const code = (err as { code?: unknown }).code;
    return typeof code === 'string' ? code : undefined;
  }
  return undefined;
}

function formatAuthError(err: unknown, fallback: string): string {
  const code = getFirebaseErrorCode(err);
  switch (code) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Google Sign-In was cancelled before completion.';
    case 'auth/unauthorized-domain':
      return 'This domain is not authorized for Google Sign-In in Firebase Authentication settings.';
    case 'auth/operation-not-allowed':
      return 'Google Sign-In is not enabled in Firebase Authentication → Sign-in method.';
    case 'auth/network-request-failed':
      return 'Network error communicating with Firebase Authentication. Check your connection.';
    case 'auth/user-disabled':
      return 'This Firebase user account has been disabled.';
    default:
      return err instanceof Error ? err.message : fallback;
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<AdminUser | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const isPopupSigningInRef = useRef<boolean>(false);

  const isConfigured = isFirebaseClientConfigured();

  const verifyWithBackend = useCallback(async (fbUser: User): Promise<AdminUser> => {
    const idToken = await fbUser.getIdToken(true);
    const res = await fetch(`${API_BASE}/auth/verify`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    });

    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.success) {
      const errMsg =
        json.error ||
        (res.status === 403
          ? 'This Google account is not authorized as the SportsAlgo administrator.'
          : 'Unable to verify administrator session with the backend.');
      throw new Error(errMsg);
    }

    return json.data.user as AdminUser;
  }, []);

  useEffect(() => {
    const auth = getFirebaseAuth();
    if (!auth) {
      setIsLoading(false);
      return;
    }

    let isMounted = true;

    getRedirectResult(auth).catch((err: unknown) => {
      if (!isMounted) return;
      setAuthError(formatAuthError(err, 'Google Sign-In redirect failed. Please try again.'));
    });

    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (!isMounted || isPopupSigningInRef.current) {
        return;
      }

      if (!fbUser) {
        setFirebaseUser(null);
        setUser(null);
        setIsLoading(false);
        return;
      }

      try {
        setIsLoading(true);
        const verifiedUser = await verifyWithBackend(fbUser);
        if (!isMounted) return;
        setFirebaseUser(fbUser);
        setUser(verifiedUser);
        setAuthError(null);
      } catch (err: unknown) {
        if (!isMounted) return;
        setAuthError(formatAuthError(err, 'Unauthorized administrator access.'));
        setFirebaseUser(null);
        setUser(null);
        queryClient.clear();
        await signOut(auth).catch(() => {});
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    });

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, [verifyWithBackend, queryClient]);

  const signInWithGoogle = async (): Promise<boolean> => {
    const auth = getFirebaseAuth();
    if (!auth) {
      setAuthError('Firebase client configuration is missing in environment variables.');
      return false;
    }

    setIsLoading(true);
    setAuthError(null);
    isPopupSigningInRef.current = true;
    const provider = createGoogleProvider();

    try {
      const credential = await signInWithPopup(auth, provider);
      const verifiedUser = await verifyWithBackend(credential.user);
      setFirebaseUser(credential.user);
      setUser(verifiedUser);
      return true;
    } catch (err: unknown) {
      if (getFirebaseErrorCode(err) === 'auth/popup-blocked') {
        try {
          await signInWithRedirect(auth, provider);
          return false;
        } catch (redirectErr: unknown) {
          setAuthError(
            formatAuthError(redirectErr, 'Google Sign-In redirect failed. Please try again.')
          );
          return false;
        }
      }

      setAuthError(formatAuthError(err, 'Google Sign-In failed. Please try again.'));
      await signOut(auth).catch(() => {});
      setFirebaseUser(null);
      setUser(null);
      queryClient.clear();
      return false;
    } finally {
      isPopupSigningInRef.current = false;
      setIsLoading(false);
    }
  };

  const signInWithGoogleRedirect = async (): Promise<void> => {
    const auth = getFirebaseAuth();
    if (!auth) {
      setAuthError('Firebase client configuration is missing in environment variables.');
      return;
    }
    setAuthError(null);
    const provider = createGoogleProvider();
    await signInWithRedirect(auth, provider);
  };

  const logout = async () => {
    const auth = getFirebaseAuth();
    setUser(null);
    setFirebaseUser(null);
    setAuthError(null);
    queryClient.clear();
    if (auth) {
      await signOut(auth).catch(() => {});
    }
  };

  const getIdToken = useCallback(async (): Promise<string | null> => {
    if (!firebaseUser) return null;
    try {
      return await firebaseUser.getIdToken();
    } catch {
      return null;
    }
  }, [firebaseUser]);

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
