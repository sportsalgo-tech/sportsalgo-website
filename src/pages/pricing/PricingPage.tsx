import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  IndianRupee,
  Clock,
  CheckCircle2,
  AlertCircle,
  Edit3,
  Eye,
  ArrowRight,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import clsx from 'clsx';
import { useAuth } from '@/context/AuthContext';
import { apiClient, ApiError, PricingConfig } from '@/services/apiClient';
import { useNetworkStatus } from '@/hooks/useNetworkStatus';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';

type TabKey = 'current' | 'change';

interface RateFieldSpec {
  key: keyof Omit<PricingConfig, 'updatedAt' | 'updatedBy' | 'partnerDiscountPct'>;
  pkg: string;
  tier: 'Non-Peak (00:00–18:00)' | 'Peak (18:00–24:00 & Weekends)';
  shortLabel: string;
}

const RATE_FIELDS: RateFieldSpec[] = [
  {
    key: 'coverageOff',
    pkg: 'Match Coverage',
    tier: 'Non-Peak (00:00–18:00)',
    shortLabel: 'Match Coverage · Non-Peak',
  },
  {
    key: 'coveragePeak',
    pkg: 'Match Coverage',
    tier: 'Peak (18:00–24:00 & Weekends)',
    shortLabel: 'Match Coverage · Peak',
  },
  {
    key: 'highlightsOff',
    pkg: 'Coverage + Highlights',
    tier: 'Non-Peak (00:00–18:00)',
    shortLabel: 'Coverage + Highlights · Non-Peak',
  },
  {
    key: 'highlightsPeak',
    pkg: 'Coverage + Highlights',
    tier: 'Peak (18:00–24:00 & Weekends)',
    shortLabel: 'Coverage + Highlights · Peak',
  },
  {
    key: 'completeOff',
    pkg: 'Coverage + Highlights + Livestream',
    tier: 'Non-Peak (00:00–18:00)',
    shortLabel: 'Complete Package · Non-Peak',
  },
  {
    key: 'completePeak',
    pkg: 'Coverage + Highlights + Livestream',
    tier: 'Peak (18:00–24:00 & Weekends)',
    shortLabel: 'Complete Package · Peak',
  },
];

const PACKAGE_GROUPS = [
  {
    title: 'Match Coverage',
    subtitle: 'Full match recording without highlights or livestream.',
    offKey: 'coverageOff' as const,
    peakKey: 'coveragePeak' as const,
  },
  {
    title: 'Coverage + Highlights',
    subtitle: 'Full match recording + edited match highlights.',
    offKey: 'highlightsOff' as const,
    peakKey: 'highlightsPeak' as const,
  },
  {
    title: 'Coverage + Highlights + Livestream',
    subtitle: 'Complete package with live broadcast, full match & highlights.',
    offKey: 'completeOff' as const,
    peakKey: 'completePeak' as const,
  },
];

const PRICING_QUERY_KEY = ['admin', 'pricing'];

export const PricingPage: React.FC = () => {
  const { getIdToken } = useAuth();
  const isOnline = useNetworkStatus();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState<TabKey>('current');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  const [draft, setDraft] = useState<Record<string, string>>({
    coverageOff: '1600',
    coveragePeak: '1600',
    highlightsOff: '1920',
    highlightsPeak: '2400',
    completeOff: '4000',
    completePeak: '4000',
    partnerDiscountPct: '10',
  });

  const pricingQuery = useQuery({
    queryKey: PRICING_QUERY_KEY,
    queryFn: async () => {
      const token = await getIdToken();
      return apiClient.getPricing(token);
    },
  });

  const current = pricingQuery.data;

  useEffect(() => {
    if (current) {
      setDraft({
        coverageOff: String(current.coverageOff),
        coveragePeak: String(current.coveragePeak),
        highlightsOff: String(current.highlightsOff),
        highlightsPeak: String(current.highlightsPeak),
        completeOff: String(current.completeOff),
        completePeak: String(current.completePeak),
        partnerDiscountPct: String(current.partnerDiscountPct),
      });
    }
  }, [current]);

  const parsedDraft = useMemo(() => {
    const n = (k: string) => Math.round(Number(String(draft[k] || '').replace(/[^0-9]/g, '')));
    return {
      coverageOff: n('coverageOff'),
      coveragePeak: n('coveragePeak'),
      highlightsOff: n('highlightsOff'),
      highlightsPeak: n('highlightsPeak'),
      completeOff: n('completeOff'),
      completePeak: n('completePeak'),
      partnerDiscountPct: n('partnerDiscountPct'),
    };
  }, [draft]);

  const changedItems = useMemo(() => {
    if (!current) return [];
    const diffs: { label: string; oldVal: string; newVal: string }[] = [];
    for (const f of RATE_FIELDS) {
      const oldV = current[f.key];
      const newV = parsedDraft[f.key];
      if (oldV !== newV) {
        diffs.push({
          label: f.shortLabel,
          oldVal: `₹${oldV.toLocaleString('en-IN')}/hr`,
          newVal: `₹${(Number.isFinite(newV) ? newV : 0).toLocaleString('en-IN')}/hr`,
        });
      }
    }
    if (current.partnerDiscountPct !== parsedDraft.partnerDiscountPct) {
      diffs.push({
        label: 'Partner Ground Discount',
        oldVal: `${current.partnerDiscountPct}%`,
        newVal: `${Number.isFinite(parsedDraft.partnerDiscountPct) ? parsedDraft.partnerDiscountPct : 0}%`,
      });
    }
    return diffs;
  }, [current, parsedDraft]);

  const validationError = useMemo(() => {
    for (const f of RATE_FIELDS) {
      const v = parsedDraft[f.key];
      if (!Number.isFinite(v) || v < 100 || v > 500000) {
        return `${f.shortLabel} must be between ₹100 and ₹5,00,000.`;
      }
    }
    const d = parsedDraft.partnerDiscountPct;
    if (!Number.isFinite(d) || d < 0 || d > 90) {
      return 'Partner Ground Discount must be between 0% and 90%.';
    }
    return null;
  }, [parsedDraft]);

  const updateMutation = useMutation({
    mutationFn: async () => {
      const token = await getIdToken();
      return apiClient.updatePricing(token, parsedDraft);
    },
    onSuccess: (saved) => {
      setConfirmOpen(false);
      queryClient.setQueryData(PRICING_QUERY_KEY, saved);
      setActiveTab('current');
      setFeedback({
        type: 'success',
        message:
          'Global pricing updated in Supabase. All public website pages and new bookings now use the new rates.',
      });
    },
    onError: (err: unknown) => {
      setConfirmOpen(false);
      setFeedback({
        type: 'error',
        message:
          err instanceof ApiError || err instanceof Error
            ? err.message
            : 'Failed to update global pricing.',
      });
    },
  });

  const handleResetDraft = () => {
    if (!current) return;
    setDraft({
      coverageOff: String(current.coverageOff),
      coveragePeak: String(current.coveragePeak),
      highlightsOff: String(current.highlightsOff),
      highlightsPeak: String(current.highlightsPeak),
      completeOff: String(current.completeOff),
      completePeak: String(current.completePeak),
      partnerDiscountPct: String(current.partnerDiscountPct),
    });
    setFeedback(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="font-mono text-[10px] uppercase tracking-widest text-brand-red">
            Global Rate Card
          </span>
          <h1 className="mt-1 font-display text-3xl font-extrabold uppercase tracking-tight text-white">
            Dynamic Pricing Control
          </h1>
          <p className="mt-1 text-xs text-typography-muted">
            Manage all 6 package rates (Non-Peak 00:00–18:00 &amp; Peak 18:00–24:00) and partner
            ground discount across the entire website.
          </p>
        </div>

        <div className="inline-flex rounded-2xl border border-white/10 bg-dark-card p-1">
          <button
            type="button"
            onClick={() => setActiveTab('current')}
            className={clsx(
              'inline-flex items-center gap-2 rounded-xl px-4 py-2 font-mono text-xs transition-colors',
              activeTab === 'current'
                ? 'bg-brand-red text-white font-semibold'
                : 'text-typography-muted hover:text-white'
            )}
          >
            <Eye className="h-3.5 w-3.5" />
            Current Pricing
          </button>
          <button
            type="button"
            onClick={() => {
              setFeedback(null);
              setActiveTab('change');
            }}
            className={clsx(
              'inline-flex items-center gap-2 rounded-xl px-4 py-2 font-mono text-xs transition-colors',
              activeTab === 'change'
                ? 'bg-brand-red text-white font-semibold'
                : 'text-typography-muted hover:text-white'
            )}
          >
            <Edit3 className="h-3.5 w-3.5" />
            Change Pricing
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={clsx(
            'flex items-start gap-2.5 rounded-2xl border p-4 text-xs',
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

      {pricingQuery.isLoading ? (
        <div className="rounded-2xl border border-white/10 bg-dark-card p-8 text-center font-mono text-xs text-typography-muted">
          Loading active pricing configuration...
        </div>
      ) : pricingQuery.isError || !current ? (
        <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-6 text-xs text-red-300">
          Failed to load pricing settings from Supabase. Ensure the `pricing_settings` migration is
          applied.
        </div>
      ) : activeTab === 'current' ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {PACKAGE_GROUPS.map((pkg) => (
              <div
                key={pkg.title}
                className="rounded-2xl border border-white/10 bg-dark-card p-5 space-y-4"
              >
                <div>
                  <h2 className="text-base font-bold text-white">{pkg.title}</h2>
                  <p className="mt-1 text-xs text-typography-muted">{pkg.subtitle}</p>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-2 border-t border-white/10">
                  <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
                    <span className="block font-mono text-[10px] uppercase tracking-wider text-typography-faint">
                      Non-Peak · 00–18h
                    </span>
                    <span className="mt-1 block font-mono text-xl font-bold text-white">
                      ₹{current[pkg.offKey].toLocaleString('en-IN')}
                      <span className="text-xs font-normal text-typography-faint">/hr</span>
                    </span>
                  </div>

                  <div className="rounded-xl border border-brand-red/30 bg-brand-red/5 p-3">
                    <span className="block font-mono text-[10px] uppercase tracking-wider text-brand-red">
                      Peak · 18–24h
                    </span>
                    <span className="mt-1 block font-mono text-xl font-bold text-white">
                      ₹{current[pkg.peakKey].toLocaleString('en-IN')}
                      <span className="text-xs font-normal text-typography-faint">/hr</span>
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-dark-card p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <div className="flex items-center gap-2 font-mono text-xs text-white">
                <Clock className="h-4 w-4 text-brand-red" />
                <span>
                  Partner Ground Discount: <strong>{current.partnerDiscountPct}% OFF</strong> (5
                  partnered Delhi/NCR grounds) · Racquet Sports: <strong>25% OFF</strong>
                </span>
              </div>
              <p className="font-mono text-[11px] text-typography-faint">
                Last updated:{' '}
                {current.updatedAt
                  ? new Date(current.updatedAt).toLocaleString('en-IN', {
                      timeZone: 'Asia/Kolkata',
                    })
                  : 'Default configuration'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('change')}
              className="inline-flex items-center gap-2 rounded-xl bg-brand-red px-4 py-2.5 font-mono text-xs font-semibold uppercase tracking-wider text-white hover:bg-brand-redHover transition-colors"
            >
              <Edit3 className="h-3.5 w-3.5" />
              Edit All 6 Rates
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {PACKAGE_GROUPS.map((pkg) => (
              <div
                key={pkg.title}
                className="rounded-2xl border border-white/10 bg-dark-card p-5 space-y-4"
              >
                <div>
                  <h2 className="text-base font-bold text-white">{pkg.title}</h2>
                  <p className="mt-1 text-xs text-typography-muted">{pkg.subtitle}</p>
                </div>

                {[
                  { key: pkg.offKey, label: 'Non-Peak (00:00–18:00)' },
                  { key: pkg.peakKey, label: 'Peak (18:00–24:00 & Weekends)' },
                ].map((field) => {
                  const oldVal = current[field.key];
                  const newVal = parsedDraft[field.key];
                  const isModified = oldVal !== newVal;
                  return (
                    <div key={field.key} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor={`price-${field.key}`}
                          className="font-mono text-[10px] uppercase tracking-wider text-typography-subtle"
                        >
                          {field.label}
                        </label>
                        {isModified && (
                          <span className="font-mono text-[10px] text-amber-300">
                            ₹{oldVal} → ₹{Number.isFinite(newVal) ? newVal : 0}
                          </span>
                        )}
                      </div>
                      <div className="relative">
                        <IndianRupee className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-typography-faint" />
                        <input
                          id={`price-${field.key}`}
                          type="number"
                          min={100}
                          max={500000}
                          step={10}
                          disabled={!isOnline || updateMutation.isPending}
                          value={draft[field.key]}
                          onChange={(e) =>
                            setDraft((prev) => ({ ...prev, [field.key]: e.target.value }))
                          }
                          className={clsx(
                            'w-full rounded-xl border bg-dark-field pl-8 pr-12 py-2.5 font-mono text-sm text-white focus:outline-none disabled:opacity-50',
                            isModified
                              ? 'border-amber-400/60 focus:border-amber-400'
                              : 'border-white/10 focus:border-brand-red'
                          )}
                        />
                        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-mono text-[11px] text-typography-faint">
                          /hr
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>

          <div className="rounded-2xl border border-white/10 bg-dark-card p-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="max-w-xs space-y-1">
              <label
                htmlFor="price-partner-discount"
                className="block font-mono text-[10px] uppercase tracking-wider text-typography-subtle"
              >
                Partner Ground Discount (%)
              </label>
              <input
                id="price-partner-discount"
                type="number"
                min={0}
                max={90}
                step={1}
                disabled={!isOnline || updateMutation.isPending}
                value={draft.partnerDiscountPct}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, partnerDiscountPct: e.target.value }))
                }
                className="w-full rounded-xl border border-white/10 bg-dark-field px-3.5 py-2 font-mono text-sm text-white focus:border-brand-red focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleResetDraft}
                disabled={changedItems.length === 0 || updateMutation.isPending}
                className="inline-flex items-center gap-2 rounded-xl border border-white/15 px-4 py-2.5 font-mono text-xs text-typography-muted hover:text-white disabled:opacity-40"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>
              <button
                type="button"
                disabled={
                  !isOnline ||
                  changedItems.length === 0 ||
                  Boolean(validationError) ||
                  updateMutation.isPending
                }
                onClick={() => setConfirmOpen(true)}
                className="inline-flex items-center gap-2 rounded-xl bg-brand-red px-5 py-2.5 font-mono text-xs font-semibold uppercase tracking-wider text-white hover:bg-brand-redHover disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <ShieldCheck className="h-4 w-4" />
                Review &amp; Apply ({changedItems.length} Change
                {changedItems.length === 1 ? '' : 's'})
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {validationError && (
            <p className="font-mono text-xs text-red-300">{validationError}</p>
          )}
        </div>
      )}

      <ConfirmDialog
        open={confirmOpen}
        title="Confirm Global Pricing Change"
        description={`You are about to update ${changedItems.length} pricing rule${changedItems.length === 1 ? '' : 's'} across the entire SportsAlgo website and booking engine: ${changedItems
          .map((c) => `${c.label}: ${c.oldVal} → ${c.newVal}`)
          .join(' | ')}. Existing bookings will keep their original quotes. Proceed?`}
        confirmLabel="Yes, Publish New Pricing"
        isBusy={updateMutation.isPending}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => updateMutation.mutate()}
      />
    </div>
  );
};
