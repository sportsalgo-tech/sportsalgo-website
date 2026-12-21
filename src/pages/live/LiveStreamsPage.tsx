import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/context/AuthContext';
import { apiClient } from '@/services/apiClient';
import { Radio, Play, Square, XCircle, Archive, RefreshCw, CheckCircle2, AlertTriangle } from 'lucide-react';

export const LiveStreamsPage: React.FC = () => {
  const { getIdToken } = useAuth();
  const [streams, setStreams] = useState<Record<string, unknown>[]>([]);
  const [bookings, setBookings] = useState<Record<string, unknown>[]>([]);
  const [events, setEvents] = useState<Record<string, unknown>[]>([]);
  const [auditLogs, setAuditLogs] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  const [form, setForm] = useState({
    title: '',
    homeTeam: '',
    awayTeam: '',
    sport: 'Football',
    competition: '',
    venue: '',
    bookingId: '',
    eventId: '',
    provider: 'xbotgo',
    playbackUrl: '',
    thumbnailUrl: '',
    visibility: 'authenticated_all',
    publishMode: 'live',
    startsAt: '',
    durationMinutes: '120',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const token = await getIdToken();
      const data = await apiClient.getAdminLiveStreams(token);
      setStreams(data.streams || []);
      setBookings(data.bookings || []);
      setEvents(data.events || []);
      setAuditLogs(data.auditLogs || []);
    } catch (e) {
      setFeedback({ type: 'err', msg: e instanceof Error ? e.message : 'Failed to load streams.' });
    } finally {
      setLoading(false);
    }
  }, [getIdToken]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const token = await getIdToken();
      await apiClient.createAdminLiveStream(token, {
        ...form,
        bookingId: form.bookingId || null,
        eventId: form.eventId || null,
        durationMinutes: Number(form.durationMinutes) || 120,
        startsAt: form.startsAt ? new Date(form.startsAt).toISOString() : undefined,
      });
      setFeedback({ type: 'ok', msg: `Broadcast "${form.title}" saved (${form.publishMode}).` });
      setForm((prev) => ({ ...prev, title: '', playbackUrl: '', homeTeam: '', awayTeam: '' }));
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', msg: err instanceof Error ? err.message : 'Failed to create broadcast.' });
    } finally {
      setSaving(false);
    }
  };

  const handleAction = async (id: string, action: string) => {
    setSaving(true);
    setFeedback(null);
    try {
      const token = await getIdToken();
      await apiClient.updateAdminLiveStream(token, { id, action });
      setFeedback({ type: 'ok', msg: `Broadcast updated (${action}).` });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', msg: err instanceof Error ? err.message : 'Failed to update broadcast.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-bold tracking-wide text-white">
            Live Streaming Management
          </h1>
          <p className="text-xs text-typography-muted">
            Publish XbotGo or YouTube Live broadcasts with server-controlled publication windows (default 120 minutes). Ending a stream here removes it from SportsAlgo without stopping the external camera app.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3.5 py-2 text-xs font-medium text-white hover:bg-white/10"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Refresh
        </button>
      </div>

      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-2xl border p-3.5 text-xs ${
            feedback.type === 'ok'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
              : 'border-red-500/30 bg-red-500/10 text-red-300'
          }`}
        >
          {feedback.type === 'ok' ? <CheckCircle2 className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
          <span>{feedback.msg}</span>
        </div>
      )}

      {/* Create Broadcast Form */}
      <form onSubmit={handleCreate} className="rounded-2xl border border-white/10 bg-dark-card p-5 space-y-4">
        <h2 className="flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-white">
          <Radio className="h-4 w-4 text-brand-red" /> Create Broadcast
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <input
            required
            value={form.title}
            onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
            placeholder="Match title (e.g. Delhi FC vs Noida United)"
            className="rounded-xl border border-white/10 bg-dark-bg px-3 py-2 text-xs text-white"
          />
          <input
            value={form.homeTeam}
            onChange={(e) => setForm((p) => ({ ...p, homeTeam: e.target.value }))}
            placeholder="Home team"
            className="rounded-xl border border-white/10 bg-dark-bg px-3 py-2 text-xs text-white"
          />
          <input
            value={form.awayTeam}
            onChange={(e) => setForm((p) => ({ ...p, awayTeam: e.target.value }))}
            placeholder="Away team"
            className="rounded-xl border border-white/10 bg-dark-bg px-3 py-2 text-xs text-white"
          />
          <input
            value={form.sport}
            onChange={(e) => setForm((p) => ({ ...p, sport: e.target.value }))}
            placeholder="Sport"
            className="rounded-xl border border-white/10 bg-dark-bg px-3 py-2 text-xs text-white"
          />
          <input
            value={form.competition}
            onChange={(e) => setForm((p) => ({ ...p, competition: e.target.value }))}
            placeholder="Competition / Tournament"
            className="rounded-xl border border-white/10 bg-dark-bg px-3 py-2 text-xs text-white"
          />
          <input
            value={form.venue}
            onChange={(e) => setForm((p) => ({ ...p, venue: e.target.value }))}
            placeholder="Venue / Ground"
            className="rounded-xl border border-white/10 bg-dark-bg px-3 py-2 text-xs text-white"
          />
          <select
            value={form.bookingId}
            onChange={(e) => setForm((p) => ({ ...p, bookingId: e.target.value }))}
            className="rounded-xl border border-white/10 bg-dark-bg px-3 py-2 text-xs text-white"
          >
            <option value="">Associate Booking (optional)</option>
            {bookings.map((b) => (
              <option key={String(b.id)} value={String(b.id)}>
                {String(b.ref)} · {String(b.sport || '')} · {String(b.ground || '')}
              </option>
            ))}
          </select>
          <select
            value={form.eventId}
            onChange={(e) => setForm((p) => ({ ...p, eventId: e.target.value }))}
            className="rounded-xl border border-white/10 bg-dark-bg px-3 py-2 text-xs text-white"
          >
            <option value="">Associate Event (optional)</option>
            {events.map((ev) => (
              <option key={String(ev.id)} value={String(ev.id)}>
                {String(ev.name)}
              </option>
            ))}
          </select>
          <select
            value={form.provider}
            onChange={(e) => setForm((p) => ({ ...p, provider: e.target.value }))}
            className="rounded-xl border border-white/10 bg-dark-bg px-3 py-2 text-xs text-white"
          >
            <option value="xbotgo">XbotGo (Primary)</option>
            <option value="youtube_live">YouTube Live</option>
            <option value="pixellot">Pixellot (Prepared)</option>
            <option value="other">Other Provider</option>
          </select>
          <input
            required
            value={form.playbackUrl}
            onChange={(e) => setForm((p) => ({ ...p, playbackUrl: e.target.value }))}
            placeholder="Authorized Playback URL (https://...)"
            className="rounded-xl border border-white/10 bg-dark-bg px-3 py-2 text-xs text-white sm:col-span-2"
          />
          <select
            value={form.visibility}
            onChange={(e) => setForm((p) => ({ ...p, visibility: e.target.value }))}
            className="rounded-xl border border-white/10 bg-dark-bg px-3 py-2 text-xs text-white"
          >
            <option value="authenticated_all">All Authenticated Customers</option>
            <option value="booking_restricted">Restricted to Associated Booking</option>
          </select>
          <select
            value={form.publishMode}
            onChange={(e) => setForm((p) => ({ ...p, publishMode: e.target.value }))}
            className="rounded-xl border border-white/10 bg-dark-bg px-3 py-2 text-xs text-white"
          >
            <option value="live">Publish Immediately</option>
            <option value="scheduled">Schedule Publication</option>
            <option value="draft">Save as Draft</option>
          </select>
          {form.publishMode === 'scheduled' && (
            <input
              type="datetime-local"
              required
              value={form.startsAt}
              onChange={(e) => setForm((p) => ({ ...p, startsAt: e.target.value }))}
              className="rounded-xl border border-white/10 bg-dark-bg px-3 py-2 text-xs text-white"
            />
          )}
          <input
            type="number"
            min={15}
            max={720}
            value={form.durationMinutes}
            onChange={(e) => setForm((p) => ({ ...p, durationMinutes: e.target.value }))}
            placeholder="Duration (minutes, default 120)"
            className="rounded-xl border border-white/10 bg-dark-bg px-3 py-2 text-xs text-white"
          />
        </div>
        <button
          type="submit"
          disabled={saving}
          className="rounded-xl bg-brand-red px-4 py-2.5 text-xs font-semibold text-white hover:bg-brand-redHover disabled:opacity-50"
        >
          {saving ? 'Saving...' : form.publishMode === 'live' ? 'Publish Live Now' : 'Save Broadcast'}
        </button>
      </form>

      {/* Broadcasts List */}
      <div className="rounded-2xl border border-white/10 bg-dark-card p-5 space-y-3">
        <h2 className="font-mono text-xs uppercase tracking-wider text-typography-muted">
          Broadcasts ({streams.length})
        </h2>
        {loading && !streams.length ? (
          <p className="text-xs text-typography-muted">Loading broadcasts...</p>
        ) : !streams.length ? (
          <p className="text-xs text-typography-subtle">No broadcasts created yet.</p>
        ) : (
          <div className="space-y-3">
            {streams.map((s) => (
              <div key={String(s.id)} className="rounded-xl border border-white/10 bg-white/[0.02] p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-white/10 px-2.5 py-0.5 font-mono text-[10px] uppercase text-white">
                        {String(s.status)}
                      </span>
                      <span className="font-mono text-[10px] uppercase text-brand-red">
                        {String(s.provider)} · {String(s.visibility)}
                      </span>
                    </div>
                    <h3 className="text-sm font-semibold text-white">{String(s.title)}</h3>
                    <p className="text-xs text-typography-muted">
                      {[s.home_team && s.away_team ? `${s.home_team} vs ${s.away_team}` : null, s.sport, s.venue]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                    <p className="font-mono text-[11px] text-typography-subtle">
                      Window: {new Date(String(s.starts_at)).toLocaleString()} → {new Date(String(s.ends_at)).toLocaleString()}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {s.status !== 'live' && s.status !== 'archived' && (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void handleAction(String(s.id), 'publish')}
                        className="inline-flex items-center gap-1 rounded-lg bg-brand-red px-2.5 py-1.5 text-[11px] font-semibold text-white"
                      >
                        <Play className="h-3 w-3" /> Publish Now
                      </button>
                    )}
                    {s.status === 'live' && (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void handleAction(String(s.id), 'end')}
                        className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 px-2.5 py-1.5 text-[11px] text-amber-300"
                      >
                        <Square className="h-3 w-3" /> End Early
                      </button>
                    )}
                    {s.status === 'scheduled' && (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void handleAction(String(s.id), 'cancel')}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-500/40 px-2.5 py-1.5 text-[11px] text-red-300"
                      >
                        <XCircle className="h-3 w-3" /> Cancel
                      </button>
                    )}
                    {s.status !== 'archived' && (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void handleAction(String(s.id), 'archive')}
                        className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1.5 text-[11px] text-typography-muted hover:text-white"
                      >
                        <Archive className="h-3 w-3" /> Archive
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Audit Log */}
      <div className="rounded-2xl border border-white/10 bg-dark-card p-5 space-y-3">
        <h3 className="font-mono text-xs uppercase tracking-wider text-typography-muted">
          Live Broadcast Audit Log
        </h3>
        {!auditLogs.length ? (
          <p className="text-xs text-typography-subtle">No live broadcast audit events recorded yet.</p>
        ) : (
          <div className="space-y-2 text-xs">
            {auditLogs.slice(0, 8).map((log) => (
              <div key={String(log.id)} className="flex flex-wrap justify-between gap-2 border-t border-white/5 pt-2">
                <span className="text-white">
                  <strong className="font-mono text-brand-red">{String(log.action)}</strong> · {String(log.admin_email || 'admin')}
                </span>
                <span className="font-mono text-[11px] text-typography-subtle">
                  {new Date(String(log.created_at)).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
