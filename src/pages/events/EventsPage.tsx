import React, { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';
import { apiClient, ApiError, createOperationId } from '@/services/apiClient';
import { useNetworkStatus } from '@/hooks/useNetworkStatus';
import { ADMIN_SNAPSHOT_QUERY_KEY, useAdminSnapshot } from '@/hooks/useAdminSnapshot';
import { BOOKING_STATUSES, BookingStatus, EventRequestRecord } from '@/types';
import { StatusBadge } from '@/components/common/StatusBadge';
import { EmptyState } from '@/components/common/EmptyState';
import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';
import { SyncStatusBar } from '@/components/common/SyncStatusBar';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import {
  Building2,
  Search,
  Calendar,
  Phone,
  Mail,
  MessageSquare,
  X,
  Save,
  AlertCircle,
  CheckCircle2,
  WifiOff,
} from 'lucide-react';
import clsx from 'clsx';

export const EventsPage: React.FC = () => {
  const { getIdToken } = useAuth();
  const isOnline = useNetworkStatus();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<BookingStatus | 'All'>('All');
  const [selectedEvent, setSelectedEvent] = useState<EventRequestRecord | null>(null);
  const [draftStatus, setDraftStatus] = useState<BookingStatus>('New');
  const [draftNotes, setDraftNotes] = useState('');
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  const {
    data: snapshot,
    isLoading,
    isFetching,
    isError,
    error,
    dataUpdatedAt,
    refetch,
  } = useAdminSnapshot();

  const events = useMemo(() => snapshot?.events ?? [], [snapshot]);

  const openModal = (ev: EventRequestRecord) => {
    setSelectedEvent(ev);
    setDraftStatus(ev.status);
    setDraftNotes(ev.internalNotes || '');
    setFeedback(null);
    setConfirmCancel(false);
  };

  const updateMutation = useMutation({
    mutationFn: async (payload: {
      ref: string;
      status: BookingStatus;
      expectedStatus: BookingStatus;
      internalNotes: string;
      operationId: string;
    }) => {
      const token = await getIdToken();
      return apiClient.updateEvent(token, payload);
    },
    onSuccess: (updated) => {
      setSelectedEvent(updated);
      setConfirmCancel(false);
      setFeedback({
        type: 'success',
        message: `Verified in Supabase: ${updated.ref} updated to "${updated.status}".`,
      });
      queryClient.invalidateQueries({ queryKey: ADMIN_SNAPSHOT_QUERY_KEY });
    },
    onError: (err: unknown) => {
      setConfirmCancel(false);
      setFeedback({
        type: 'error',
        message:
          err instanceof ApiError || err instanceof Error
            ? err.message
            : 'Failed to update event request.',
      });
    },
  });

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    return events.filter((e) => {
      if (statusFilter !== 'All' && e.status !== statusFilter) return false;
      if (!q) return true;
      return (
        e.ref.toLowerCase().includes(q) ||
        e.orgName.toLowerCase().includes(q) ||
        e.contact.toLowerCase().includes(q) ||
        e.venue.toLowerCase().includes(q) ||
        e.event.toLowerCase().includes(q)
      );
    });
  }, [events, search, statusFilter]);

  const errorMessage =
    error instanceof ApiError || error instanceof Error ? error.message : null;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="font-heading text-3xl font-extrabold tracking-tight text-white md:text-4xl">
            SCHOOL &amp; VENUE REQUESTS
          </h1>
          <p className="text-xs font-mono text-typography-muted">
            {isError
              ? 'Synchronization failed'
              : `Tournaments, schools, and academy multi-day quotes (${filtered.length} shown)`}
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
          <p>{errorMessage || 'Failed to sync school and venue requests.'}</p>
        </div>
      )}

      <div className="space-y-3 rounded-2xl border border-white/10 bg-dark-card/80 p-4">
        <div className="relative max-w-md">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-typography-faint" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Ref, school, academy, contact, venue..."
            className="w-full rounded-xl border border-white/10 bg-dark-field py-2.5 pl-10 pr-4 text-xs text-white placeholder-typography-faint focus:border-brand-red focus:outline-none"
          />
        </div>

        <div className="flex gap-2 overflow-x-auto pb-1">
          {(['All', ...BOOKING_STATUSES] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatusFilter(s)}
              className={clsx(
                'shrink-0 rounded-full px-3.5 py-1.5 font-mono text-xs uppercase tracking-wider transition-all',
                statusFilter === s
                  ? 'bg-brand-red font-bold text-white'
                  : 'border border-white/10 bg-dark-field text-typography-muted hover:text-white'
              )}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <LoadingSkeleton className="h-32" count={4} />
      ) : isError ? null : filtered.length === 0 ? (
        <EmptyState
          icon={Building2}
          title="No School or Venue Requests"
          description="Matching school, academy, or tournament coverage quotes will appear here."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filtered.map((ev) => (
            <button
              key={`${ev.ref}-${ev.received}`}
              type="button"
              onClick={() => openModal(ev)}
              className="text-left rounded-3xl border border-white/10 bg-dark-card/90 p-5 hover:border-white/25 transition-all"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <span className="font-mono text-xs font-bold text-white">{ev.ref}</span>
                  <h3 className="mt-1 truncate font-heading text-xl font-bold text-white">
                    {ev.orgName}
                  </h3>
                  <span className="inline-block font-mono text-[11px] text-brand-red uppercase">
                    {ev.orgType}
                  </span>
                </div>
                <StatusBadge status={ev.status} size="sm" />
              </div>

              <div className="mt-4 space-y-1.5 text-xs text-typography-muted">
                <p>
                  <strong className="text-white">Contact:</strong> {ev.contact}
                  {ev.role ? ` (${ev.role})` : ''}
                </p>
                <p className="truncate">
                  <strong className="text-white">Venue:</strong> {ev.venue || '—'}
                </p>
                <p className="truncate">
                  <strong className="text-white">Scope:</strong> {ev.service} · {ev.sports}
                </p>
                <div className="flex items-center gap-2 text-typography-faint pt-1">
                  <Calendar className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">
                    {ev.dates || `${ev.days} days · ${ev.totalHours}h total`}
                  </span>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3 text-[11px]">
                <span className="text-typography-faint">
                  Received: {ev.receivedDisplay || ev.received}
                </span>
                <span className="font-mono text-brand-red">Manage &rarr;</span>
              </div>
            </button>
          ))}
        </div>
      )}

      {selectedEvent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-4 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
        >
          <div className="relative w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-3xl border border-white/15 bg-dark-card p-5 sm:p-6 shadow-2xl space-y-5">
            <div className="flex items-start justify-between border-b border-white/10 pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <h3 className="font-mono text-xl font-bold text-white">{selectedEvent.ref}</h3>
                  <StatusBadge status={selectedEvent.status} />
                </div>
                <p className="mt-1 text-sm font-bold text-white">{selectedEvent.orgName}</p>
                <p className="font-mono text-[11px] text-typography-faint">
                  {selectedEvent.orgType} · Received {selectedEvent.receivedDisplay}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedEvent(null)}
                aria-label="Close modal"
                className="rounded-full p-1.5 text-typography-faint hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {feedback && (
              <div
                className={clsx(
                  'flex items-start gap-2.5 rounded-2xl border p-3.5 text-xs',
                  feedback.type === 'success'
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                    : 'border-red-500/30 bg-red-500/10 text-red-300'
                )}
              >
                {feedback.type === 'success' ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                )}
                <p>{feedback.message}</p>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-4 space-y-2">
                <span className="font-mono text-[10px] uppercase text-typography-subtle">
                  Coordinator Contact
                </span>
                <p className="text-sm font-bold text-white">
                  {selectedEvent.contact} {selectedEvent.role ? `(${selectedEvent.role})` : ''}
                </p>
                <div className="space-y-1 text-typography-muted">
                  <div className="flex items-center gap-2">
                    <Phone className="h-3.5 w-3.5" /> {selectedEvent.phone || '—'}
                  </div>
                  <div className="flex items-center gap-2">
                    <Mail className="h-3.5 w-3.5" /> {selectedEvent.email || '—'}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 pt-2">
                  {selectedEvent.phone && (
                    <>
                      <a
                        href={`tel:${selectedEvent.phone}`}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 font-mono text-xs text-white"
                      >
                        <Phone className="h-3.5 w-3.5" /> Call
                      </a>
                      <a
                        href={`https://wa.me/${selectedEvent.phone.replace(/[^0-9]/g, '')}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 font-mono text-xs text-white"
                      >
                        <MessageSquare className="h-3.5 w-3.5" /> WhatsApp
                      </a>
                    </>
                  )}
                </div>
              </div>

              <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-4 space-y-2">
                <span className="font-mono text-[10px] uppercase text-typography-subtle">
                  Event Requirements
                </span>
                <p className="text-sm font-bold text-white">
                  {selectedEvent.event || 'Coverage Quote'}
                </p>
                <p className="text-typography-muted">Venue: {selectedEvent.venue}</p>
                <p className="text-typography-muted">
                  Service: {selectedEvent.service} · {selectedEvent.sports}
                </p>
                <p className="text-typography-muted">
                  Schedule: {selectedEvent.days} days / {selectedEvent.totalHours} total hours
                </p>
                {selectedEvent.dates && (
                  <p className="text-[11px] text-typography-soft pt-1">{selectedEvent.dates}</p>
                )}
              </div>
            </div>

            {selectedEvent.notes && (
              <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-4 text-xs">
                <span className="font-mono text-[10px] uppercase text-typography-subtle">
                  Requester Notes
                </span>
                <p className="mt-1 text-typography-soft leading-relaxed">{selectedEvent.notes}</p>
              </div>
            )}

            <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-4 space-y-4">
              <div>
                <label className="block font-mono text-[10px] uppercase tracking-wider text-typography-subtle mb-2">
                  Update Request Status
                </label>
                <div className="flex flex-wrap gap-2">
                  <a href={'/admin-v4#booking='+encodeURIComponent(selectedEvent.ref)} className="w-full text-sm text-white underline">Manage quote, payments and match status</a>
                {BOOKING_STATUSES.filter(s=>s===selectedEvent.status || (['New','Contacted'].includes(selectedEvent.status) && ['New','Contacted','Cancelled'].includes(s))).map((s) => (
                    <button
                      key={s}
                      type="button"
                      disabled={!isOnline || updateMutation.isPending}
                      onClick={() => setDraftStatus(s)}
                      className={clsx(
                        'rounded-full px-3 py-1.5 font-mono text-xs transition-all',
                        draftStatus === s
                          ? 'bg-brand-red text-white font-bold'
                          : 'border border-white/10 text-typography-muted hover:text-white'
                      )}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label
                  htmlFor="event-internal-notes"
                  className="block font-mono text-[10px] uppercase tracking-wider text-typography-subtle mb-1.5"
                >
                  Internal Notes
                </label>
                <textarea
                  id="event-internal-notes"
                  rows={3}
                  disabled={!isOnline || updateMutation.isPending}
                  value={draftNotes}
                  onChange={(e) => setDraftNotes(e.target.value)}
                  placeholder="Quote sent, package pricing negotiated, coordinator assigned..."
                  className="w-full rounded-xl border border-white/10 bg-dark-field px-3.5 py-2.5 text-xs text-white placeholder-typography-faint focus:border-brand-red focus:outline-none"
                />
              </div>

              {!isOnline && (
                <div className="flex items-center gap-2 text-xs text-red-300 font-mono">
                  <WifiOff className="h-3.5 w-3.5" />
                  <span>Offline — updates disabled until connected.</span>
                </div>
              )}

              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setSelectedEvent(null)}
                  className="rounded-xl border border-white/10 px-4 py-2 font-mono text-xs text-typography-muted"
                >
                  Close
                </button>
                <button
                  type="button"
                  disabled={
                    !isOnline ||
                    updateMutation.isPending ||
                    (draftStatus === selectedEvent.status &&
                      draftNotes === (selectedEvent.internalNotes || ''))
                  }
                  onClick={() => {
                    if (draftStatus === 'Cancelled' && selectedEvent.status !== 'Cancelled') {
                      setConfirmCancel(true);
                      return;
                    }
                    updateMutation.mutate({
                      ref: selectedEvent.ref,
                      status: draftStatus,
                      expectedStatus: selectedEvent.status,
                      internalNotes: draftNotes,
                      operationId: createOperationId(),
                    });
                  }}
                  className="inline-flex items-center gap-2 rounded-xl bg-brand-red px-5 py-2 font-mono text-xs font-semibold uppercase text-white hover:bg-brand-redHover disabled:opacity-40"
                >
                  <Save className="h-3.5 w-3.5" />
                  {updateMutation.isPending ? 'Saving...' : 'Save changes'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmCancel}
        title="Confirm Request Cancellation"
        description={`Mark school/venue request ${selectedEvent?.ref} as Cancelled?`}
        confirmLabel="Yes, Mark Cancelled"
        isBusy={updateMutation.isPending}
        onCancel={() => setConfirmCancel(false)}
        onConfirm={() => {
          if (!selectedEvent) return;
          updateMutation.mutate({
            ref: selectedEvent.ref,
            status: 'Cancelled',
            expectedStatus: selectedEvent.status,
            internalNotes: draftNotes,
            operationId: createOperationId(),
          });
        }}
      />
    </div>
  );
};
