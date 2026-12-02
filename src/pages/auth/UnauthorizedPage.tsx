import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldX, ArrowLeft } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';

export const UnauthorizedPage: React.FC = () => {
  const navigate = useNavigate();
  const { logout } = useAuth();

  const handleBack = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="rounded-3xl border border-red-500/30 bg-dark-card/95 p-8 text-center shadow-2xl">
      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl border border-red-500/30 bg-red-500/10 text-brand-red">
        <ShieldX className="h-8 w-8" />
      </div>
      <h2 className="mt-5 font-heading text-3xl font-bold tracking-tight text-white">
        UNAUTHORIZED ACCOUNT
      </h2>
      <p className="mt-2 text-xs text-typography-muted leading-relaxed">
        This Google account is not on the approved SportsAlgo administrator allowlist. Please sign
        in with the founder&apos;s authorized Google account.
      </p>
      <button
        type="button"
        onClick={handleBack}
        className="mt-6 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-6 py-2.5 font-mono text-xs font-semibold uppercase tracking-wider text-white hover:bg-white/10 transition-colors"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Sign In
      </button>
    </div>
  );
};
