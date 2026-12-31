import React, { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  CalendarCheck,
  Building2,
  HelpCircle,
  CalendarDays,
  CreditCard,
  Settings,
  Mail,
  IndianRupee,
  Video,
  Radio,
  LogOut,
  Menu,
  X,
  WifiOff,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useNetworkStatus } from '@/hooks/useNetworkStatus';
import { useAdminSnapshot } from '@/hooks/useAdminSnapshot';
import { PWAInstallPrompt } from '@/components/navigation/PWAInstallPrompt';
import clsx from 'clsx';

export const AppLayout: React.FC = () => {
  const { user, logout } = useAuth();
  const isOnline = useNetworkStatus();
  const snapshotQuery = useAdminSnapshot();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const navItems = [
    { name: 'Dashboard', path: '/', icon: LayoutDashboard },
    { name: 'Bookings', path: '/bookings', icon: CalendarCheck },
    { name: 'Video Delivery', path: '/videos', icon: Video },
    { name: 'Live Streaming', path: '/live', icon: Radio },
    { name: 'Calendar', path: '/calendar', icon: CalendarDays },
    { name: 'School & Venue', path: '/events', icon: Building2 },
    { name: 'Enquiries', path: '/enquiries', icon: HelpCircle },
    { name: 'Payments', path: '/payments', icon: CreditCard },
    { name: 'Pricing', path: '/pricing', icon: IndianRupee },
    { name: 'Email Templates', path: '/email-templates', icon: Mail },
    { name: 'Settings', path: '/settings', icon: Settings },
  ];

  const getHeaderSyncStatus = () => {
    if (!isOnline) {
      return { dot: 'bg-red-500', text: 'Offline · Updates Disabled' };
    }
    if (snapshotQuery.isError) {
      return { dot: 'bg-red-500', text: 'Sync Failed · Check Supabase Setup' };
    }
    if (snapshotQuery.isLoading || snapshotQuery.isFetching) {
      return { dot: 'bg-amber-400 animate-pulse', text: 'Syncing with Supabase...' };
    }
    if (snapshotQuery.data) {
      const writes = snapshotQuery.data.backendStatus.writesEnabled;
      return {
        dot: 'bg-emerald-500',
        text: writes ? 'Synced · Writes Enabled' : 'Synced · Read-Only Safeguard',
      };
    }
    return { dot: 'bg-zinc-400', text: 'Connecting...' };
  };

  const syncStatus = getHeaderSyncStatus();

  return (
    <div className="flex min-h-screen bg-dark-bg text-white">
      {/* ================= DESKTOP SIDEBAR ================= */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-white/10 bg-dark-surface1/80 backdrop-blur-xl md:flex">
        <div className="flex h-16 items-center gap-3 border-b border-white/10 px-6">
          <svg viewBox="-640 -640 1280 1280" className="h-8 w-8 shrink-0" aria-hidden="true">
            <g fill="none" stroke="#C41E1E" strokeWidth="90">
              <path d="M -292.3 -124.1 A 317.5 317.5 0 1 0 -218.6 -230.3" />
              <path d="M 391.0 -225.7 A 451.5 451.5 0 1 0 441.6 -93.9" />
              <path d="M -209.8 546.6 A 585.5 585.5 0 1 0 -331.6 482.5" />
            </g>
          </svg>
          <div>
            <span className="font-heading text-lg font-bold tracking-wider text-white">
              SPORTSALGO
            </span>
            <span className="block font-mono text-[9px] tracking-widest text-brand-red">
              ADMIN CONSOLE
            </span>
          </div>
        </div>

        <nav className="flex-1 space-y-1.5 overflow-y-auto px-3 py-4">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.path === '/'}
                className={({ isActive }) =>
                  clsx(
                    'flex items-center gap-3 rounded-xl px-3.5 py-2.5 font-sans text-xs font-medium tracking-wide transition-all duration-150',
                    isActive
                      ? 'bg-brand-red text-white shadow-lg shadow-brand-red/20'
                      : 'text-typography-muted hover:bg-white/5 hover:text-white'
                  )
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.name}</span>
              </NavLink>
            );
          })}
        </nav>

        {/* Single Admin Profile & Sign Out */}
        <div className="border-t border-white/10 p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              <p className="truncate font-sans text-xs font-semibold text-white">
                {user?.displayName || 'Administrator'}
              </p>
              <p className="truncate font-mono text-[10px] text-typography-subtle">
                {user?.email}
              </p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              title="Sign Out"
              aria-label="Sign Out"
              className="rounded-lg p-2 text-typography-faint hover:bg-white/5 hover:text-white transition-colors"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* ================= MAIN CONTENT WRAPPER ================= */}
      <div className="flex flex-1 flex-col min-w-0 overflow-hidden">
        <header className="sticky top-0 z-40 border-b border-white/10 bg-dark-bg/90 backdrop-blur-md pt-[env(safe-area-inset-top,0px)] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] md:px-8">
          <div className="flex h-16 items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-3 md:hidden">
              <svg viewBox="-640 -640 1280 1280" className="h-7 w-7 shrink-0" aria-hidden="true">
                <g fill="none" stroke="#C41E1E" strokeWidth="90">
                  <path d="M -292.3 -124.1 A 317.5 317.5 0 1 0 -218.6 -230.3" />
                  <path d="M 391.0 -225.7 A 451.5 451.5 0 1 0 441.6 -93.9" />
                  <path d="M -209.8 546.6 A 585.5 585.5 0 1 0 -331.6 482.5" />
                </g>
              </svg>
              <span className="truncate font-heading text-lg font-bold tracking-wider text-white">
                SPORTSALGO
              </span>
            </div>

            <div className="hidden md:flex items-center gap-2.5">
              <span className={clsx('h-2 w-2 rounded-full', syncStatus.dot)} />
              <span className="font-mono text-xs uppercase tracking-wider text-typography-muted">
                {syncStatus.text}
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {!isOnline && (
                <span className="inline-flex md:hidden items-center gap-1 rounded-full bg-red-500/15 border border-red-500/30 px-2.5 py-1 font-mono text-[10px] text-red-300">
                  <WifiOff className="h-3 w-3" /> Offline
                </span>
              )}
              <button
                type="button"
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
                className="rounded-lg border border-white/10 p-2 text-typography-muted md:hidden"
              >
                {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </button>
            </div>
          </div>
        </header>

        {/* Mobile Menu Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-x-0 bottom-0 top-[calc(4rem+env(safe-area-inset-top,0px))] z-50 flex flex-col bg-dark-bg px-6 pt-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] md:hidden overflow-y-auto">
            <nav className="flex-1 space-y-2">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    end={item.path === '/'}
                    onClick={() => setMobileMenuOpen(false)}
                    className={({ isActive }) =>
                      clsx(
                        'flex items-center gap-4 rounded-xl px-4 py-3 font-sans text-sm font-medium tracking-wide transition-colors',
                        isActive
                          ? 'bg-brand-red text-white'
                          : 'text-typography-muted hover:bg-white/5 hover:text-white'
                      )
                    }
                  >
                    <Icon className="h-5 w-5" />
                    <span>{item.name}</span>
                  </NavLink>
                );
              })}
            </nav>

            <div className="border-t border-white/10 pt-4 space-y-3">
              <div className="px-2">
                <p className="text-xs font-semibold text-white">{user?.displayName}</p>
                <p className="font-mono text-[11px] text-typography-subtle">{user?.email}</p>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-white/5 py-3 font-mono text-xs font-semibold text-white"
              >
                <LogOut className="h-4 w-4" />
                Sign Out
              </button>
            </div>
          </div>
        )}

        <main className="flex-1 overflow-y-auto p-4 md:p-8 pb-[calc(5.5rem+env(safe-area-inset-bottom,0px))] md:pb-8">
          <Outlet />
        </main>

        {/* Mobile Bottom Navigation Dock */}
        <nav
          aria-label="Mobile Navigation"
          className="fixed bottom-0 left-0 right-0 z-40 border-t border-white/10 bg-dark-surface1/95 backdrop-blur-xl pl-[max(0.25rem,env(safe-area-inset-left))] pr-[max(0.25rem,env(safe-area-inset-right))] sm:px-3 pb-[env(safe-area-inset-bottom,0px)] md:hidden"
        >
          <div className="grid h-16 w-full grid-cols-5 items-center">
            <NavLink
              to="/"
              end
              className={({ isActive }) =>
                clsx(
                  'flex min-w-0 flex-col items-center justify-center gap-1 px-0.5 text-[9.5px] sm:text-[10px] font-mono tracking-tight sm:tracking-wider',
                  isActive ? 'text-brand-red font-bold' : 'text-typography-subtle'
                )
              }
            >
              <LayoutDashboard className="h-5 w-5 shrink-0" />
              <span className="max-w-full truncate">Home</span>
            </NavLink>
            <NavLink
              to="/bookings"
              className={({ isActive }) =>
                clsx(
                  'flex min-w-0 flex-col items-center justify-center gap-1 px-0.5 text-[9.5px] sm:text-[10px] font-mono tracking-tight sm:tracking-wider',
                  isActive ? 'text-brand-red font-bold' : 'text-typography-subtle'
                )
              }
            >
              <CalendarCheck className="h-5 w-5 shrink-0" />
              <span className="max-w-full truncate">Bookings</span>
            </NavLink>
            <NavLink
              to="/calendar"
              className={({ isActive }) =>
                clsx(
                  'flex min-w-0 flex-col items-center justify-center gap-1 px-0.5 text-[9.5px] sm:text-[10px] font-mono tracking-tight sm:tracking-wider',
                  isActive ? 'text-brand-red font-bold' : 'text-typography-subtle'
                )
              }
            >
              <CalendarDays className="h-5 w-5 shrink-0" />
              <span className="max-w-full truncate">Calendar</span>
            </NavLink>
            <NavLink
              to="/events"
              className={({ isActive }) =>
                clsx(
                  'flex min-w-0 flex-col items-center justify-center gap-1 px-0.5 text-[9.5px] sm:text-[10px] font-mono tracking-tight sm:tracking-wider',
                  isActive ? 'text-brand-red font-bold' : 'text-typography-subtle'
                )
              }
            >
              <Building2 className="h-5 w-5 shrink-0" />
              <span className="max-w-full truncate">Venues</span>
            </NavLink>
            <NavLink
              to="/enquiries"
              className={({ isActive }) =>
                clsx(
                  'flex min-w-0 flex-col items-center justify-center gap-1 px-0.5 text-[9.5px] sm:text-[10px] font-mono tracking-tight sm:tracking-wider',
                  isActive ? 'text-brand-red font-bold' : 'text-typography-subtle'
                )
              }
            >
              <HelpCircle className="h-5 w-5 shrink-0" />
              <span className="max-w-full truncate">Enquiries</span>
            </NavLink>
          </div>
        </nav>
      </div>

      <PWAInstallPrompt />
    </div>
  );
};
