import React, { useMemo, useState } from 'react';
import { ApiError } from '@/services/apiClient';
import { useAdminSnapshot } from '@/hooks/useAdminSnapshot';
import { BookingRecord } from '@/types';
import { StatusBadge } from '@/components/common/StatusBadge';
import { EmptyState } from '@/components/common/EmptyState';
import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';
import { SyncStatusBar } from '@/components/common/SyncStatusBar';
import { BookingDetailModal } from '@/components/common/BookingDetailModal';
import { CreditCard, Info, AlertCircle } from 'lucide-react';

export const PaymentsPage: React.FC = () => {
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

  const summary = useMemo(() => {
    const bookings = snapshot?.bookings ?? [];
    const confirmedAwaitingAdvance = bookings.filter((b) => b.status === 'Confirmed');
    const advancePaid = bookings.filter((b) => b.status === 'Advance paid');
    const completed = bookings.filter((b) => b.status === 'Completed');

    const expectedAdvancesSum = confirmedAwaitingAdvance.reduce((acc, b) => acc + b.advance, 0);
    const markedAdvancePaidEst = advancePaid.reduce((acc, b) => acc + b.advance, 0);
    const outstandingBalanceEst = advancePaid.reduce(
      (acc, b) => acc + Math.max(0, b.estTotal - b.advance),
      0
    );
    const completedEstimatedTotal = completed.reduce((acc, b) => acc + b.estTotal, 0);

    return {
      confirmedAwaitingAdvance,
      advancePaid,
      completed,
      expectedAdvancesSum,
      markedAdvancePaidEst,
      outstandingBalanceEst,
      completedEstimatedTotal,
      activePaymentRows: [...advancePaid, ...confirmedAwaitingAdvance, ...completed],
    };
  }, [snapshot]);

  const errorMessage =
    error instanceof ApiError || error instanceof Error ? error.message : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="font-heading text-3xl font-extrabold tracking-tight text-white md:text-4xl">
            PAYMENT TRACKING
          </h1>
          <p className="text-xs font-mono text-typography-muted">
            Derived strictly from Bookings sheet Est. total, Advance, and Status columns
          </p>
        </div>

        <SyncStatusBar
          dataUpdatedAt={dataUpdatedAt}
          isFetching={isFetching}
          onRefresh={() => refetch()}
        />
      </div>

      <div className="flex items-start gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-xs text-typography-muted">
        <Info className="h-4 w-4 shrink-0 mt-0.5 text-brand-red" />
        <p className="leading-relaxed">
          <strong>Schema Scope Note:</strong> The existing Google Sheet records booking{' '}
          <code className="font-mono text-white">Est. total (₹)</code>,{' '}
          <code className="font-mono text-white">Advance (₹)</code>, and{' '}
          <code className="font-mono text-white">Status</code>. It does not store separate UPI
          transaction IDs or verified cash-receipt columns. Values below represent{' '}
          <strong>booking estimates grouped by recorded status</strong> rather than bank-reconciled
          revenue.
        </p>
      </div>

      {isError && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-xs text-red-300">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <p>{errorMessage || 'Unable to sync payment estimates.'}</p>
        </div>
      )}

      {isLoading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <LoadingSkeleton className="h-28" count={3} />
        </div>
      ) : isError ? null : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-amber-500/30 bg-dark-card p-5">
              <span className="font-mono text-[10px] uppercase tracking-wider text-amber-400">
                Awaiting Advance ({summary.confirmedAwaitingAdvance.length})
              </span>
              <p className="mt-2 font-heading text-3xl font-bold text-white">
                ₹{summary.expectedAdvancesSum.toLocaleString('en-IN')}
              </p>
              <p className="mt-1 text-xs text-typography-faint">
                Est. 50% advance for Confirmed bookings
              </p>
            </div>

            <div className="rounded-2xl border border-emerald-500/30 bg-dark-card p-5">
              <span className="font-mono text-[10px] uppercase tracking-wider text-emerald-400">
                Marked &ldquo;Advance Paid&rdquo; ({summary.advancePaid.length})
              </span>
              <p className="mt-2 font-heading text-3xl font-bold text-white">
                ₹{summary.markedAdvancePaidEst.toLocaleString('en-IN')}
              </p>
              <p className="mt-1 text-xs text-typography-faint">
                Est. remaining balance on delivery: ₹
                {summary.outstandingBalanceEst.toLocaleString('en-IN')}
              </p>
            </div>

            <div className="rounded-2xl border border-white/10 bg-dark-card p-5">
              <span className="font-mono text-[10px] uppercase tracking-wider text-typography-subtle">
                Marked &ldquo;Completed&rdquo; ({summary.completed.length})
              </span>
              <p className="mt-2 font-heading text-3xl font-bold text-white">
                ₹{summary.completedEstimatedTotal.toLocaleString('en-IN')}
              </p>
              <p className="mt-1 text-xs text-typography-faint">
                Est. booking value of completed matches
              </p>
            </div>
          </div>

          {summary.activePaymentRows.length === 0 ? (
            <EmptyState
              icon={CreditCard}
              title="No Confirmed or Paid Bookings Yet"
              description="Once bookings move to Confirmed, Advance paid, or Completed, their estimates and balances appear here."
            />
          ) : (
            <div className="space-y-3">
              {summary.activePaymentRows.map((b) => {
                const balance =
                  b.status === 'Advance paid'
                    ? Math.max(0, b.estTotal - b.advance)
                    : b.status === 'Confirmed'
                    ? b.estTotal
                    : 0;
                return (
                  <button
                    key={`${b.ref}-${b.received}`}
                    type="button"
                    onClick={() => setSelectedBooking(b)}
                    className="w-full text-left flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between rounded-2xl border border-white/10 bg-dark-card/90 p-4 hover:border-white/25 transition-all"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-white">{b.ref}</span>
                        <StatusBadge status={b.status} size="sm" />
                      </div>
                      <p className="text-sm font-semibold text-white">
                        {b.name} {b.team ? `· ${b.team}` : ''}
                      </p>
                      <p className="text-xs text-typography-faint">
                        {b.matchDateDisplay || b.matchDate} · {b.sport}
                      </p>
                    </div>

                    <div className="flex items-center gap-5 font-mono text-xs sm:text-right">
                      <div>
                        <span className="block text-[10px] text-typography-faint">EST. TOTAL</span>
                        <span className="font-bold text-white">
                          ₹{b.estTotal.toLocaleString('en-IN')}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] text-typography-faint">50% ADV</span>
                        <span className="text-emerald-400">
                          ₹{b.advance.toLocaleString('en-IN')}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] text-typography-faint">EST. BAL</span>
                        <span className="text-amber-300">₹{balance.toLocaleString('en-IN')}</span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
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
