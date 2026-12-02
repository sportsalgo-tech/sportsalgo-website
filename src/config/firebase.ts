import { initializeApp, getApps, FirebaseApp, FirebaseOptions } from 'firebase/app';
import { getAuth, GoogleAuthProvider, Auth } from 'firebase/auth';

const DEFAULT_FIREBASE_CONFIG = {
  apiKey: 'AIzaSyCXetK3QOyg1msJyVoC2SJxWW5shQ3TTpk',
  authDomain: 'sportsalgo-pwa.firebaseapp.com',
  projectId: 'sportsalgo-pwa',
  storageBucket: 'sportsalgo-pwa.firebasestorage.app',
  messagingSenderId: '71148126337',
  appId: '1:71148126337:web:5e4fa858fc4f1f4f104d80',
} as const;

function isPlaceholderValue(value: string): boolean {
  return (
    value.includes('YOUR_FIREBASE') ||
    value === 'your-project-id' ||
    value === 'your-project.firebaseapp.com' ||
    value === 'your-project.firebasestorage.app' ||
    value === 'sportsalgo-admin' ||
    value === '000000000000' ||
    value === '1:000000000000:web:0000000000000000'
  );
}

function resolveFirebaseEnv(value: string | undefined, fallback: string): string {
  const trimmed = value?.trim() || '';
  if (!trimmed || isPlaceholderValue(trimmed)) {
    return fallback;
  }
  return trimmed;
}

export const firebaseConfig: FirebaseOptions = {
  apiKey: resolveFirebaseEnv(import.meta.env.VITE_FIREBASE_API_KEY, DEFAULT_FIREBASE_CONFIG.apiKey),
  authDomain: resolveFirebaseEnv(
    import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
    DEFAULT_FIREBASE_CONFIG.authDomain
  ),
  projectId: resolveFirebaseEnv(
    import.meta.env.VITE_FIREBASE_PROJECT_ID,
    DEFAULT_FIREBASE_CONFIG.projectId
  ),
  storageBucket: resolveFirebaseEnv(
    import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
    DEFAULT_FIREBASE_CONFIG.storageBucket
  ),
  messagingSenderId: resolveFirebaseEnv(
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    DEFAULT_FIREBASE_CONFIG.messagingSenderId
  ),
  appId: resolveFirebaseEnv(import.meta.env.VITE_FIREBASE_APP_ID, DEFAULT_FIREBASE_CONFIG.appId),
};

export function isFirebaseClientConfigured(config: FirebaseOptions = firebaseConfig): boolean {
  const apiKey = config.apiKey?.trim() || '';
  const authDomain = config.authDomain?.trim() || '';
  const projectId = config.projectId?.trim() || '';
  const appId = config.appId?.trim() || '';

  if (!apiKey || !authDomain || !projectId || !appId) {
    return false;
  }

  if (
    isPlaceholderValue(apiKey) ||
    isPlaceholderValue(authDomain) ||
    isPlaceholderValue(projectId) ||
    isPlaceholderValue(appId)
  ) {
    return false;
  }

  return true;
}

let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;

export function getFirebaseApp(): FirebaseApp | null {
  if (!isFirebaseClientConfigured()) {
    return null;
  }

  if (!appInstance) {
    const existing = getApps();
    appInstance = existing.length > 0 ? existing[0] : initializeApp(firebaseConfig);
  }

  return appInstance;
}

export function getFirebaseAuth(): Auth | null {
  const app = getFirebaseApp();
  if (!app) {
    return null;
  }

  if (!authInstance) {
    authInstance = getAuth(app);
  }

  return authInstance;
}

export function createGoogleProvider(): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({
    prompt: 'select_account',
  });
  return provider;
}
