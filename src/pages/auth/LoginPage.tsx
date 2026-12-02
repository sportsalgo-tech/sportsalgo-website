import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { AlertCircle, Info, LogIn } from 'lucide-react';

export const LoginPage: React.FC = () => {
  const {
    signInWithGoogle,
    signInWithGoogleRedirect,
    isAuthenticated,
    isConfigured,
    isLoading,
    authError,
  } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (isAuthenticated) {
      navigate('/', { replace: true });
    }
  }, [isAuthenticated, navigate]);

  const handleGoogleLogin = async () => {
    const ok = await signInWithGoogle();
    if (ok) {
      navigate('/', { replace: true });
    }
  };

  return (
    <div className="rounded-3xl border border-white/10 bg-dark-card/95 p-7 sm:p-8 shadow-2xl backdrop-blur-2xl">
      <div className="flex flex-col items-center text-center">
        <svg viewBox="-640 -640 1280 1280" className="h-12 w-12" aria-hidden="true">
          <g fill="none" stroke="#C41E1E" strokeWidth="90">
            <path d="M -292.3 -124.1 A 317.5 317.5 0 1 0 -218.6 -230.3" />
            <path d="M 391.0 -225.7 A 451.5 451.5 0 1 0 441.6 -93.9" />
            <path d="M -209.8 546.6 A 585.5 585.5 0 1 0 -331.6 482.5" />
          </g>
        </svg>
        <h1 className="mt-4 font-heading text-2xl font-bold tracking-wider text-white">
          SPORTSALGO ADMIN
        </h1>
        <p className="mt-1 text-xs text-typography-muted">
          Authorized Administrator Operations Console
        </p>
      </div>

      {!isConfigured && (
        <div className="mt-6 flex items-start gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-200">
          <Info className="h-4 w-4 shrink-0 mt-0.5 text-amber-400" />
          <div className="space-y-1.5 leading-relaxed">
            <p className="font-semibold text-white">Firebase Configuration Required</p>
            <p>
              Set <code className="font-mono text-amber-300">VITE_FIREBASE_API_KEY</code>,{' '}
              <code className="font-mono text-amber-300">VITE_FIREBASE_AUTH_DOMAIN</code>, and{' '}
              <code className="font-mono text-amber-300">VITE_FIREBASE_PROJECT_ID</code> in{' '}
              <code className="font-mono">.env.local</code> to enable Google Sign-In.
            </p>
          </div>
        </div>
      )}

      {authError && (
        <div className="mt-5 flex items-start gap-2.5 rounded-2xl border border-red-500/30 bg-red-500/10 p-3.5 text-xs text-red-300">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <p className="leading-relaxed">{authError}</p>
        </div>
      )}

      <div className="mt-6 space-y-3">
        <button
          type="button"
          onClick={handleGoogleLogin}
          disabled={!isConfigured || isLoading}
          className="flex w-full items-center justify-center gap-3 rounded-2xl bg-brand-red py-3.5 px-4 font-mono text-xs font-semibold uppercase tracking-wider text-white shadow-lg shadow-brand-red/20 hover:bg-brand-redHover transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <LogIn className="h-4 w-4" />
          <span>{isLoading ? 'Verifying Session...' : 'Sign in with Google'}</span>
        </button>

        <button
          type="button"
          onClick={() => signInWithGoogleRedirect()}
          disabled={!isConfigured || isLoading}
          className="flex w-full items-center justify-center rounded-xl border border-white/10 py-2.5 px-4 font-mono text-[11px] text-typography-muted hover:text-white hover:border-white/25 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
        >
          Popup blocked on mobile? Sign in with redirect
        </button>

        <p className="pt-1 text-center text-[11px] text-typography-faint leading-relaxed">
          Access is restricted strictly to the approved SportsAlgo administrator Google account.
          Unauthorized sign-ins are rejected by the server.
        </p>
      </div>
    </div>
  );
};
