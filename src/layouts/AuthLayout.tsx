import React from 'react';
import { Outlet } from 'react-router-dom';

export const AuthLayout: React.FC = () => {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-dark-bg p-4 relative overflow-hidden">
      {/* Background radial gradient accent */}
      <div className="pointer-events-none absolute -top-40 -left-40 h-96 w-96 rounded-full bg-brand-red/10 blur-[120px]" />
      <div className="pointer-events-none absolute -bottom-40 -right-40 h-96 w-96 rounded-full bg-brand-red/10 blur-[120px]" />

      <div className="w-full max-w-md z-10">
        <Outlet />
      </div>

      <footer className="mt-8 text-center text-xs text-typography-faint font-mono">
        &copy; {new Date().getFullYear()} SportsAlgo Operations Terminal · Delhi NCR
      </footer>
    </div>
  );
};
