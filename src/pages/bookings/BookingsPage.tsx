import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ApiError } from '@/services/apiClient';
import { useAdminSnapshot } from '@/hooks/useAdminSnapshot';
import { BOOKING_STATUSES, BookingRecord, BookingStatus } from '@/types';
import { StatusBadge } from '@/components/common/StatusBadge';
import { EmptyState } from '@/components/common/EmptyState';
import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';
import { SyncStatusBar } from '@/components/common/SyncStatusBar';
import { BookingDetailModal } from '@/components/common/BookingDetailModal';
import {
  CalendarCheck,
  Search,
  MapPin,
  MessageSquare,
  Phone,
  AlertCircle,
} from 'lucide-react';
import clsx from 'clsx';

export const BookingsPage: React.FC = () => {
  const [selectedStatus, setSelectedStatus] = useState<BookingStatus | 'All'>('All');
  const [selectedSport, setSelectedSport] = useState<string>('All');
  const [selectedService, setSelectedService] = useState<string>('All');
  const [dateFilter, setDateFilter] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchParams, setSearchParams] = useSearchParams();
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

  const bookings = useMemo(() => snapshot?.bookings ?? [], [snapshot]);

  useEffect(() => {
    const refParam = searchParams.get('ref');
    if (refParam && bookings.length) {
      const match = bookings.find((b) => b.ref === refParam);
      if (match) {
        setSelectedBooking(match);
        setSearchParams({}, { replace: true });
      }
    }
  }, [bookings, searchParams, setSearchParams]);

  const sportsList = useMemo(() => {
    const set = new Set<string>();
    bookings.forEach((b) => {
      if (b.sport) set.add(b.sport);
    });
    return ['All', ...Array.from(set).sort()];
  }, [bookings]);

  const servicesList = useMemo(() => {
    const set = new Set<string>();
    bookings.forEach((b) => {
      if (b.service) set.add(b.service);
    });
    return ['All', ...Array.from(set).sort()];
  }, [bookings]);

  const filteredBookings = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return bookings.filter((b) => {
      if (selectedStatus !== 'All' && b.status !== selectedStatus) return false;
      if (selectedSport !== 'All' && b.sport !== selectedSport) return false;
      if (selectedService !== 'All' && b.service !== selectedService) return false;
      if (dateFilter && b.matchDate !== dateFilter) return false;

      if (!q) return true;
      return (
        b.ref.toLowerCase().includes(q) ||
        b.name.toLowerCase().includes(q) ||
        b.team.toLowerCase().includes(q) ||
        b.ground.toLowerCase().includes(q) ||
        b.phone.toLowerCase().includes(q) ||
        b.email.toLowerCase().includes(q)
      );
    });
  }, [bookings, selectedStatus, selectedSport, selectedService, dateFilter, searchQuery]);

  const errorMessage =
    error instanceof ApiError || error instanceof Error ? error.message : null;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="font-heading text-3xl font-extrabold tracking-tight text-white md:text-4xl">
            BOOKINGS
          </h1>
          <p className="text-xs font-mono text-typography-muted">
            {isError
              ? 'Synchronization failed'
              : `${filteredBookings.length} of ${bookings.length} match bookings shown`}
          </p>
        </div>

        <SyncStatusBar
          dataUpdatedAt={dataUpdatedAt}
          isFetching={isFetching}
          onRefresh={() => refetch()}
        />
      </div>

      {isError && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-xs text-red-300">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <p>{errorMessage || 'Failed to load bookings.'}</p>
        </div>
      )}

      {/* Search & Filters */}
      <div className="space-y-3 rounded-2xl border border-white/10 bg-dark-card/80 p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-typography-faint" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Ref, name, phone, ground..."
              className="w-full rounded-xl border border-white/10 bg-dark-field py-2.5 pl-10 pr-3 text-xs text-white placeholder-typography-faint focus:border-brand-red focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter by sport"
            value={selectedSport}
            onChange={(e) => setSelectedSport(e.target.value)}
            className="w-full rounded-xl border border-white/10 bg-dark-field px-3.5 py-2.5 text-xs text-white focus:border-brand-red focus:outline-none"
          >
            {sportsList.map((sp) => (
              <option key={sp} value={sp}>
                {sp === 'All' ? 'All Sports' : sp}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by service"
            value={selectedService}
            onChange={(e) => setSelectedService(e.target.value)}
            className="w-full rounded-xl border border-white/10 bg-dark-field px-3.5 py-2.5 text-xs text-white focus:border-brand-red focus:outline-none"
          >
            {servicesList.map((sv) => (
              <option key={sv} value={sv}>
                {sv === 'All' ? 'All Services' : sv}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-2">
            <input
              type="date"
              aria-label="Filter by match date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-dark-field px-3.5 py-2.5 text-xs text-white focus:border-brand-red focus:outline-none"
            />
            {dateFilter && (
              <button
                type="button"
                onClick={() => setDateFilter('')}
                className="shrink-0 rounded-xl border border-white/10 px-3 py-2.5 font-mono text-xs text-typography-muted hover:text-white"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {/* Status Chips */}
        <div className="flex gap-2 overflow-x-auto pt-1 pb-1">
          {(['All', ...BOOKING_STATUSES] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSelectedStatus(s)}
              className={clsx(
                'shrink-0 rounded-full px-3.5 py-1.5 font-mono text-xs uppercase tracking-wider transition-all',
                selectedStatus === s
                  ? 'bg-brand-red font-bold text-white shadow-sm'
                  : 'border border-white/10 bg-dark-field text-typography-muted hover:border-white/25 hover:text-white'
              )}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          <LoadingSkeleton className="h-24" count={5} />
        </div>
      ) : isError ? null : filteredBookings.length === 0 ? (
        <EmptyState
          icon={CalendarCheck}
          title="No Matching Bookings"
          description={
            searchQuery ||
            selectedStatus !== 'All' ||
            selectedSport !== 'All' ||
            selectedService !== 'All' ||
            dateFilter
              ? 'Try clearing your active search or filter criteria.'
              : 'No bookings recorded in the Supabase yet.'
          }
        />
      ) : (
        <>
          <div className="space-y-3 md:hidden">
            {filteredBookings.map((b) => {
              const cleanPhone = b.phone.replace(/[^0-9]/g, '');
              return (
                <div
                  key={`${b.ref}-${b.received}`}
                  onClick={() => setSelectedBooking(b)}
                  className="rounded-2xl border border-white/10 bg-dark-card/90 p-4 space-y-3 active:border-brand-red transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-mono text-xs font-bold text-white">{b.ref}</span>
                      <h3 className="text-sm font-bold text-white mt-0.5">
                        {b.name} {b.team ? `· ${b.team}` : ''}
                      </h3>
                    </div>
                    <StatusBadge status={b.status} size="sm" />
                  </div>

                  <div className="text-xs text-typography-muted space-y-1">
                    <p>
                      <strong className="text-white">{b.sport}</strong> · {b.service}
                    </p>
                    <p>
                      {b.matchDateDisplay || b.matchDate} · {b.kickoff} ({b.hours}h)
                    </p>
                    <p className="truncate text-typography-subtle">{b.ground}</p>
                  </div>

                  <div className="flex items-center justify-between border-t border-white/5 pt-2.5">
                    <span className="font-mono text-xs font-bold text-white">
                      ₹{b.estTotal.toLocaleString('en-IN')}
                      <span className="ml-2 text-emerald-400 font-normal">
                        (Adv ₹{b.advance.toLocaleString('en-IN')})
                      </span>
                    </span>

                    <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                      {cleanPhone && (
                        <>
                          <a
                            href={`tel:${b.phone}`}
                            aria-label="Call customer"
                            className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-white"
                          >
                            <Phone className="h-3.5 w-3.5" />
                          </a>
                          <a
                            href={`https://wa.me/${cleanPhone}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label="WhatsApp customer"
                            className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600/20 border border-emerald-500/30 text-emerald-400"
                          >
                            <MessageSquare className="h-3.5 w-3.5" />
                          </a>
                        </>
                      )}
                      {b.mapPin && (
                        <a
                          href={b.mapPin}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label="Open Google Maps"
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-brand-red"
                        >
                          <MapPin className="h-3.5 w-3.5" />
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="hidden md:block overflow-hidden rounded-3xl border border-white/10 bg-dark-card/90">
            <div className="overflow-x-auto">
              <table className="w-full text-left font-sans text-xs">
                <thead className="border-b border-white/10 bg-white/[0.02] font-mono uppercase text-typography-subtle">
                  <tr>
                    <th className="py-4 pl-6 pr-4">Ref &amp; Status</th>
                    <th className="px-4 py-4">Customer &amp; Team</th>
                    <th className="px-4 py-4">Date &amp; Time</th>
                    <th className="px-4 py-4">Sport &amp; Service</th>
                    <th className="px-4 py-4">Ground</th>
                    <th className="px-4 py-4">Estimate</th>
                    <th className="py-4 pl-4 pr-6 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {filteredBookings.map((b) => (
                    <tr
                      key={`${b.ref}-${b.received}`}
                      onClick={() => setSelectedBooking(b)}
                      className="cursor-pointer transition-colors hover:bg-white/[0.03]"
                    >
                      <td className="py-4 pl-6 pr-4">
                        <div className="font-mono font-bold text-white">{b.ref}</div>
                        <div className="mt-1">
                          <StatusBadge status={b.status} size="sm" />
                        </div>
                      </td>
                      <td className="px-4 py-4">
                        <div className="font-semibold text-white">{b.name}</div>
                        <div className="text-typography-muted">{b.team || b.phone || '—'}</div>
                      </td>
                      <td className="px-4 py-4">
                        <div className="text-white">{b.matchDateDisplay || b.matchDate}</div>
                        <div className="font-mono text-typography-subtle">
                          {b.kickoff} ({b.hours}h)
                        </div>
                      </td>
                      <td className="px-4 py-4">
                        <div className="text-white">{b.sport}</div>
                        <div className="text-typography-muted">{b.service}</div>
                      </td>
                      <td className="px-4 py-4">
                        <div className="max-w-[200px] truncate text-white">{b.ground}</div>
                        {b.mapPin && (
                          <a
                            href={b.mapPin}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1 font-mono text-[10px] text-brand-red hover:underline"
                          >
                            <MapPin className="h-3 w-3" /> Maps Pin
                          </a>
                        )}
                      </td>
                      <td className="px-4 py-4">
                        <div className="font-mono font-bold text-white">
                          ₹{b.estTotal.toLocaleString('en-IN')}
                        </div>
                        <div className="font-mono text-[11px] text-emerald-400">
                          Adv: ₹{b.advance.toLocaleString('en-IN')}
                        </div>
                      </td>
                      <td className="py-4 pl-4 pr-6 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedBooking(b);
                          }}
                          className="rounded-lg border border-white/10 px-3 py-1.5 font-mono text-xs text-typography-muted hover:border-white/25 hover:text-white"
                        >
                          Manage
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      <BookingDetailModal
        booking={selectedBooking}
        onClose={() => setSelectedBooking(null)}
        onUpdated={(updated) => setSelectedBooking(updated)}
      />
    </div>
  );
};
