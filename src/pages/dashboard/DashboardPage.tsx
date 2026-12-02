import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError } from '@/services/apiClient';
import { useAdminSnapshot } from '@/hooks/useAdminSnapshot';
import { BookingRecord } from '@/types';
import { StatsCard } from '@/components/common/StatsCard';
import { StatusBadge } from '@/components/common/StatusBadge';
import { EmptyState } from '@/components/common/EmptyState';
import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';
import { SyncStatusBar } from '@/components/common/SyncStatusBar';
import { BookingDetailModal } from '@/components/common/BookingDetailModal';
import {
  CalendarCheck,
  Clock,
  CheckCircle2,
  HelpCircle,
  Building2,
  CalendarDays,
  AlertCircle,
  ArrowRight,
  ShieldAlert,
} from 'lucide-react';

export const DashboardPage: React.FC = () => {
  const [selectedBooking, setSelectedBooking] = useState<BookingRecord | null>(null);

  const {
    data: snapshot,
    isLoading,
    isFetching,
    isError,
    error,
    dataUpdatedAt,
    refetch,
  } = useAdminSnapshot();

  const metrics = snapshot?.metrics;
  const errorMessage =
    error instanceof ApiError || error instanceof Error ? error.message : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="font-heading text-3xl font-extrabold tracking-tight text-white md:text-4xl">
            OPERATIONS DASHBOARD
          </h1>
          <p className="text-xs font-mono text-typography-muted">
            Live snapshot from &ldquo;SportsAlgo — Website Bookings&rdquo;
          </p>
        </div>

        <SyncStatusBar
          dataUpdatedAt={dataUpdatedAt}
          isFetching={isFetching}
          onRefresh={() => refetch()}
        />
      </div>

      {snapshot && !snapshot.backendStatus.writesEnabled && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-200">
          <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5 text-amber-400" />
          <p className="leading-relaxed">
            <strong>Production Read-Only Safeguard Active:</strong> Live records are synced from
            Apps Script, while spreadsheet updates remain disabled until{' '}
            <code className="font-mono text-amber-300">ENABLE_SHEETS_WRITES=&quot;true&quot;</code> is
            authorized.
          </p>
        </div>
      )}

      {isError && (
        <div className="flex items-start gap-3 rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-xs text-red-300">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-white">Unable to Sync Spreadsheet Data</p>
            <p className="mt-0.5">{errorMessage || 'Backend request failed.'}</p>
          </div>
        </div>
      )}

      {/* Primary KPI Grid — Never render fabricated 0s on error */}
      {isLoading ? (
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <LoadingSkeleton className="h-28" count={8} />
        </div>
      ) : isError || !metrics ? (
        <div className="rounded-2xl border border-white/10 bg-dark-card/70 p-6 text-center text-xs font-mono text-typography-muted">
          Dashboard metrics unavailable until synchronization succeeds.
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <StatsCard
            title="Total Bookings"
            value={metrics.bookings.total}
            subtitle="All received match requests"
            icon={CalendarCheck}
          />
          <StatsCard
            title="New Bookings"
            value={metrics.bookings.newCount}
            subtitle="Awaiting initial reply"
            icon={Clock}
            variant="accent"
          />
          <StatsCard
            title="Confirmed"
            value={metrics.bookings.confirmedCount + metrics.bookings.advancePaidCount}
            subtitle={`${metrics.bookings.advancePaidCount} advance paid`}
            icon={CheckCircle2}
            variant="success"
          />
          <StatsCard
            title="Completed"
            value={metrics.bookings.completedCount}
            subtitle="Delivered matches"
            icon={CheckCircle2}
          />
          <StatsCard
            title="Upcoming Matches"
            value={metrics.bookings.upcomingCount}
            subtitle="Scheduled today & forward"
            icon={CalendarDays}
            variant="success"
          />
          <StatsCard
            title="Pending Follow-ups"
            value={metrics.bookings.pendingFollowUps}
            subtitle="New + Contacted bookings"
            icon={Clock}
            variant="warning"
          />
          <StatsCard
            title="School & Venue"
            value={metrics.events.total}
            subtitle={`${metrics.events.newCount} new requests`}
            icon={Building2}
          />
          <StatsCard
            title="Recent Enquiries"
            value={metrics.enquiries.total}
            subtitle={`${metrics.enquiries.newCount} awaiting reply`}
            icon={HelpCircle}
          />
        </div>
      )}

      {/* Recent Bookings + Upcoming Split */}
      {!isError && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="rounded-3xl border border-white/10 bg-dark-card/90 p-5 sm:p-6">
            <div className="flex items-center justify-between border-b border-white/10 pb-3.5">
              <div>
                <h2 className="font-heading text-xl font-bold tracking-tight text-white">
                  RECENT BOOKING ACTIVITY
                </h2>
                <p className="text-xs text-typography-faint">Tap any record to manage status</p>
              </div>
              <Link
                to="/bookings"
                className="inline-flex items-center gap-1 font-mono text-xs text-brand-red hover:underline"
              >
                All <ArrowRight className="h-3 w-3" />
              </Link>
            </div>

            <div className="mt-4 space-y-3">
              {isLoading ? (
                <LoadingSkeleton className="h-16" count={4} />
              ) : !metrics || metrics.recentBookings.length === 0 ? (
                <EmptyState
                  icon={CalendarCheck}
                  title="No Bookings Loaded"
                  description="Bookings from the Google Sheet will appear here once synced."
                />
              ) : (
                metrics.recentBookings.map((b) => (
                  <button
                    key={`${b.ref}-${b.received}`}
                    type="button"
                    onClick={() => setSelectedBooking(b)}
                    className="w-full text-left flex items-center justify-between gap-3 rounded-2xl border border-white/5 bg-white/[0.02] p-3.5 hover:border-white/20 hover:bg-white/[0.04] transition-all"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-white">{b.ref}</span>
                        <StatusBadge status={b.status} size="sm" />
                      </div>
                      <p className="truncate text-sm font-semibold text-white">
                        {b.name} {b.team ? `· ${b.team}` : ''}
                      </p>
                      <p className="truncate text-xs text-typography-subtle">
                        {b.sport} · {b.matchDateDisplay || b.matchDate} · {b.kickoff}
                      </p>
                    </div>

                    <div className="shrink-0 text-right">
                      <span className="block font-mono text-xs font-bold text-white">
                        ₹{b.estTotal.toLocaleString('en-IN')}
                      </span>
                      <span className="font-mono text-[10px] text-typography-faint">
                        {b.hours}h
                      </span>
                    </div>
                  </button>
                ))
              )}
            </div>
          </section>

          <section className="rounded-3xl border border-white/10 bg-dark-card/90 p-5 sm:p-6">
            <div className="flex items-center justify-between border-b border-white/10 pb-3.5">
              <div>
                <h2 className="font-heading text-xl font-bold tracking-tight text-white">
                  UPCOMING SCHEDULE
                </h2>
                <p className="text-xs text-typography-faint">Active future match bookings</p>
              </div>
              <Link
                to="/calendar"
                className="inline-flex items-center gap-1 font-mono text-xs text-brand-red hover:underline"
              >
                Calendar <ArrowRight className="h-3 w-3" />
              </Link>
            </div>

            <div className="mt-4 space-y-3">
              {isLoading ? (
                <LoadingSkeleton className="h-16" count={4} />
              ) : !metrics || metrics.upcomingMatches.length === 0 ? (
                <EmptyState
                  icon={CalendarDays}
                  title="No Upcoming Matches"
                  description="Active non-cancelled matches with upcoming dates will list here."
                />
              ) : (
                metrics.upcomingMatches.map((m) => (
                  <button
                    key={`${m.ref}-${m.matchDate}`}
                    type="button"
                    onClick={() => setSelectedBooking(m)}
                    className="w-full text-left flex items-center justify-between gap-3 rounded-2xl border border-white/5 bg-white/[0.02] p-3.5 hover:border-white/20 hover:bg-white/[0.04] transition-all"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-brand-red">
                          {m.matchDateDisplay || m.matchDate} · {m.kickoff}
                        </span>
                        <StatusBadge status={m.status} size="sm" />
                      </div>
                      <p className="truncate text-sm font-semibold text-white">
                        {m.team || m.name} ({m.sport})
                      </p>
                      <p className="truncate text-xs text-typography-subtle">{m.ground}</p>
                    </div>
                    <span className="shrink-0 font-mono text-xs text-typography-muted">
                      {m.ref}
                    </span>
                  </button>
                ))
              )}
            </div>
          </section>
        </div>
      )}

      <BookingDetailModal
        booking={selectedBooking}
        onClose={() => setSelectedBooking(null)}
        onUpdated={(updated) => setSelectedBooking(updated)}
      />
    </div>
  );
};
