import React, { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';
import { apiClient, ApiError, createOperationId } from '@/services/apiClient';
import { useNetworkStatus } from '@/hooks/useNetworkStatus';
import { ADMIN_SNAPSHOT_QUERY_KEY, useAdminSnapshot } from '@/hooks/useAdminSnapshot';
import { BookingStatus, ENQUIRY_STATUSES, EnquiryRecord } from '@/types';
import { StatusBadge } from '@/components/common/StatusBadge';
import { EmptyState } from '@/components/common/EmptyState';
import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';
import { SyncStatusBar } from '@/components/common/SyncStatusBar';
import {
  HelpCircle,
  Mail,
  Phone,
  MessageSquare,
  Search,
  Save,
  X,
  AlertCircle,
  CheckCircle2,
  WifiOff,
} from 'lucide-react';
import clsx from 'clsx';

export const EnquiriesPage: React.FC = () => {
  const { getIdToken } = useAuth();
  const isOnline = useNetworkStatus();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<BookingStatus | 'All'>('All');
  const [selectedEnquiry, setSelectedEnquiry] = useState<EnquiryRecord | null>(null);
  const [draftStatus, setDraftStatus] = useState<BookingStatus>('New');
  const [draftNotes, setDraftNotes] = useState('');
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

  const enquiries = useMemo(() => snapshot?.enquiries ?? [], [snapshot]);

  const openModal = (q: EnquiryRecord) => {
    setSelectedEnquiry(q);
    setDraftStatus(q.status);
    setDraftNotes(q.internalNotes || '');
    setFeedback(null);
  };

  const updateMutation = useMutation({
    mutationFn: async (payload: {
      id: string;
      status: BookingStatus;
      expectedStatus: BookingStatus;
      internalNotes: string;
      operationId: string;
    }) => {
      const token = await getIdToken();
      return apiClient.updateEnquiry(token, payload);
    },
    onSuccess: (updated) => {
      setSelectedEnquiry(updated);
      setFeedback({
        type: 'success',
        message: `Verified in Google Sheets: Enquiry status updated to "${updated.status}".`,
      });
      queryClient.invalidateQueries({ queryKey: ADMIN_SNAPSHOT_QUERY_KEY });
    },
    onError: (err: unknown) => {
      setFeedback({
        type: 'error',
        message:
          err instanceof ApiError || err instanceof Error
            ? err.message
            : 'Failed to update enquiry.',
      });
    },
  });

  const filtered = useMemo(() => {
    const query = search.toLowerCase().trim();
    return enquiries.filter((item) => {
      if (statusFilter !== 'All' && item.status !== statusFilter) return false;
      if (!query) return true;
      return (
        item.name.toLowerCase().includes(query) ||
        item.topic.toLowerCase().includes(query) ||
        item.email.toLowerCase().includes(query) ||
        item.phone.includes(query) ||
        item.message.toLowerCase().includes(query)
      );
    });
  }, [enquiries, search, statusFilter]);

  const errorMessage =
    error instanceof ApiError || error instanceof Error ? error.message : null;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="font-heading text-3xl font-extrabold tracking-tight text-white md:text-4xl">
            CUSTOMER ENQUIRIES
          </h1>
          <p className="text-xs font-mono text-typography-muted">
            {isError
              ? 'Synchronization failed'
              : `Contact messages from SportsAlgo website (${filtered.length} shown)`}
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
          <p>{errorMessage || 'Failed to sync customer enquiries.'}</p>
        </div>
      )}

      <div className="space-y-3 rounded-2xl border border-white/10 bg-dark-card/80 p-4">
        <div className="relative max-w-md">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-typography-faint" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, topic, email, message..."
            className="w-full rounded-xl border border-white/10 bg-dark-field py-2.5 pl-10 pr-4 text-xs text-white placeholder-typography-faint focus:border-brand-red focus:outline-none"
          />
        </div>

        <div className="flex gap-2 overflow-x-auto pb-1">
          {(['All', ...ENQUIRY_STATUSES] as const).map((s) => (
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
        <LoadingSkeleton className="h-28" count={3} />
      ) : isError ? null : filtered.length === 0 ? (
        <EmptyState
          icon={HelpCircle}
          title="No Enquiries Found"
          description="Inbound customer contact messages will appear here once synced."
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((q) => (
            <button
              key={q.id}
              type="button"
              onClick={() => openModal(q)}
              className="w-full text-left rounded-3xl border border-white/10 bg-dark-card/90 p-5 hover:border-white/25 transition-all"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="font-mono text-xs text-brand-red uppercase tracking-wider font-bold">
                    {q.topic || 'General Enquiry'}
                  </span>
                  <h3 className="text-base font-bold text-white mt-0.5">{q.name}</h3>
                </div>
                <StatusBadge status={q.status} size="sm" />
              </div>

              <p className="mt-3 text-xs sm:text-sm text-typography-soft leading-relaxed bg-white/[0.02] p-3.5 rounded-2xl border border-white/5 line-clamp-3">
                {q.message}
              </p>

              <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-typography-muted">
                {q.phone && (
                  <span className="flex items-center gap-1.5">
                    <Phone className="h-3.5 w-3.5" /> {q.phone}
                  </span>
                )}
                {q.email && (
                  <span className="flex items-center gap-1.5">
                    <Mail className="h-3.5 w-3.5" /> {q.email}
                  </span>
                )}
                <span className="ml-auto font-mono text-[11px] text-typography-faint">
                  {q.receivedDisplay || q.received}
                </span>
              </div>
            </button>
          ))}
        </div>
      )}

      {selectedEnquiry && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-4 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
        >
          <div className="relative w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-3xl border border-white/15 bg-dark-card p-5 sm:p-6 shadow-2xl space-y-5">
            <div className="flex items-start justify-between border-b border-white/10 pb-4">
              <div>
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-xs font-bold text-brand-red uppercase">
                    {selectedEnquiry.topic || 'General Enquiry'}
                  </span>
                  <StatusBadge status={selectedEnquiry.status} size="sm" />
                </div>
                <h3 className="mt-1 text-lg font-bold text-white">{selectedEnquiry.name}</h3>
                <p className="font-mono text-[11px] text-typography-faint">
                  Received: {selectedEnquiry.receivedDisplay || selectedEnquiry.received}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedEnquiry(null)}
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

            <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-4 space-y-3 text-xs">
              <p className="text-sm text-white leading-relaxed">{selectedEnquiry.message}</p>

              <div className="flex flex-wrap gap-2 pt-2 border-t border-white/5">
                {selectedEnquiry.phone && (
                  <>
                    <a
                      href={`tel:${selectedEnquiry.phone}`}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 font-mono text-xs text-white"
                    >
                      <Phone className="h-3.5 w-3.5" /> Call
                    </a>
                    <a
                      href={`https://wa.me/${selectedEnquiry.phone.replace(/[^0-9]/g, '')}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 font-mono text-xs text-white"
                    >
                      <MessageSquare className="h-3.5 w-3.5" /> WhatsApp
                    </a>
                  </>
                )}
                {selectedEnquiry.email && (
                  <a
                    href={`mailto:${selectedEnquiry.email}?subject=${encodeURIComponent(
                      `Re: SportsAlgo — ${selectedEnquiry.topic}`
                    )}`}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 font-mono text-xs text-white"
                  >
                    <Mail className="h-3.5 w-3.5" /> Email
                  </a>
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-4 space-y-4">
              <div>
                <label className="block font-mono text-[10px] uppercase tracking-wider text-typography-subtle mb-2">
                  Update Follow-Up Status
                </label>
                <div className="flex flex-wrap gap-2">
                  {ENQUIRY_STATUSES.map((s) => (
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
                  htmlFor="enquiry-internal-notes"
                  className="block font-mono text-[10px] uppercase tracking-wider text-typography-subtle mb-1.5"
                >
                  Internal Notes (Sheet Column H)
                </label>
                <textarea
                  id="enquiry-internal-notes"
                  rows={3}
                  disabled={!isOnline || updateMutation.isPending}
                  value={draftNotes}
                  onChange={(e) => setDraftNotes(e.target.value)}
                  placeholder="Called customer back, sent brochure..."
                  className="w-full rounded-xl border border-white/10 bg-dark-field px-3.5 py-2.5 text-xs text-white placeholder-typography-faint focus:border-brand-red focus:outline-none"
                />
              </div>

              {!isOnline && (
                <div className="flex items-center gap-2 text-xs text-red-300 font-mono">
                  <WifiOff className="h-3.5 w-3.5" />
                  <span>Offline — updates disabled.</span>
                </div>
              )}

              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setSelectedEnquiry(null)}
                  className="rounded-xl border border-white/10 px-4 py-2 font-mono text-xs text-typography-muted"
                >
                  Close
                </button>
                <button
                  type="button"
                  disabled={
                    !isOnline ||
                    updateMutation.isPending ||
                    (draftStatus === selectedEnquiry.status &&
                      draftNotes === (selectedEnquiry.internalNotes || ''))
                  }
                  onClick={() =>
                    updateMutation.mutate({
                      id: selectedEnquiry.id,
                      status: draftStatus,
                      expectedStatus: selectedEnquiry.status,
                      internalNotes: draftNotes,
                      operationId: createOperationId(),
                    })
                  }
                  className="inline-flex items-center gap-2 rounded-xl bg-brand-red px-5 py-2 font-mono text-xs font-semibold uppercase text-white hover:bg-brand-redHover disabled:opacity-40"
                >
                  <Save className="h-3.5 w-3.5" />
                  {updateMutation.isPending ? 'Saving...' : 'Save to Sheet'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
