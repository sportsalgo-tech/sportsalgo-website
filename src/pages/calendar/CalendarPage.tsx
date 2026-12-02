import React, { useMemo, useState } from 'react';
import { ApiError } from '@/services/apiClient';
import { useAdminSnapshot } from '@/hooks/useAdminSnapshot';
import { BookingRecord } from '@/types';
import { StatusBadge } from '@/components/common/StatusBadge';
import { EmptyState } from '@/components/common/EmptyState';
import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';
import { SyncStatusBar } from '@/components/common/SyncStatusBar';
import { BookingDetailModal } from '@/components/common/BookingDetailModal';
import { CalendarDays, MapPin, Clock, AlertCircle } from 'lucide-react';
import clsx from 'clsx';

function getTodayIST(): string {
  const ist = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
  return ist.toISOString().slice(0, 10);
}

export const CalendarPage: React.FC = () => {
  const [scope, setScope] = useState<'upcoming' | 'all'>('upcoming');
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

  const todayIso = getTodayIST();

  const groupedByDate = useMemo(() => {
    const bookings = snapshot?.bookings ?? [];
    const active = bookings
      .filter((b) => b.status !== 'Cancelled')
      .filter((b) => (scope === 'upcoming' ? !b.matchDate || b.matchDate >= todayIso : true))
      .sort((a, b) => {
        const cmp = (a.matchDate || '9999-99-99').localeCompare(b.matchDate || '9999-99-99');
        if (cmp !== 0) return cmp;
        return (a.kickoff || '').localeCompare(b.kickoff || '');
      });

    const groups = new Map<string, { label: string; items: BookingRecord[] }>();
    for (const item of active) {
      const key = item.matchDate || 'TBD';
      const label =
        key === todayIso
          ? `Today · ${item.matchDateDisplay || key}`
          : item.matchDateDisplay || key;
      const existing = groups.get(key);
      if (existing) {
        existing.items.push(item);
      } else {
        groups.set(key, { label, items: [item] });
      }
    }

    return Array.from(groups.entries());
  }, [snapshot, scope, todayIso]);

  const errorMessage =
    error instanceof ApiError || error instanceof Error ? error.message : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="font-heading text-3xl font-extrabold tracking-tight text-white md:text-4xl">
            MATCH CALENDAR
          </h1>
          <p className="text-xs font-mono text-typography-muted">
            Chronological booking agenda sorted by date &amp; kick-off time
          </p>
        </div>

        <SyncStatusBar
          dataUpdatedAt={dataUpdatedAt}
          isFetching={isFetching}
          onRefresh={() => refetch()}
        />
      </div>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setScope('upcoming')}
          className={clsx(
            'rounded-full px-4 py-2 font-mono text-xs uppercase tracking-wider transition-colors',
            scope === 'upcoming'
              ? 'bg-brand-red text-white font-bold'
              : 'border border-white/10 bg-dark-card text-typography-muted hover:text-white'
          )}
        >
          Upcoming Matches
        </button>
        <button
          type="button"
          onClick={() => setScope('all')}
          className={clsx(
            'rounded-full px-4 py-2 font-mono text-xs uppercase tracking-wider transition-colors',
            scope === 'all'
              ? 'bg-brand-red text-white font-bold'
              : 'border border-white/10 bg-dark-card text-typography-muted hover:text-white'
          )}
        >
          All Non-Cancelled
        </button>
      </div>

      {isError && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-xs text-red-300">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <p>{errorMessage || 'Failed to sync calendar.'}</p>
        </div>
      )}

      {isLoading ? (
        <LoadingSkeleton className="h-28" count={4} />
      ) : isError ? null : groupedByDate.length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          title="No Scheduled Matches"
          description="Scheduled match bookings will appear here in chronological order."
        />
      ) : (
        <div className="space-y-6">
          {groupedByDate.map(([dateKey, group]) => (
            <section key={dateKey} className="space-y-3">
              <h2 className="font-mono text-xs font-bold uppercase tracking-widest text-brand-red px-1">
                {group.label} ({group.items.length})
              </h2>

              <div className="space-y-3">
                {group.items.map((m) => (
                  <button
                    key={`${m.ref}-${m.matchDate}-${m.kickoff}`}
                    type="button"
                    onClick={() => setSelectedBooking(m)}
                    className="w-full text-left flex flex-col gap-3 rounded-2xl border border-white/10 bg-dark-card/90 p-4 sm:p-5 hover:border-white/25 transition-all md:flex-row md:items-center md:justify-between"
                  >
                    <div className="flex items-start gap-4">
                      <div className="flex flex-col items-center justify-center rounded-2xl border border-brand-red/30 bg-brand-red/10 px-3 py-2.5 min-w-[68px] text-center">
                        <span className="font-mono text-[9px] text-brand-red uppercase font-bold">
                          KICK-OFF
                        </span>
                        <span className="font-heading text-lg font-bold text-white">
                          {m.kickoff || 'TBD'}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-white">{m.ref}</span>
                          <StatusBadge status={m.status} size="sm" />
                        </div>
                        <h3 className="text-base font-bold text-white mt-1">
                          {m.team || m.name} ·{' '}
                          <span className="text-typography-soft">{m.sport}</span>
                        </h3>
                        <p className="text-xs text-typography-muted">{m.service}</p>
                        <p className="flex items-center gap-1.5 text-xs text-typography-subtle mt-1">
                          <MapPin className="h-3.5 w-3.5 shrink-0 text-brand-red" />
                          <span className="truncate">{m.ground}</span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-4 text-xs font-mono self-end md:self-auto shrink-0">
                      <span className="flex items-center gap-1 text-typography-muted">
                        <Clock className="h-3.5 w-3.5" /> {m.hours}h
                      </span>
                      <span className="text-white font-bold">
                        ₹{m.estTotal.toLocaleString('en-IN')}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          ))}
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
