import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { Smartphone, Database, Shield, Phone, LogOut } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useNetworkStatus } from '@/hooks/useNetworkStatus';
import { apiClient } from '@/services/apiClient';

export const SettingsPage: React.FC = () => {
  const { user, logout, isConfigured } = useAuth();
  const isOnline = useNetworkStatus();
  const navigate = useNavigate();

  const { data: health } = useQuery({
    queryKey: ['backendHealth'],
    queryFn: () => apiClient.getHealth(),
  });

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-3xl font-extrabold tracking-tight text-white md:text-4xl">
            SETTINGS &amp; DIAGNOSTICS
          </h1>
          <p className="text-xs font-mono text-typography-muted">
            Session security, Apps Script backend connection, and PWA status
          </p>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          className="inline-flex items-center gap-2 self-start rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2 font-mono text-xs font-semibold text-red-300 hover:bg-red-500/20 transition-colors"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign Out
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="rounded-3xl border border-white/10 bg-dark-card/90 p-6 space-y-4">
          <div className="flex items-center gap-2.5 text-brand-red">
            <Shield className="h-5 w-5" />
            <h3 className="font-heading text-lg font-bold text-white tracking-wide">
              ADMINISTRATOR ACCOUNT
            </h3>
          </div>
          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between border-b border-white/5 py-2">
              <span className="text-typography-muted">Signed-in Name:</span>
              <span className="font-mono text-white">{user?.displayName || '—'}</span>
            </div>
            <div className="flex items-center justify-between border-b border-white/5 py-2">
              <span className="text-typography-muted">Verified Email:</span>
              <span className="font-mono text-white">{user?.email || '—'}</span>
            </div>
            <div className="flex items-center justify-between border-b border-white/5 py-2">
              <span className="text-typography-muted">Firebase Client Config:</span>
              <span
                className={`font-mono font-bold ${
                  isConfigured ? 'text-emerald-400' : 'text-amber-400'
                }`}
              >
                {isConfigured ? 'Configured' : 'Missing'}
              </span>
            </div>
            <div className="flex items-center justify-between py-2">
              <span className="text-typography-muted">Server Token Verifier:</span>
              <span
                className={`font-mono font-bold ${
                  health?.firebaseAdminConfigured ? 'text-emerald-400' : 'text-amber-400'
                }`}
              >
                {health?.firebaseAdminConfigured ? 'Active' : 'Needs Env Setup'}
              </span>
            </div>
          </div>
        </div>

        <div className="rounded-3xl border border-white/10 bg-dark-card/90 p-6 space-y-4">
          <div className="flex items-center gap-2.5 text-brand-red">
            <Database className="h-5 w-5" />
            <h3 className="font-heading text-lg font-bold text-white tracking-wide">
              APPS SCRIPT BACKEND
            </h3>
          </div>
          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between border-b border-white/5 py-2">
              <span className="text-typography-muted">Single Source of Truth:</span>
              <span className="font-mono text-white">SportsAlgo — Website Bookings</span>
            </div>
            <div className="flex items-center justify-between border-b border-white/5 py-2">
              <span className="text-typography-muted">Apps Script URL:</span>
              <span
                className={`font-mono font-bold ${
                  health?.appsScriptUrlConfigured ? 'text-emerald-400' : 'text-amber-400'
                }`}
              >
                {health?.appsScriptUrlConfigured ? 'Configured' : 'Not Configured'}
              </span>
            </div>
            <div className="flex items-center justify-between border-b border-white/5 py-2">
              <span className="text-typography-muted">HMAC Signing Secret:</span>
              <span
                className={`font-mono font-bold ${
                  health?.appsScriptSecretConfigured ? 'text-emerald-400' : 'text-amber-400'
                }`}
              >
                {health?.appsScriptSecretConfigured ? 'Configured' : 'Missing Secret'}
              </span>
            </div>
            <div className="flex items-center justify-between py-2">
              <span className="text-typography-muted">Administrative Writes:</span>
              <span
                className={`font-mono font-bold ${
                  health?.writesEnabled ? 'text-emerald-400' : 'text-amber-400'
                }`}
              >
                {health?.writesEnabled ? 'Enabled (Apps Script Lock)' : 'Disabled (Safety Guard)'}
              </span>
            </div>
          </div>
        </div>

        <div className="rounded-3xl border border-white/10 bg-dark-card/90 p-6 space-y-4">
          <div className="flex items-center gap-2.5 text-brand-red">
            <Smartphone className="h-5 w-5" />
            <h3 className="font-heading text-lg font-bold text-white tracking-wide">
              PROGRESSIVE WEB APP
            </h3>
          </div>
          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between border-b border-white/5 py-2">
              <span className="text-typography-muted">Network State:</span>
              <span
                className={`font-mono font-bold ${
                  isOnline ? 'text-emerald-400' : 'text-red-400'
                }`}
              >
                {isOnline ? 'Online' : 'Offline (Updates Disabled)'}
              </span>
            </div>
            <div className="flex items-center justify-between border-b border-white/5 py-2">
              <span className="text-typography-muted">PWA Scope:</span>
              <span className="font-mono text-white">/admin/ (Isolated from public site)</span>
            </div>
            <div className="flex items-center justify-between py-2">
              <span className="text-typography-muted">Offline Data Cache:</span>
              <span className="font-mono text-white">UI Shell Only (No PII Cached)</span>
            </div>
          </div>
        </div>

        <div className="rounded-3xl border border-white/10 bg-dark-card/90 p-6 space-y-4">
          <div className="flex items-center gap-2.5 text-brand-red">
            <Phone className="h-5 w-5" />
            <h3 className="font-heading text-lg font-bold text-white tracking-wide">
              SPORTSALGO CHANNELS
            </h3>
          </div>
          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between border-b border-white/5 py-2">
              <span className="text-typography-muted">Support Landline:</span>
              <span className="font-mono text-white">011-79646609</span>
            </div>
            <div className="flex items-center justify-between border-b border-white/5 py-2">
              <span className="text-typography-muted">WhatsApp Business:</span>
              <span className="font-mono text-white">+91 92058 98007</span>
            </div>
            <div className="flex items-center justify-between py-2">
              <span className="text-typography-muted">Notifications Email:</span>
              <span className="font-mono text-white">sportsalgo.in@gmail.com</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
