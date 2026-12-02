import { describe, it, expect } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  firebaseConfig,
  isFirebaseClientConfigured,
  getFirebaseApp,
  getFirebaseAuth,
  createGoogleProvider,
} from '../../src/config/firebase';
import { AuthProvider } from '../../src/context/AuthContext';
import { LoginPage } from '../../src/pages/auth/LoginPage';

describe('Firebase Client SDK Integration (sportsalgo-pwa)', () => {
  it('loads the complete sportsalgo-pwa Firebase web configuration', () => {
    expect(firebaseConfig).toEqual({
      apiKey: 'AIzaSyCXetK3QOyg1msJyVoC2SJxWW5shQ3TTpk',
      authDomain: 'sportsalgo-pwa.firebaseapp.com',
      projectId: 'sportsalgo-pwa',
      storageBucket: 'sportsalgo-pwa.firebasestorage.app',
      messagingSenderId: '71148126337',
      appId: '1:71148126337:web:5e4fa858fc4f1f4f104d80',
    });
    expect(isFirebaseClientConfigured()).toBe(true);
  });

  it('rejects empty or placeholder Firebase configurations', () => {
    expect(
      isFirebaseClientConfigured({
        apiKey: '',
        authDomain: '',
        projectId: '',
        appId: '',
      })
    ).toBe(false);

    expect(
      isFirebaseClientConfigured({
        apiKey: 'YOUR_FIREBASE_WEB_API_KEY',
        authDomain: 'your-project.firebaseapp.com',
        projectId: 'your-project-id',
        appId: '1:000000000000:web:0000000000000000',
      })
    ).toBe(false);
  });

  it('initializes Firebase App and Auth singletons for sportsalgo-pwa', () => {
    const app1 = getFirebaseApp();
    const app2 = getFirebaseApp();
    expect(app1).not.toBeNull();
    expect(app1).toBe(app2);
    expect(app1?.options.projectId).toBe('sportsalgo-pwa');
    expect(app1?.options.authDomain).toBe('sportsalgo-pwa.firebaseapp.com');

    const auth1 = getFirebaseAuth();
    const auth2 = getFirebaseAuth();
    expect(auth1).not.toBeNull();
    expect(auth1).toBe(auth2);
    expect(auth1?.app).toBe(app1);
  });

  it('configures GoogleAuthProvider with select_account prompt', () => {
    const provider = createGoogleProvider();
    expect(provider.providerId).toBe('google.com');
    expect(provider.getCustomParameters()).toEqual({ prompt: 'select_account' });
  });

  it('enables Google Sign-In on LoginPage when Firebase client config is active', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <AuthProvider>
            <LoginPage />
          </AuthProvider>
        </MemoryRouter>
      </QueryClientProvider>
    );

    const signInButton = await waitFor(() => {
      const btn = screen.getByRole('button', { name: /sign in with google/i });
      expect(btn).toBeEnabled();
      return btn;
    });

    expect(signInButton).toBeInTheDocument();
    expect(screen.queryByText(/Firebase Configuration Required/i)).not.toBeInTheDocument();
  });
});
