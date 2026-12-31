import React, { useState, useEffect } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  BOOKING_STATUSES,
  BookingRecord,
  BookingStatus,
} from '@/types';
import { useAuth } from '@/context/AuthContext';
import { apiClient, ApiError, createOperationId } from '@/services/apiClient';
import { useNetworkStatus } from '@/hooks/useNetworkStatus';
import { ADMIN_SNAPSHOT_QUERY_KEY } from '@/hooks/useAdminSnapshot';
import { StatusBadge } from '@/components/common/StatusBadge';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import {
  X,
  Phone,
  Mail,
  MapPin,
  MessageSquare,
  Save,
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  WifiOff,
} from 'lucide-react';
import clsx from 'clsx';

interface BookingDetailModalProps {
  booking: BookingRecord | null;
  onClose: () => void;
  onUpdated?: (updated: BookingRecord) => void;
}

export const BookingDetailModal: React.FC<BookingDetailModalProps> = ({
  booking,
  onClose,
  onUpdated,
}) => {
  const { getIdToken } = useAuth();
  const isOnline = useNetworkStatus();
  const queryClient = useQueryClient();

  const [draftStatus, setDraftStatus] = useState<BookingStatus>('New');
  const [draftNotes, setDraftNotes] = useState('');
  const [draftTotal, setDraftTotal] = useState('');
  const [draftAdvance, setDraftAdvance] = useState('');
  const [advanceTouched, setAdvanceTouched] = useState(false);
  const [draftAdminNote, setDraftAdminNote] = useState('');
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  useEffect(() => {
    if (booking) {
      setDraftStatus(booking.status);
      setDraftNotes(booking.internalNotes || '');
      const initialTotal = booking.totalAmount ?? booking.estTotal ?? 0;
      const initialAdvance =
        booking.advanceAmount ?? (initialTotal > 0 ? Math.round(initialTotal / 2) : 0);
      setDraftTotal(initialTotal > 0 ? String(initialTotal) : '');
      setDraftAdvance(initialTotal > 0 ? String(initialAdvance) : '');
      setAdvanceTouched(false);
      setDraftAdminNote(booking.adminNote || '');
      setFeedback(null);
      setConfirmCancelOpen(false);
    }
  }, [booking]);

  const updateMutation = useMutation({
    mutationFn: async (payload: {
      ref: string;
      status?: BookingStatus;
      expectedStatus: BookingStatus;
      internalNotes: string;
      totalAmount?: number;
      advanceAmount?: number;
      adminNote?: string;
      sendConfirmationEmail?: boolean;
      operationId: string;
    }) => {
      const token = await getIdToken();
      return apiClient.updateBooking(token, payload);
    },
    onSuccess: (updated) => {
      if (updated.emailSent === true) {
        setFeedback({
          type: 'success',
          message: `Quote saved (₹${(updated.totalAmount ?? updated.estTotal).toLocaleString('en-IN')}) and confirmation email sent to ${updated.email || 'customer'}.`,
        });
      } else if (updated.emailSent === false) {
        setFeedback({
          type: 'error',
          message: `Quote saved in Supabase, but email failed: ${updated.emailError || 'Check Resend domain/API key.'}`,
        });
      } else {
        setFeedback({
          type: 'success',
          message: `Verified in Supabase: ${updated.ref} updated to "${updated.status}".`,
        });
      }
      setConfirmCancelOpen(false);
      queryClient.invalidateQueries({ queryKey: ADMIN_SNAPSHOT_QUERY_KEY });
      onUpdated?.(updated);
    },
    onError: (err: unknown) => {
      setConfirmCancelOpen(false);
      const msg =
        err instanceof ApiError || err instanceof Error
          ? err.message
          : 'Failed to update booking in Supabase.';
      setFeedback({ type: 'error', message: msg });
    },
  });

  if (!booking) return null;

  const hasChanges =
    draftStatus !== booking.status || draftNotes !== (booking.internalNotes || '');

  const isPaid = (booking.amountPaid || 0) > 0;
  const canQuote =
    !isPaid &&
    (!booking.rawStatus ||
      booking.rawStatus === 'requested' ||
      booking.rawStatus === 'awaiting_advance');

  const handleSave = () => {
    if (!isOnline || booking.duplicateRef) return;
    if (draftStatus === 'Cancelled' && booking.status !== 'Cancelled') {
      setConfirmCancelOpen(true);
      return;
    }
    updateMutation.mutate({
      ref: booking.ref,
      status: draftStatus,
      expectedStatus: booking.status,
      internalNotes: draftNotes,
      operationId: createOperationId(),
    });
  };

  const handleConfirmQuote = () => {
    if (!isOnline || booking.duplicateRef || !canQuote) return;
    const total = Math.round(Number(draftTotal.replace(/[^0-9]/g, '')));
    if (!Number.isFinite(total) || total < 1) {
      setFeedback({ type: 'error', message: 'Enter a valid Final Total in rupees (at least ₹1).' });
      return;
    }
    const rawAdv = draftAdvance.replace(/[^0-9]/g, '');
    const advance = rawAdv === '' ? Math.round(total / 2) : Math.round(Number(rawAdv));
    if (!Number.isFinite(advance) || advance < 0 || advance > total) {
      setFeedback({
        type: 'error',
        message: 'Advance amount cannot be negative or greater than the Final Total.',
      });
      return;
    }
    updateMutation.mutate({
      ref: booking.ref,
      expectedStatus: booking.status,
      internalNotes: draftNotes,
      totalAmount: total,
      advanceAmount: advance,
      adminNote: draftAdminNote,
      sendConfirmationEmail: true,
      operationId: createOperationId(),
    });
  };

  const cleanPhone = booking.phone.replace(/[^0-9]/g, '');
  const mapsUrl =
    booking.mapPin ||
    (booking.ground
      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(booking.ground)}`
      : '');

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-4 backdrop-blur-md"
        role="dialog"
        aria-modal="true"
      >
        <div className="relative w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-3xl border border-white/15 bg-dark-card p-5 sm:p-6 shadow-2xl">
          <div className="flex items-start justify-between border-b border-white/10 pb-4">
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h3 className="font-mono text-xl font-bold text-white">{booking.ref || 'NO-REF'}</h3>
                <StatusBadge status={booking.status} />
              </div>
              <p className="mt-1 font-mono text-[11px] text-typography-faint">
                Received: {booking.receivedDisplay || booking.received || 'Unknown'}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="rounded-full p-1.5 text-typography-faint hover:bg-white/5 hover:text-white transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {booking.duplicateRef && (
            <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-red-500/30 bg-red-500/10 p-3.5 text-xs text-red-300">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <p>
                <strong>Duplicate Reference Detected:</strong> Multiple records share{' '}
                <span className="font-mono">{booking.ref}</span>. Updates are blocked to prevent
                modifying the wrong record. Resolve duplicates in Supabase first.
              </p>
            </div>
          )}

          {feedback && (
            <div
              className={clsx(
                'mt-4 flex items-start gap-2.5 rounded-2xl border p-3.5 text-xs',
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
              <p className="leading-relaxed">{feedback.message}</p>
            </div>
          )}

          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 text-xs">
            <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-4 space-y-2">
              <span className="font-mono text-[10px] uppercase tracking-wider text-typography-subtle">
                Customer &amp; Contact
              </span>
              <p className="text-sm font-bold text-white">{booking.name || 'Unnamed Customer'}</p>
              <p className="text-typography-muted">{booking.team || 'Individual / No team'}</p>
              <div className="pt-2 space-y-1.5 text-typography-muted">
                <div className="flex items-center gap-2">
                  <Phone className="h-3.5 w-3.5 text-typography-faint" />
                  <span>{booking.phone || 'Not provided'}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Mail className="h-3.5 w-3.5 text-typography-faint" />
                  <span className="truncate">{booking.email || 'Not provided'}</span>
                </div>
                <div className="text-[11px] text-typography-faint">
                  WhatsApp Updates:{' '}
                  <strong className="text-white">{booking.whatsappUpdates || '—'}</strong>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-4 space-y-2">
              <span className="font-mono text-[10px] uppercase tracking-wider text-typography-subtle">
                Match &amp; Pricing
              </span>
              <p className="text-sm font-bold text-white">
                {booking.sport || 'Sport N/A'} · {booking.service || 'Service N/A'}
              </p>
              <p className="text-typography-muted">
                {booking.matchDateDisplay || booking.matchDate || 'Date TBD'} ·{' '}
                <span className="font-mono text-white">{booking.kickoff || 'Time TBD'}</span> (
                {booking.hours}h · {booking.rate || 'Standard'})
              </p>
              <div className="pt-2 flex items-center justify-between border-t border-white/5">
                <div>
                  <span className="block text-[10px] text-typography-faint font-mono">
                    EST. TOTAL
                  </span>
                  <span className="font-mono text-sm font-bold text-white">
                    ₹{booking.estTotal.toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="text-right">
                  <span className="block text-[10px] text-typography-faint font-mono">
                    50% ADVANCE
                  </span>
                  <span className="font-mono text-sm font-bold text-emerald-400">
                    ₹{booking.advance.toLocaleString('en-IN')}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-4 rounded-2xl border border-white/10 bg-white/[0.02] p-4 space-y-3 text-xs">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="font-mono text-[10px] uppercase tracking-wider text-typography-subtle">
                  Ground / Venue
                </span>
                <p className="mt-1 text-sm font-medium text-white">
                  {booking.ground || 'No ground specified'}
                </p>
              </div>
              {mapsUrl && (
                <a
                  href={mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2 font-mono text-[11px] text-white hover:border-brand-red hover:text-brand-red transition-colors"
                >
                  <MapPin className="h-3.5 w-3.5 text-brand-red" />
                  <span>Open Maps</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>

            {booking.notes && (
              <div className="border-t border-white/5 pt-2.5">
                <span className="font-mono text-[10px] uppercase tracking-wider text-typography-subtle">
                  Customer Notes
                </span>
                <p className="mt-1 text-typography-soft leading-relaxed">{booking.notes}</p>
              </div>
            )}

            {cleanPhone && (
              <div className="flex flex-wrap gap-2 pt-2 border-t border-white/5">
                <a
                  href={`tel:${booking.phone}`}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 font-mono text-xs text-white hover:bg-white/10 transition-colors"
                >
                  <Phone className="h-3.5 w-3.5" />
                  Call Customer
                </a>
                <a
                  href={`https://wa.me/${cleanPhone}?text=${encodeURIComponent(
                    `Hi ${booking.name || ''}, this is SportsAlgo regarding your booking ${booking.ref} (${booking.sport} on ${booking.matchDateDisplay || booking.matchDate} at ${booking.kickoff}).`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 font-mono text-xs font-semibold text-white hover:bg-emerald-500 transition-colors"
                >
                  <MessageSquare className="h-3.5 w-3.5" />
                  WhatsApp Customer
                </a>
              </div>
            )}
          </div>

          <div className="mt-5 rounded-2xl border border-white/10 bg-white/[0.02] p-4 space-y-4">
            <div className="border-b border-white/10 pb-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="block font-mono text-[10px] uppercase tracking-wider text-typography-subtle">
                  Final Quote &amp; Customer Confirmation Email
                </span>
                {isPaid && (
                  <span className="rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-0.5 font-mono text-[10px] text-emerald-300">
                    Paid ₹{(booking.amountPaid || 0).toLocaleString('en-IN')} · Locked
                  </span>
                )}
              </div>

              {canQuote ? (
                <>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="booking-final-total"
                        className="block font-mono text-[10px] uppercase tracking-wider text-typography-faint mb-1"
                      >
                        Final Total (₹)
                      </label>
                      <input
                        id="booking-final-total"
                        type="number"
                        min={1}
                        step={1}
                        disabled={!isOnline || updateMutation.isPending}
                        value={draftTotal}
                        onChange={(e) => {
                          const val = e.target.value;
                          setDraftTotal(val);
                          if (!advanceTouched) {
                            const num = Math.round(Number(val));
                            setDraftAdvance(num > 0 ? String(Math.round(num / 2)) : '');
                          }
                        }}
                        placeholder={String(booking.estTotal || 0)}
                        className="w-full rounded-xl border border-white/10 bg-dark-field px-3.5 py-2 font-mono text-xs text-white placeholder-typography-faint focus:border-brand-red focus:outline-none disabled:opacity-50"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="booking-final-advance"
                        className="block font-mono text-[10px] uppercase tracking-wider text-typography-faint mb-1"
                      >
                        Advance (₹) · Auto 50%
                      </label>
                      <input
                        id="booking-final-advance"
                        type="number"
                        min={0}
                        step={1}
                        disabled={!isOnline || updateMutation.isPending}
                        value={draftAdvance}
                        onChange={(e) => {
                          setAdvanceTouched(true);
                          setDraftAdvance(e.target.value);
                        }}
                        placeholder="50% of total"
                        className="w-full rounded-xl border border-white/10 bg-dark-field px-3.5 py-2 font-mono text-xs text-white placeholder-typography-faint focus:border-brand-red focus:outline-none disabled:opacity-50"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="booking-customer-note"
                      className="block font-mono text-[10px] uppercase tracking-wider text-typography-faint mb-1"
                    >
                      Note to Customer (optional, included in email)
                    </label>
                    <input
                      id="booking-customer-note"
                      type="text"
                      maxLength={600}
                      disabled={!isOnline || updateMutation.isPending}
                      value={draftAdminNote}
                      onChange={(e) => setDraftAdminNote(e.target.value)}
                      placeholder="e.g. Partner ground discount applied. Please arrive 15 minutes early."
                      className="w-full rounded-xl border border-white/10 bg-dark-field px-3.5 py-2 text-xs text-white placeholder-typography-faint focus:border-brand-red focus:outline-none disabled:opacity-50"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="font-mono text-[11px] text-typography-faint">
                      Saves quote, confirms slot &amp; sends Resend payment link email.
                    </span>
                    <button
                      type="button"
                      disabled={
                        !isOnline ||
                        Boolean(booking.duplicateRef) ||
                        updateMutation.isPending
                      }
                      onClick={handleConfirmQuote}
                      className="inline-flex items-center gap-2 rounded-xl bg-brand-red px-4 py-2 font-mono text-xs font-semibold uppercase tracking-wider text-white hover:bg-brand-redHover transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <Mail className="h-3.5 w-3.5" />
                      {updateMutation.isPending ? 'Sending...' : 'Confirm & Email Customer'}
                    </button>
                  </div>
                </>
              ) : (
                <p className="font-mono text-xs text-typography-muted">
                  {isPaid
                    ? 'Advance or full payment has already been recorded. Price changes are locked.'
                    : `Booking is currently "${booking.status}". Use the full portal for post-confirmation actions.`}
                </p>
              )}
            </div>

            <div>
              <label className="block font-mono text-[10px] uppercase tracking-wider text-typography-subtle mb-2">
                Update Booking Status
              </label>
              <div className="flex flex-wrap gap-2">
                <a href={'/admin-v4#booking='+encodeURIComponent(booking.ref)} className="w-full text-sm text-white underline">Manage quote, payments and match status</a>
                {BOOKING_STATUSES.filter(s=>s===booking.status || (['New','Contacted'].includes(booking.status) && ['New','Contacted','Cancelled'].includes(s))).map((s) => (
                  <button
                    key={s}
                    type="button"
                    disabled={!isOnline || updateMutation.isPending}
                    onClick={() => setDraftStatus(s)}
                    className={clsx(
                      'rounded-full px-3 py-1.5 font-mono text-xs transition-all',
                      draftStatus === s
                        ? 'bg-brand-red text-white font-bold shadow-sm'
                        : 'border border-white/10 text-typography-muted hover:border-white/25 hover:text-white',
                      (!isOnline || updateMutation.isPending) && 'opacity-50 cursor-not-allowed'
                    )}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="booking-internal-notes"
                className="block font-mono text-[10px] uppercase tracking-wider text-typography-subtle mb-1.5"
              >
                Internal Notes
              </label>
              <textarea
                id="booking-internal-notes"
                rows={3}
                disabled={!isOnline || updateMutation.isPending}
                value={draftNotes}
                onChange={(e) => setDraftNotes(e.target.value)}
                placeholder="Add coordinator assignment, advance UPI ref, camera crew notes..."
                className="w-full rounded-xl border border-white/10 bg-dark-field px-3.5 py-2.5 text-xs text-white placeholder-typography-faint focus:border-brand-red focus:outline-none disabled:opacity-50"
              />
            </div>

            {!isOnline && (
              <div className="flex items-center gap-2 text-xs text-red-300 font-mono">
                <WifiOff className="h-3.5 w-3.5" />
                <span>You are offline. Administrative updates are disabled until reconnected.</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-white/10 px-4 py-2 font-mono text-xs text-typography-muted hover:text-white transition-colors"
              >
                Close
              </button>
              <button
                type="button"
                disabled={
                  !isOnline ||
                  !hasChanges ||
                  Boolean(booking.duplicateRef) ||
                  updateMutation.isPending
                }
                onClick={handleSave}
                className="inline-flex items-center gap-2 rounded-xl bg-brand-red px-5 py-2 font-mono text-xs font-semibold uppercase tracking-wider text-white hover:bg-brand-redHover transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Save className="h-3.5 w-3.5" />
                {updateMutation.isPending ? 'Saving...' : 'Save changes'}
              </button>
            </div>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirmCancelOpen}
        title="Confirm Booking Cancellation"
        description={`Are you sure you want to mark booking ${booking.ref} (${booking.name}) as Cancelled? The record will remain preserved in Supabase.`}
        confirmLabel="Yes, Mark Cancelled"
        isBusy={updateMutation.isPending}
        onCancel={() => setConfirmCancelOpen(false)}
        onConfirm={() =>
          updateMutation.mutate({
            ref: booking.ref,
            status: 'Cancelled',
            expectedStatus: booking.status,
            internalNotes: draftNotes,
            operationId: createOperationId(),
          })
        }
      />
    </>
  );
};
